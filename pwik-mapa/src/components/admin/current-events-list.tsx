"use client";

import { CheckCircle2, Pencil } from "lucide-react";
import Link from "next/link";
import { EventTypeIcon } from "@/components/event-icons";
import { StatusBadge } from "@/components/event-details";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EVENT_STATUS_LABEL, EVENT_TYPE_META } from "@/lib/events/constants";
import type { EventRecord } from "@/lib/events/types";
import { formatShortDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { ConfirmButton } from "./confirm-button";
import { useEventActions } from "./use-event-actions";

export function CurrentEventsList({
  events,
  highlightId,
  onHighlight,
}: {
  events: EventRecord[];
  highlightId: string | null;
  onHighlight: (id: string) => void;
}) {
  const actions = useEventActions();
  if (!events.length) {
    return (
      <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        Brak bieżących zdarzeń i szkiców. Dodaj nowe zdarzenie w zakładce „Nowe zdarzenie”.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {events.map((e) => (
        <li
          key={e.id}
          className={cn(
            "rounded-xl border bg-white p-3 shadow-xs transition",
            highlightId === e.id && "border-primary/40 ring-2 ring-primary/15",
          )}
        >
          <button
            type="button"
            onClick={() => onHighlight(e.id)}
            className="flex w-full items-start gap-2.5 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            aria-label={`Pokaż na mapie: ${e.title}`}
          >
            <EventTypeIcon type={e.type} size="sm" className="mt-0.5" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm leading-snug font-semibold">{e.title}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {EVENT_TYPE_META[e.type].short}
                {e.streets.length ? ` · ${e.streets.join(", ")}` : ""}
              </span>
              <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <StatusBadge status={e.status} />
                {e.is_demo ? <span className="font-semibold text-amber-800">TEST</span> : null}
                od {formatShortDateTime(e.starts_at)}
              </span>
            </span>
          </button>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <Link
              href={`/admin/zdarzenia/${e.id}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Pencil aria-hidden className="size-3.5" /> Edytuj
            </Link>
            {e.status !== "draft" ? (
              <>
                <Select value={e.status} onValueChange={(v) => actions.changeStatus(e.id, v)}>
                  <SelectTrigger className="h-8 w-auto min-w-0 flex-1 text-xs" aria-label={`Zmień status: ${e.title}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(["planned", "active", "in_progress"] as const).map((s) => (
                      <SelectItem key={s} value={s}>
                        {EVENT_STATUS_LABEL[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <ConfirmButton
                  size="sm"
                  variant="success"
                  title="Zakończyć zdarzenie?"
                  description={
                    <>
                      „{e.title}” zniknie z mapy publicznej i pozostanie w historii panelu.
                    </>
                  }
                  confirmLabel="Zakończ zdarzenie"
                  confirmVariant="success"
                  onConfirm={() => actions.changeStatus(e.id, "resolved")}
                >
                  <CheckCircle2 aria-hidden /> Zakończ
                </ConfirmButton>
              </>
            ) : (
              <span className="text-xs text-muted-foreground">Szkic – niewidoczny dla mieszkańców</span>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
