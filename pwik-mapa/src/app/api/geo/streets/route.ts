import type { NextRequest } from "next/server";
import { GeoServiceError, searchStreets } from "@/lib/geo/osm.server";
import { clientIp, rateLimit } from "@/lib/rate-limit";

/** GET /api/geo/streets?q=mick – podpowiedzi nazw ulic (Przemyśl i okolice). */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) {
    return Response.json({ error: "Wpisz co najmniej 2 znaki." }, { status: 400 });
  }
  if (!rateLimit(`streets:${clientIp(request.headers)}`, 60, 60_000)) {
    return Response.json(
      { error: "Zbyt wiele zapytań. Odczekaj chwilę." },
      { status: 429, headers: { "Retry-After": "30" } },
    );
  }
  try {
    const result = await searchStreets(q);
    return Response.json(result, {
      headers: { "Cache-Control": "public, max-age=300, s-maxage=86400, stale-while-revalidate=86400" },
    });
  } catch (e) {
    const status = e instanceof GeoServiceError ? e.status : 500;
    const message =
      e instanceof GeoServiceError ? e.message : "Nie udało się wyszukać ulicy. Spróbuj ponownie.";
    return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
