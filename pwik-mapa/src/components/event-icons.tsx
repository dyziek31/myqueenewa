import { DropletOff, Gauge, HardHat, Siren, TrafficCone, TriangleAlert, type LucideIcon } from "lucide-react";
import type { EventType } from "@/lib/events/types";
import { EVENT_TYPE_META } from "@/lib/events/constants";
import { cn } from "@/lib/utils";

/** Każdy rodzaj zdarzenia ma własną ikonę (czytelność bez rozróżniania kolorów). */
export const EVENT_TYPE_ICON: Record<EventType, LucideIcon> = {
  failure: Siren,
  planned_works: HardHat,
  water_outage: DropletOff,
  low_pressure: Gauge,
  traffic: TrafficCone,
  other: TriangleAlert,
};

export function EventTypeIcon({
  type,
  size = "md",
  className,
}: {
  type: EventType;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const Icon = EVENT_TYPE_ICON[type];
  const meta = EVENT_TYPE_META[type];
  const dims = size === "sm" ? "size-6 [&_svg]:size-3.5" : size === "lg" ? "size-10 [&_svg]:size-5" : "size-8 [&_svg]:size-4";
  return (
    <span
      aria-hidden
      className={cn("inline-grid shrink-0 place-items-center rounded-full ring-2 ring-white", dims, className)}
      style={{ background: meta.color, color: meta.onColor }}
    >
      <Icon strokeWidth={2.4} />
    </span>
  );
}
