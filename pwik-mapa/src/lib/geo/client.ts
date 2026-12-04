"use client";

import type { LngLat } from "./street-graph";

export interface StreetGeometryResponse {
  name: string;
  ways: LngLat[][];
}

const geomCache = new Map<string, StreetGeometryResponse>();
const suggestCache = new Map<string, string[]>();

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchStreetSuggestions(q: string, signal?: AbortSignal): Promise<string[]> {
  const key = q.trim().toLowerCase();
  const hit = suggestCache.get(key);
  if (hit) return hit;
  const res = await fetch(`/api/geo/streets?q=${encodeURIComponent(q.trim())}`, { signal });
  if (!res.ok) throw new Error(await readError(res, "Wyszukiwarka ulic jest chwilowo niedostępna."));
  const data = (await res.json()) as { streets: string[] };
  suggestCache.set(key, data.streets);
  return data.streets;
}

export async function fetchStreetGeometry(name: string): Promise<StreetGeometryResponse> {
  const hit = geomCache.get(name);
  if (hit) return hit;
  const res = await fetch(`/api/geo/street?name=${encodeURIComponent(name)}`);
  if (!res.ok) throw new Error(await readError(res, "Nie udało się pobrać przebiegu ulicy."));
  const data = (await res.json()) as StreetGeometryResponse;
  geomCache.set(name, data);
  return data;
}
