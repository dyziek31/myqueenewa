/** Środek mapy – Przemyśl. */
export const PRZEMYSL_CENTER: [number, number] = [49.783, 22.767];
export const DEFAULT_ZOOM = 13;

/**
 * Obszar wyszukiwania ulic: Przemyśl i najbliższe okolice
 * [południe, zachód, północ, wschód].
 */
export const SEARCH_BBOX: [number, number, number, number] = [49.735, 22.66, 49.83, 22.86];

/**
 * Obszar, w którym muszą leżeć geometrie zdarzeń (z zapasem – obszar
 * działania PWiK obejmuje także sąsiednie gminy).
 */
export const SERVICE_BOUNDS = {
  south: 49.55,
  west: 22.4,
  north: 50.05,
  east: 23.15,
};

/** Granice przesuwania mapy publicznej. */
export const MAX_BOUNDS: [[number, number], [number, number]] = [
  [SERVICE_BOUNDS.south, SERVICE_BOUNDS.west],
  [SERVICE_BOUNDS.north, SERVICE_BOUNDS.east],
];

export function isInServiceArea(lng: number, lat: number): boolean {
  return (
    lat >= SERVICE_BOUNDS.south &&
    lat <= SERVICE_BOUNDS.north &&
    lng >= SERVICE_BOUNDS.west &&
    lng <= SERVICE_BOUNDS.east
  );
}
