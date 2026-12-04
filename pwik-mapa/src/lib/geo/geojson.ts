import type { Position } from "geojson";
import type { EventGeometry } from "@/lib/events/types";
import { haversine, type LngLat } from "./street-graph";

/** Wszystkie pozycje geometrii (spłaszczone). */
export function allPositions(g: EventGeometry): Position[] {
  switch (g.type) {
    case "Point":
      return [g.coordinates];
    case "MultiPoint":
    case "LineString":
      return g.coordinates;
    case "MultiLineString":
    case "Polygon":
      return g.coordinates.flat();
    case "MultiPolygon":
      return g.coordinates.flat(2);
  }
}

/** [[south, west], [north, east]] */
export function geometryBounds(g: EventGeometry): [[number, number], [number, number]] | null {
  const pts = allPositions(g);
  if (!pts.length) return null;
  let s = Infinity,
    w = Infinity,
    n = -Infinity,
    e = -Infinity;
  for (const [lng, lat] of pts) {
    if (lat < s) s = lat;
    if (lat > n) n = lat;
    if (lng < w) w = lng;
    if (lng > e) e = lng;
  }
  return [
    [s, w],
    [n, e],
  ];
}

function pointAlongLine(coords: Position[], fraction: number): LngLat {
  const segs: number[] = [];
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    const d = haversine(coords[i - 1] as LngLat, coords[i] as LngLat);
    segs.push(d);
    total += d;
  }
  let target = total * fraction;
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i] || i === segs.length - 1) {
      const t = segs[i] === 0 ? 0 : Math.min(1, target / segs[i]);
      const a = coords[i];
      const b = coords[i + 1];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    target -= segs[i];
  }
  return coords[0] as LngLat;
}

function ringCentroid(ring: Position[]): LngLat {
  let a = 0,
    cx = 0,
    cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    a += f;
    cx += (ring[j][0] + ring[i][0]) * f;
    cy += (ring[j][1] + ring[i][1]) * f;
  }
  if (Math.abs(a) < 1e-12) {
    const n = ring.length;
    return [ring.reduce((s, p) => s + p[0], 0) / n, ring.reduce((s, p) => s + p[1], 0) / n];
  }
  a *= 0.5;
  return [cx / (6 * a), cy / (6 * a)];
}

/** Punkt, w którym na mapie umieszczamy ikonę zdarzenia ([lng, lat]). */
export function labelPoint(g: EventGeometry): LngLat {
  switch (g.type) {
    case "Point":
      return g.coordinates as LngLat;
    case "MultiPoint":
      return g.coordinates[0] as LngLat;
    case "LineString":
      return pointAlongLine(g.coordinates, 0.5);
    case "MultiLineString": {
      // środek najdłuższej linii
      let best = g.coordinates[0];
      let bestLen = -1;
      for (const line of g.coordinates) {
        let len = 0;
        for (let i = 1; i < line.length; i++) len += haversine(line[i - 1] as LngLat, line[i] as LngLat);
        if (len > bestLen) {
          bestLen = len;
          best = line;
        }
      }
      return pointAlongLine(best, 0.5);
    }
    case "Polygon":
      return ringCentroid(g.coordinates[0]);
    case "MultiPolygon":
      return ringCentroid(g.coordinates[0][0]);
  }
}

export const isLineGeometry = (g: EventGeometry) =>
  g.type === "LineString" || g.type === "MultiLineString";
export const isAreaGeometry = (g: EventGeometry) =>
  g.type === "Polygon" || g.type === "MultiPolygon";
export const isPointGeometry = (g: EventGeometry) =>
  g.type === "Point" || g.type === "MultiPoint";

/** Zaokrągla współrzędne do 6 miejsc po przecinku (~0,1 m) – mniejszy rozmiar zapisu. */
export function roundGeometry(g: EventGeometry): EventGeometry {
  const r = (n: number) => Math.round(n * 1e6) / 1e6;
  const rp = (p: Position) => [r(p[0]), r(p[1])];
  switch (g.type) {
    case "Point":
      return { ...g, coordinates: rp(g.coordinates) };
    case "MultiPoint":
    case "LineString":
      return { ...g, coordinates: g.coordinates.map(rp) };
    case "MultiLineString":
    case "Polygon":
      return { ...g, coordinates: g.coordinates.map((l) => l.map(rp)) };
    case "MultiPolygon":
      return { ...g, coordinates: g.coordinates.map((p) => p.map((l) => l.map(rp))) };
  }
}
