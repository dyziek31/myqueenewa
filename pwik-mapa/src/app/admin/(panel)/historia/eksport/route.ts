import type { NextRequest } from "next/server";
import { eventsToCsv } from "@/lib/events/csv";
import { AuthError, listEventsForHistory } from "@/lib/events/dal.server";
import { parseHistoryFilters } from "@/lib/events/history-filters";

/** GET /admin/historia/eksport – eksport historii zdarzeń do CSV (tylko pracownicy). */
export async function GET(request: NextRequest) {
  const { filters } = parseHistoryFilters(Object.fromEntries(request.nextUrl.searchParams));
  try {
    const events = await listEventsForHistory(filters, 10000);
    const date = new Date().toISOString().slice(0, 10);
    return new Response(eventsToCsv(events), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="pwik-historia-zdarzen-${date}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    if (e instanceof AuthError) return new Response("Brak uprawnień.", { status: 401 });
    console.error("[csv]", e);
    return new Response("Nie udało się wygenerować pliku.", { status: 500 });
  }
}
