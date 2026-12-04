import type { NextRequest } from "next/server";
import { GeoServiceError, getStreetGeometryWithFallback } from "@/lib/geo/osm.server";
import { clientIp, rateLimit } from "@/lib/rate-limit";

/** GET /api/geo/street?name=Adama%20Mickiewicza – przebieg ulicy jako lista linii [lng, lat]. */
export async function GET(request: NextRequest) {
  const name = (request.nextUrl.searchParams.get("name") ?? "").trim().slice(0, 120);
  if (!name) {
    return Response.json({ error: "Podaj nazwę ulicy." }, { status: 400 });
  }
  if (!rateLimit(`street:${clientIp(request.headers)}`, 30, 60_000)) {
    return Response.json(
      { error: "Zbyt wiele zapytań. Odczekaj chwilę." },
      { status: 429, headers: { "Retry-After": "30" } },
    );
  }
  try {
    const result = await getStreetGeometryWithFallback(name);
    return Response.json(result, {
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
    });
  } catch (e) {
    const status = e instanceof GeoServiceError ? e.status : 500;
    const message =
      e instanceof GeoServiceError ? e.message : "Nie udało się pobrać przebiegu ulicy.";
    return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
