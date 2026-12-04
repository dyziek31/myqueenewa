import { describe, expect, it } from "vitest";
import {
  haversine,
  lineLength,
  mergeWays,
  segmentAlongStreet,
  snapToWays,
  type LngLat,
} from "@/lib/geo/street-graph";

// Zakrzywiona ulica w kształcie litery „L” złożona z dwóch dróg OSM.
const wayA: LngLat[] = [
  [22.76, 49.78],
  [22.762, 49.78],
  [22.764, 49.78],
];
const wayB: LngLat[] = [
  [22.764, 49.78],
  [22.764, 49.782],
  [22.764, 49.784],
];

describe("haversine", () => {
  it("liczy odległość w metrach", () => {
    const d = haversine([22.76, 49.78], [22.76, 49.781]);
    expect(d).toBeGreaterThan(110);
    expect(d).toBeLessThan(112);
  });
});

describe("snapToWays", () => {
  it("rzutuje punkt na najbliższy fragment ulicy", () => {
    const s = snapToWays([wayA, wayB], [22.761, 49.7801])!;
    expect(s.way).toBe(0);
    expect(s.point[1]).toBeCloseTo(49.78, 6);
    expect(s.point[0]).toBeCloseTo(22.761, 6);
    expect(s.distance).toBeLessThan(15);
  });
});

describe("segmentAlongStreet", () => {
  it("prowadzi odcinek wzdłuż zakrętu ulicy, a nie w linii prostej", () => {
    const r = segmentAlongStreet([wayA, wayB], [22.761, 49.7801], [22.7641, 49.783])!;
    expect(r).not.toBeNull();
    // musi przejść przez narożnik
    expect(r.coordinates.some(([x, y]) => x === 22.764 && y === 49.78)).toBe(true);
    const straight = haversine([22.761, 49.78], [22.764, 49.783]);
    expect(r.length).toBeGreaterThan(straight * 1.2);
    expect(r.coordinates[0][0]).toBeCloseTo(22.761, 6);
    expect(r.coordinates.at(-1)![1]).toBeCloseTo(49.783, 6);
  });

  it("obsługuje punkty na tym samym fragmencie", () => {
    const r = segmentAlongStreet([wayA], [22.7605, 49.78], [22.7615, 49.78])!;
    expect(r.coordinates).toHaveLength(2);
  });

  it("wybiera krótszą drogę w pętli", () => {
    // kwadratowa pętla
    const loop: LngLat[] = [
      [22.76, 49.78],
      [22.77, 49.78],
      [22.77, 49.79],
      [22.76, 49.79],
      [22.76, 49.78],
    ];
    const r = segmentAlongStreet([loop], [22.761, 49.78], [22.76, 49.781])!;
    expect(r.length).toBeLessThan(300);
  });

  it("łączy niewielkie przerwy między fragmentami ulicy", () => {
    const a: LngLat[] = [
      [22.76, 49.78],
      [22.762, 49.78],
    ];
    const b: LngLat[] = [
      [22.7622, 49.78], // ~14 m przerwy
      [22.765, 49.78],
    ];
    const r = segmentAlongStreet([a, b], [22.7605, 49.78], [22.7645, 49.78]);
    expect(r).not.toBeNull();
  });

  it("zwraca null dla niepołączonych fragmentów", () => {
    const a: LngLat[] = [
      [22.76, 49.78],
      [22.762, 49.78],
    ];
    const b: LngLat[] = [
      [22.77, 49.79],
      [22.772, 49.79],
    ];
    expect(segmentAlongStreet([a, b], [22.761, 49.78], [22.771, 49.79])).toBeNull();
  });
});

describe("mergeWays", () => {
  it("łączy drogi stykające się końcami", () => {
    const merged = mergeWays([wayB, wayA]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toHaveLength(5);
    expect(lineLength(merged[0])).toBeCloseTo(lineLength(wayA) + lineLength(wayB), 3);
  });
  it("łączy drogi o przeciwnych kierunkach", () => {
    const reversed = [...wayB].reverse();
    expect(mergeWays([wayA, reversed])).toHaveLength(1);
  });
});
