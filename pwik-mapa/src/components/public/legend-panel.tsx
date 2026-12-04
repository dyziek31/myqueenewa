"use client";

import { ChevronDown, List, RotateCcw } from "lucide-react";
import { useState } from "react";
import { EventTypeIcon } from "@/components/event-icons";
import { EVENT_TYPE_META, EVENT_TYPES } from "@/lib/events/constants";
import type { EventType, PublicEvent } from "@/lib/events/types";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/event-details";

export interface LegendProps {
  events: PublicEvent[];
  hidden: Set<EventType>;
  onToggle: (type: EventType) => void;
  onReset: () => void;
  onSelect: (id: string) => void;
  activeFailures: number;
  plannedWorks: number;
}

export function LegendContent({
  events,
  hidden,
  onToggle,
  onReset,
  onSelect,
  activeFailures,
  plannedWorks,
}: LegendProps) {
  const [showList, setShowList] = useState(false);
  const counts = EVENT_TYPES.reduce(
    (acc, t) => ({ ...acc, [t]: events.filter((e) => e.type === t).length }),
    {} as Record<EventType, number>,
  );
  const visible = events.filter((e) => !hidden.has(e.type));

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-red-50 px-3 py-2 ring-1 ring-red-100">
          <p className="text-2xl leading-none font-bold text-red-800 tabular-nums">{activeFailures}</p>
          <p className="mt-1 text-xs font-medium text-red-900">
            {activeFailures === 1 ? "aktywna awaria" : "aktywne awarie"}
          </p>
        </div>
        <div className="rounded-xl bg-orange-50 px-3 py-2 ring-1 ring-orange-100">
          <p className="text-2xl leading-none font-bold text-orange-800 tabular-nums">{plannedWorks}</p>
          <p className="mt-1 text-xs font-medium text-orange-900">planowane prace</p>
        </div>
      </div>

      <fieldset>
        <legend className="mb-1.5 flex w-full items-center justify-between text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <span>Oznaczenia · filtr</span>
          {hidden.size ? (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded px-1 text-[11px] font-medium tracking-normal text-brand-blue normal-case hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <RotateCcw aria-hidden className="size-3" /> Pokaż wszystkie
            </button>
          ) : null}
        </legend>
        <ul className="flex flex-col gap-0.5">
          {EVENT_TYPES.map((t) => {
            const on = !hidden.has(t);
            return (
              <li key={t}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => onToggle(t)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left text-sm transition hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    !on && "opacity-45",
                  )}
                  title={on ? "Kliknij, aby ukryć na mapie" : "Kliknij, aby pokazać na mapie"}
                >
                  <EventTypeIcon type={t} size="sm" />
                  <span className={cn("flex-1 leading-tight", !on && "line-through")}>
                    {EVENT_TYPE_META[t].label}
                  </span>
                  <span className="min-w-6 rounded-full bg-muted px-1.5 text-center text-xs font-semibold text-foreground tabular-nums">
                    {counts[t]}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
          <svg aria-hidden width="28" height="8" viewBox="0 0 28 8">
            <line x1="2" y1="4" x2="26" y2="4" stroke="#64748b" strokeWidth="4" strokeLinecap="round" strokeDasharray="0.5 7" />
          </svg>
          linia kropkowana – prace zaplanowane
        </p>
      </fieldset>

      {events.length ? (
        <div>
          <button
            type="button"
            onClick={() => setShowList((v) => !v)}
            aria-expanded={showList}
            className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-sm font-medium text-primary hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <List aria-hidden className="size-4" />
            <span className="flex-1 text-left">Lista zdarzeń ({visible.length})</span>
            <ChevronDown aria-hidden className={cn("size-4 transition", showList && "rotate-180")} />
          </button>
          {showList ? (
            <ul className="scrollbar-thin mt-1 flex max-h-56 flex-col gap-1 overflow-y-auto pr-1">
              {visible.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(e.id)}
                    className="flex w-full items-start gap-2 rounded-lg p-1.5 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <EventTypeIcon type={e.type} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{e.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {e.streets.join(", ") || EVENT_TYPE_META[e.type].label}
                      </span>
                    </span>
                    <StatusBadge status={e.status} className="hidden text-[10px] sm:inline-flex" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
