import { EVENT_STATUSES, EVENT_TYPES } from "./constants";
import type { HistoryFilters } from "./dal.server";
import { warsawLocalToIso } from "@/lib/time";

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";

/** Parsuje parametry adresu historii (wartości spoza słowników są ignorowane). */
export function parseHistoryFilters(sp: Params): { raw: Record<string, string>; filters: HistoryFilters } {
  const q = one(sp.q).slice(0, 100);
  const type = one(sp.type);
  const status = one(sp.status);
  const from = one(sp.from);
  const to = one(sp.to);
  const date = /^\d{4}-\d{2}-\d{2}$/;
  return {
    raw: { q, type, status, from, to },
    filters: {
      q: q || undefined,
      type: (EVENT_TYPES as string[]).includes(type) ? type : undefined,
      status: (EVENT_STATUSES as string[]).includes(status) ? status : undefined,
      from: date.test(from) ? (warsawLocalToIso(`${from}T00:00`) ?? undefined) : undefined,
      to: date.test(to) ? (warsawLocalToIso(`${to}T23:59`) ?? undefined) : undefined,
    },
  };
}
