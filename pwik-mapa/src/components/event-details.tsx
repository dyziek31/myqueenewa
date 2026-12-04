"use client";

import { CalendarClock, CalendarX2, Clock, Home, Info, MapPin, Megaphone, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { EVENT_STATUS_LABEL, EVENT_STATUS_TONE, EVENT_TYPE_META } from "@/lib/events/constants";
import type { PublicEvent } from "@/lib/events/types";
import { formatDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { EventTypeIcon } from "./event-icons";

export type DetailsEvent = Pick<
  PublicEvent,
  | "title"
  | "type"
  | "status"
  | "description"
  | "streets"
  | "address_range"
  | "starts_at"
  | "estimated_ends_at"
  | "end_unknown"
  | "public_message"
  | "updated_at"
  | "is_demo"
>;

export function StatusBadge({ status, className }: { status: PublicEvent["status"]; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset",
        EVENT_STATUS_TONE[status],
        className,
      )}
    >
      {EVENT_STATUS_LABEL[status]}
    </span>
  );
}

function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span aria-hidden className="mt-0.5 text-muted-foreground [&_svg]:size-4">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
        <dd className="text-sm text-foreground">{children}</dd>
      </div>
    </div>
  );
}

/** Treść okna informacyjnego zdarzenia. */
export function EventDetails({
  event,
  actions,
  titleId,
}: {
  event: DetailsEvent;
  actions?: ReactNode;
  titleId?: string;
}) {
  const meta = EVENT_TYPE_META[event.type];
  return (
    <article className="flex flex-col gap-4">
      <header className="flex items-start gap-3">
        <EventTypeIcon type={event.type} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold tracking-wide uppercase" style={{ color: meta.ink }}>
            {meta.label}
          </p>
          <h2 id={titleId} className="text-lg leading-snug font-semibold text-foreground">
            {event.title}
          </h2>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <StatusBadge status={event.status} />
            {event.is_demo ? (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-300 ring-inset">
                Dane testowe
              </span>
            ) : null}
          </div>
        </div>
      </header>

      {event.public_message ? (
        <div className="flex gap-2.5 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950">
          <Megaphone aria-hidden className="mt-0.5 size-4 shrink-0 text-blue-700" />
          <p className="whitespace-pre-line">
            <span className="sr-only">Komunikat dla mieszkańców: </span>
            {event.public_message}
          </p>
        </div>
      ) : null}

      <dl className="flex flex-col gap-3">
        {event.streets.length ? (
          <Row icon={<MapPin />} label={event.streets.length > 1 ? "Ulice" : "Ulica"}>
            {event.streets.join(", ")}
          </Row>
        ) : null}
        {event.address_range ? (
          <Row icon={<Home />} label="Numery budynków">
            {event.address_range}
          </Row>
        ) : null}
        {event.description ? (
          <Row icon={<Info />} label="Opis">
            <span className="whitespace-pre-line">{event.description}</span>
          </Row>
        ) : null}
        <Row icon={<CalendarClock />} label="Rozpoczęcie">
          {formatDateTime(event.starts_at)}
        </Row>
        <Row icon={event.end_unknown ? <CalendarX2 /> : <Clock />} label="Przewidywane zakończenie">
          {event.end_unknown || !event.estimated_ends_at ? "Termin nieznany" : formatDateTime(event.estimated_ends_at)}
        </Row>
        <Row icon={<RefreshCw />} label="Ostatnia aktualizacja">
          {formatDateTime(event.updated_at)}
        </Row>
      </dl>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </article>
  );
}
