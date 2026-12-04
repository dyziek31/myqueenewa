import "server-only";
import { SEARCH_BBOX } from "./bounds";
import type { LngLat } from "./street-graph";
import { rankStreets } from "./text";

/**
 * Dostęp do danych OpenStreetMap (Overpass API i Nominatim).
 *
 * - wyniki są buforowane w pamięci instancji (lista ulic 24 h, geometrie 24 h),
 *   a odpowiedzi API dodatkowo w CDN Vercel (nagłówki Cache-Control),
 * - zapytania do Nominatim są ograniczone do 1/s (zasady korzystania z usługi),
 * - przy awarii jednego serwera Overpass używany jest kolejny,
 * - gdy wszystko zawiedzie – zwracany jest czytelny błąd, a panel pozwala
 *   narysować geometrię ręcznie.
 */

const DEFAULT_OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
const DEFAULT_NOMINATIM = "https://nominatim.openstreetmap.org";

function overpassEndpoints(): string[] {
  const env = process.env.OVERPASS_API_URL;
  if (env) return env.split(",").map((s) => s.trim()).filter(Boolean);
  return DEFAULT_OVERPASS;
}

function nominatimBase(): string {
  return (process.env.NOMINATIM_API_URL || DEFAULT_NOMINATIM).replace(/\/$/, "");
}

function userAgent(): string {
  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://pwik-mapa.vercel.app";
  return `PWiK-Mapa/1.0 (+${site})`;
}

export class GeoServiceError extends Error {
  constructor(
    message: string,
    public status = 503,
  ) {
    super(message);
  }
}

// --- prosty bufor TTL ---------------------------------------------------------
type Entry<T> = { value: T; expires: number };
const cache = new Map<string, Entry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();
const MAX_ENTRIES = 500;

async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key) as Entry<T> | undefined;
  if (hit && hit.expires > Date.now()) return hit.value;
  const running = inflight.get(key) as Promise<T> | undefined;
  if (running) return running;
  const p = load()
    .then((value) => {
      if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
      cache.set(key, { value, expires: Date.now() + ttlMs });
      return value;
    })
    .catch((err) => {
      // przy błędzie użyj nieaktualnych danych, jeśli są
      if (hit) return hit.value;
      throw err;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/** Tylko do testów. */
export function __clearGeoCache() {
  cache.clear();
  inflight.clear();
}

const DAY = 24 * 60 * 60 * 1000;

// --- Overpass -----------------------------------------------------------------
const bbox = () => SEARCH_BBOX.join(",");

async function overpass(query: string, timeoutMs = 25000): Promise<Response> {
  let lastError: unknown;
  for (const url of overpassEndpoints()) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": userAgent(),
        },
        body: new URLSearchParams({ data: query }).toString(),
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
      if (res.ok) return res;
      lastError = new Error(`Overpass HTTP ${res.status}`);
    } catch (e) {
      lastError = e;
    }
  }
  console.warn("[geo] Overpass niedostępny:", lastError);
  throw new GeoServiceError(
    "Serwis danych mapowych (Overpass) jest chwilowo niedostępny. Spróbuj ponownie lub zaznacz miejsce ręcznie.",
  );
}

/** Lista nazw ulic w Przemyślu i okolicach. */
export async function getStreetNames(): Promise<string[]> {
  return cached("street-names", DAY, async () => {
    const q = `[out:csv(name;false)][timeout:60];way["highway"]["name"](${bbox()});out tags;`;
    const res = await overpass(q, 60000);
    const text = await res.text();
    const names = new Set<string>();
    for (const line of text.split("\n")) {
      const n = line.trim();
      if (n) names.add(n);
    }
    if (!names.size) throw new GeoServiceError("Brak danych o ulicach.");
    return [...names].sort((a, b) => a.localeCompare(b, "pl"));
  });
}

