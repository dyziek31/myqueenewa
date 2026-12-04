import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __clearGeoCache,
  GeoServiceError,
  getStreetGeometry,
  searchStreets,
} from "@/lib/geo/osm.server";

const csv = "Adama Mickiewicza\nLwowska\nAdama Mickiewicza\n";
const geom = {
  elements: [
    { type: "way", id: 1, geometry: [{ lat: 49.78, lon: 22.76 }, { lat: 49.781, lon: 22.761 }] },
  ],
};

describe("usługi OSM", () => {
  beforeEach(() => {
    __clearGeoCache();
    process.env.OVERPASS_API_URL = "https://a.example/api,https://b.example/api";
  });
  afterEach(() => vi.unstubAllGlobals());

  it("pobiera listę ulic z Overpass i buforuje wynik", async () => {
    const fetchMock = vi.fn(async () => new Response(csv));
    vi.stubGlobal("fetch", fetchMock);
    const r = await searchStreets("mick");
    expect(r).toEqual({ streets: ["Adama Mickiewicza"], source: "overpass" });
    await searchStreets("lwow");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("przełącza się na zapasowy serwer Overpass", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("busy", { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(geom)));
    vi.stubGlobal("fetch", fetchMock);
    const g = await getStreetGeometry("Adama Mickiewicza");
    expect(g.ways[0][0]).toEqual([22.76, 49.78]);
    expect(fetchMock.mock.calls[1][0]).toBe("https://b.example/api");
  });

  it("zgłasza czytelny błąd, gdy usługi są niedostępne", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    await expect(getStreetGeometry("Lwowska")).rejects.toBeInstanceOf(GeoServiceError);
  });

  it("zwraca 404 dla nieistniejącej ulicy", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ elements: [] }))));
    await expect(getStreetGeometry("Nieistniejąca")).rejects.toMatchObject({ status: 404 });
  });
});
