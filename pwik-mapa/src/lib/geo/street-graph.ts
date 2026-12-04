/**
 * Dopasowanie odcinka do rzeczywistego przebiegu ulicy.
 *
 * Ulica z OpenStreetMap składa się z wielu „dróg” (ways), które tworzą graf
 * (rozwidlenia, jezdnie dwukierunkowe, ronda). Punkty wskazane przez pracownika
 * są rzutowane na najbliższy fragment ulicy, a następnie wyznaczana jest
 * najkrótsza droga po grafie (Dijkstra). Dzięki temu odcinek biegnie wzdłuż
 * krzywizny ulicy, a nie w linii prostej.
 *
 * Wszystkie współrzędne w formacie GeoJSON: [lng, lat].
 */

export type LngLat = [number, number];

const EARTH_RADIUS = 6371008.8;
const toRad = (d: number) => (d * Math.PI) / 180;

export function haversine(a: LngLat, b: LngLat): number {
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function lineLength(coords: LngLat[]): number {
  let sum = 0;
  for (let i = 1; i < coords.length; i++) sum += haversine(coords[i - 1], coords[i]);
  return sum;
}

/** Rzut punktu na odcinek w lokalnym układzie równoodległościowym. */
function projectOnSegment(p: LngLat, a: LngLat, b: LngLat) {
  const kx = Math.cos(toRad(p[1]));
  const ax = (a[0] - p[0]) * kx;
  const ay = a[1] - p[1];
  const bx = (b[0] - p[0]) * kx;
  const by = b[1] - p[1];
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : -(ax * dx + ay * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const point: LngLat = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return { t, point, distance: haversine(p, point) };
}

export interface SnapResult {
  way: number;
  segment: number;
  t: number;
  point: LngLat;
  /** odległość wskazanego punktu od ulicy (m) */
  distance: number;
}

export function snapToWays(ways: LngLat[][], p: LngLat): SnapResult | null {
  let best: SnapResult | null = null;
  ways.forEach((way, wi) => {
    for (let si = 0; si < way.length - 1; si++) {
      const r = projectOnSegment(p, way[si], way[si + 1]);
      if (!best || r.distance < best.distance) {
        best = { way: wi, segment: si, t: r.t, point: r.point, distance: r.distance };
      }
    }
  });
  return best;
}

const key = (c: LngLat) => `${c[0].toFixed(7)},${c[1].toFixed(7)}`;

interface Graph {
  coords: LngLat[];
  adj: Map<number, { to: number; w: number }[]>;
  index: Map<string, number>;
}

function addNode(g: Graph, c: LngLat): number {
  const k = key(c);
  const existing = g.index.get(k);
  if (existing !== undefined) return existing;
  const id = g.coords.length;
  g.coords.push(c);
  g.index.set(k, id);
  g.adj.set(id, []);
  return id;
}

function addEdge(g: Graph, a: number, b: number, w?: number) {
  if (a === b) return;
  const weight = w ?? haversine(g.coords[a], g.coords[b]);
  g.adj.get(a)!.push({ to: b, w: weight });
  g.adj.get(b)!.push({ to: a, w: weight });
}

/** Maksymalna przerwa (m) między fragmentami ulicy, którą łączymy w grafie. */
const GAP_BRIDGE_METERS = 30;

function buildGraph(ways: LngLat[][]): { g: Graph; wayNodes: number[][] } {
  const g: Graph = { coords: [], adj: new Map(), index: new Map() };
  const wayNodes = ways.map((way) => way.map((c) => addNode(g, c)));
  wayNodes.forEach((ids) => {
    for (let i = 1; i < ids.length; i++) addEdge(g, ids[i - 1], ids[i]);
  });

  // łączenie drobnych przerw między rozłącznymi fragmentami (np. przez rondo
  // o innej nazwie) – tylko końce dróg
  const ends = new Set<number>();
  wayNodes.forEach((ids) => {
    if (ids.length) {
      ends.add(ids[0]);
      ends.add(ids[ids.length - 1]);
    }
  });
  const comp = components(g);
  const endList = [...ends];
  for (let i = 0; i < endList.length; i++) {
    for (let j = i + 1; j < endList.length; j++) {
      const a = endList[i];
      const b = endList[j];
      if (comp.get(a) === comp.get(b)) continue;
      if (haversine(g.coords[a], g.coords[b]) <= GAP_BRIDGE_METERS) addEdge(g, a, b);
    }
  }
  return { g, wayNodes };
}

function components(g: Graph): Map<number, number> {
  const comp = new Map<number, number>();
  let c = 0;
  for (const start of g.adj.keys()) {
    if (comp.has(start)) continue;
    const stack = [start];
    comp.set(start, c);
    while (stack.length) {
      const n = stack.pop()!;
      for (const e of g.adj.get(n)!) {
        if (!comp.has(e.to)) {
          comp.set(e.to, c);
          stack.push(e.to);
        }
      }
    }
    c++;
  }
  return comp;
}

/** Prosta kolejka priorytetowa (kopiec binarny). */
class MinHeap {
  private items: { id: number; d: number }[] = [];
  get size() {
    return this.items.length;
  }
  push(id: number, d: number) {
    const a = this.items;
    a.push({ id, d });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].d <= a[i].d) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.items;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].d < a[m].d) m = l;
        if (r < a.length && a[r].d < a[m].d) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