function escapeOverpass(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export interface StreetGeometry {
  name: string;
  ways: LngLat[][];
}

interface OverpassWay {
  type: "way";
  id: number;
  geometry?: { lat: number; lon: number }[];
}

/** Geometria ulicy (wszystkie drogi o danej nazwie w obszarze wyszukiwania). */
export async function getStreetGeometry(name: string): Promise<StreetGeometry> {
  const clean = name.trim();
  return cached(`street:${clean}`, DAY, async () => {
    const q = `[out:json][timeout:25];way["highway"]["name"="${escapeOverpass(clean)}"](${bbox()});out geom;`;
    const res = await overpass(q);
    const data = (await res.json()) as { elements?: OverpassWay[] };
    const ways: LngLat[][] = (data.elements ?? [])
      .filter((e) => e.type === "way" && e.geometry && e.geometry.length >= 2)
      .map((e) => e.geometry!.map((p) => [p.lon, p.lat] as LngLat));
    if (!ways.length) {
      throw new GeoServiceError(`Nie znaleziono przebiegu ulicy „${clean}”.`, 404);
    }
    return { name: clean, ways };
  });
}

// --- Nominatim (rezerwa) ------------------------------------------------------
let nominatimQueue: Promise<void> = Promise.resolve();
let lastNominatim = 0;

function throttleNominatim(): Promise<void> {
  const next = nominatimQueue.then(async () => {
    const wait = lastNominatim + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastNominatim = Date.now();
  });
  nominatimQueue = next.catch(() => undefined);
  return next;
}

interface NominatimResult {
  category?: string;
  class?: string;
  type?: string;
  name?: string;
  address?: Record<string, string>;
  geojson?: { type: string; coordinates: unknown };
}

async function nominatimStreets(query: string): Promise<{ names: string[]; geoms: StreetGeometry[] }> {
  return cached(`nominatim:${query.toLowerCase()}`, DAY, async () => {
    await throttleNominatim();
    const [s, w, n, e] = SEARCH_BBOX;
    const params = new URLSearchParams({
      q: `${query}, Przemyśl`,
      format: "jsonv2",
      countrycodes: "pl",
      viewbox: `${w},${n},${e},${s}`,
      bounded: "1",
      limit: "10",
      addressdetails: "1",
      polygon_geojson: "1",
      "accept-language": "pl",
    });
    if (process.env.NOMINATIM_EMAIL) params.set("email", process.env.NOMINATIM_EMAIL);
    let res: Response;
    try {
      res = await fetch(`${nominatimBase()}/search?${params}`, {
        headers: { "User-Agent": userAgent(), "Accept-Language": "pl" },
        signal: AbortSignal.timeout(10000),
        cache: "no-store",
      });
    } catch {
      throw new GeoServiceError("Wyszukiwarka adresów jest chwilowo niedostępna.");
    }
    if (!res.ok) throw new GeoServiceError("Wyszukiwarka adresów jest chwilowo niedostępna.");
    const data = (await res.json()) as NominatimResult[];
    const geoms = new Map<string, LngLat[][]>();
    for (const r of data) {
      const cat = r.category ?? r.class;
      if (cat !== "highway") continue;
      const nm = r.name || r.address?.road;
      if (!nm) continue;
      const list = geoms.get(nm) ?? [];
      if (r.geojson?.type === "LineString") list.push(r.geojson.coordinates as LngLat[]);
      if (r.geojson?.type === "MultiLineString") list.push(...(r.geojson.coordinates as LngLat[][]));
      geoms.set(nm, list);
    }
    return {
      names: [...geoms.keys()],
      geoms: [...geoms.entries()].map(([name, ways]) => ({ name, ways })),
    };
  });
}

export interface StreetSearchResult {
  streets: string[];
  source: "overpass" | "nominatim";
}

export async function searchStreets(query: string): Promise<StreetSearchResult> {
  try {
    const names = await getStreetNames();
    return { streets: rankStreets(names, query, 10), source: "overpass" };
  } catch (e) {
    if (!(e instanceof GeoServiceError)) throw e;
    const r = await nominatimStreets(query);
    const ranked = rankStreets(r.names, query, 10);
    return { streets: ranked.length ? ranked : r.names.slice(0, 10), source: "nominatim" };
  }
}

/** Geometria ulicy z rezerwowym użyciem Nominatim. */
export async function getStreetGeometryWithFallback(name: string): Promise<StreetGeometry> {
  try {
    return await getStreetGeometry(name);
  } catch (e) {
    if (e instanceof GeoServiceError && e.status === 404) throw e;
    const r = await nominatimStreets(name);
    const hit = r.geoms.find((g) => g.name.toLowerCase() === name.trim().toLowerCase());
    if (hit && hit.ways.length) return hit;
    throw e;
  }
}
