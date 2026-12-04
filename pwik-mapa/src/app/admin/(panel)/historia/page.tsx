import { Download, Filter, Pencil, RotateCcw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { HistoryRowActions } from "@/components/admin/history-row-actions";
import { StatusBadge } from "@/components/event-details";
import { EventTypeIcon } from "@/components/event-icons";
import { EVENT_STATUS_LABEL, EVENT_STATUSES, EVENT_TYPE_META, EVENT_TYPES } from "@/lib/events/constants";
import { checkStaff, listEventsForHistory } from "@/lib/events/dal.server";
import { parseHistoryFilters } from "@/lib/events/history-filters";
import { formatShortDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Historia zdarzeń" };

const selectCls =
  "h-10 rounded-lg border border-input bg-white px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40";

export default async function HistoryPage({ searchParams }: PageProps<"/admin/historia">) {
  const { raw, filters } = parseHistoryFilters(await searchParams);
  const [events, check] = await Promise.all([listEventsForHistory(filters, 500), checkStaff()]);
  const isAdmin = check.status === "ok" && check.session.profile.role === "admin";
  const qs = new URLSearchParams(Object.entries(raw).filter(([, v]) => v)).toString();
  const filtered = Boolean(qs);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-7xl p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-primary">Historia zdarzeń</h1>
            <p className="text-sm text-muted-foreground">Wszystkie zdarzenia, w tym zakończone i zarchiwizowane.</p>
          </div>
          <a
            href={`/admin/historia/eksport${qs ? `?${qs}` : ""}`}
            className="inline-flex h-10 items-center gap-2 rounded-lg border bg-white px-4 text-sm font-medium shadow-xs hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Download aria-hidden className="size-4" /> Eksportuj do CSV
          </a>
        </div>

        <form method="get" className="mb-4 grid gap-3 rounded-2xl border bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]" role="search" aria-label="Filtrowanie historii">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Szukaj
            <input name="q" defaultValue={raw.q} placeholder="tytuł, ulica, opis…" className={selectCls} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Rodzaj
            <select name="type" defaultValue={raw.type} className={selectCls}>
              <option value="">Wszystkie</option>
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {EVENT_TYPE_META[t].label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Status
            <select name="status" defaultValue={raw.status} className={selectCls}>
              <option value="">Wszystkie</option>
              {EVENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {EVENT_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Od dnia
            <input type="date" name="from" defaultValue={raw.from} className={selectCls} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Do dnia
            <input type="date" name="to" defaultValue={raw.to} className={selectCls} />
          </label>
          <div className="flex items-end gap-2">
            <button type="submit" className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-white hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:outline-none">
              <Filter aria-hidden className="size-4" /> Filtruj
            </button>
            {filtered ? (
              <Link href="/admin/historia" className="inline-flex h-10 items-center gap-1 rounded-lg px-2 text-sm text-muted-foreground hover:bg-muted" aria-label="Wyczyść filtry">
                <RotateCcw aria-hidden className="size-4" />
              </Link>
            ) : null}
          </div>
        </form>

        <p className="mb-2 text-sm text-muted-foreground" role="status">
          Znaleziono: {events.length}
          {events.length === 500 ? " (wyświetlono pierwsze 500 – zawęź filtry lub wyeksportuj CSV)" : ""}
        </p>

        <div className="overflow-x-auto rounded-2xl border bg-white shadow-xs">
          <table className="w-full min-w-[860px] text-sm">
            <caption className="sr-only">Lista zdarzeń</caption>
            <thead className="bg-slate-50 text-left text-xs tracking-wide text-muted-foreground uppercase">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Zdarzenie</th>
                <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                <th scope="col" className="px-4 py-3 font-semibold">Rozpoczęcie</th>
                <th scope="col" className="px-4 py-3 font-semibold">Zakończenie</th>
                <th scope="col" className="px-4 py-3 font-semibold">Ostatnia zmiana</th>
                <th scope="col" className="px-4 py-3 font-semibold"><span className="sr-only">Akcje</span></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {events.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    Brak zdarzeń spełniających kryteria.
                  </td>
                </tr>
              ) : (
                events.map((e) => (
                  <tr key={e.id} className="align-top hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="flex items-start gap-2.5">
                        <EventTypeIcon type={e.type} size="sm" className="mt-0.5" />
                        <div className="min-w-0">
                          <Link href={`/admin/zdarzenia/${e.id}`} className="font-medium text-foreground hover:text-primary hover:underline">
                            {e.title}
                          </Link>
                          <p className="text-xs text-muted-foreground">
                            {EVENT_TYPE_META[e.type].label}
                            {e.streets.length ? ` · ${e.streets.join(", ")}` : ""}
                            {e.is_demo ? " · TEST" : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={e.status} /></td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatShortDateTime(e.starts_at)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {e.resolved_at
                        ? formatShortDateTime(e.resolved_at)
                        : e.end_unknown
                          ? <span className="text-muted-foreground">nieznane</span>
                          : <span className="text-muted-foreground">plan. {formatShortDateTime(e.estimated_ends_at)}</span>}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{formatShortDateTime(e.updated_at)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Link
                          href={`/admin/zdarzenia/${e.id}`}
                          className="inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium hover:bg-muted"
                          aria-label={`Otwórz: ${e.title}`}
                        >
                          <Pencil aria-hidden className="size-3.5" /> Otwórz
                        </Link>
                        <HistoryRowActions id={e.id} title={e.title} status={e.status} canDelete={isAdmin || e.status === "draft"} />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