function dijkstra(g: Graph, from: number, to: number): number[] | null {
  const dist = new Map<number, number>([[from, 0]]);
  const prev = new Map<number, number>();
  const heap = new MinHeap();
  heap.push(from, 0);
  while (heap.size) {
    const { id, d } = heap.pop();
    if (id === to) break;
    if (d > (dist.get(id) ?? Infinity)) continue;
    for (const e of g.adj.get(id)!) {
      const nd = d + e.w;
      if (nd < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, nd);
        prev.set(e.to, id);
        heap.push(e.to, nd);
      }
    }
  }
  if (!dist.has(to)) return null;
  const path = [to];
  while (path[0] !== from) path.unshift(prev.get(path[0])!);
  return path;
}

export interface SegmentResult {
  coordinates: LngLat[];
  /** długość odcinka (m) */
  length: number;
  start: SnapResult;
  end: SnapResult;
}

/**
 * Wyznacza odcinek ulicy pomiędzy dwoma wskazanymi punktami, biegnący
 * wzdłuż rzeczywistego przebiegu drogi. Zwraca null, gdy punkty leżą na
 * niepołączonych fragmentach ulicy.
 */
export function segmentAlongStreet(
  ways: LngLat[][],
  from: LngLat,
  to: LngLat,
): SegmentResult | null {
  const usable = ways.filter((w) => w.length >= 2);
  if (!usable.length) return null;
  const s = snapToWays(usable, from);
  const e = snapToWays(usable, to);
  if (!s || !e) return null;

  // oba punkty na tym samym odcinku – wystarczy fragment tego odcinka
  if (s.way === e.way && s.segment === e.segment) {
    const coords: LngLat[] = [s.point, e.point];
    return { coordinates: coords, length: lineLength(coords), start: s, end: e };
  }

  const { g, wayNodes } = buildGraph(usable);
  const insertVirtual = (snap: SnapResult): number => {
    const a = wayNodes[snap.way][snap.segment];
    const b = wayNodes[snap.way][snap.segment + 1];
    if (snap.t <= 1e-9) return a;
    if (snap.t >= 1 - 1e-9) return b;
    // węzeł wirtualny – unikalny klucz, by nie skleić z istniejącym
    const id = g.coords.length;
    g.coords.push(snap.point);
    g.adj.set(id, []);
    addEdge(g, id, a);
    addEdge(g, id, b);
    return id;
  };
  const startId = insertVirtual(s);
  const endId = insertVirtual(e);
  const path = dijkstra(g, startId, endId);
  if (!path) return null;
  const coords = dedupe(path.map((id) => g.coords[id]));
  if (coords.length < 2) return null;
  return { coordinates: coords, length: lineLength(coords), start: s, end: e };
}

function dedupe(coords: LngLat[]): LngLat[] {
  const out: LngLat[] = [];
  for (const c of coords) {
    const last = out[out.length - 1];
    if (!last || last[0] !== c[0] || last[1] !== c[1]) out.push(c);
  }
  return out;
}

/**
 * Łączy drogi stykające się końcami w dłuższe linie (uproszczony „linemerge”).
 * Używane do zapisu całej ulicy jako MultiLineString.
 */
export function mergeWays(ways: LngLat[][]): LngLat[][] {
  const lines = ways.filter((w) => w.length >= 2).map((w) => [...w]);
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < lines.length; i++) {
      for (let j = 0; j < lines.length; j++) {
        if (i === j) continue;
        const a = lines[i];
        const b = lines[j];
        const aEnd = key(a[a.length - 1]);
        const aStart = key(a[0]);
        const bStart = key(b[0]);
        const bEnd = key(b[b.length - 1]);
        let joined: LngLat[] | null = null;
        if (aEnd === bStart) joined = [...a, ...b.slice(1)];
        else if (aEnd === bEnd) joined = [...a, ...b.slice(0, -1).reverse()];
        else if (aStart === bEnd) joined = [...b, ...a.slice(1)];
        else if (aStart === bStart) joined = [...b.slice(1).reverse(), ...a];
        if (joined) {
          lines[i] = joined;
          lines.splice(j, 1);
          merged = true;
          break outer;
        }
      }
    }
  }
  return lines;
}
