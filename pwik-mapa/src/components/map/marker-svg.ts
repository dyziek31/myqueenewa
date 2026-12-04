import { DropletOff, Gauge, HardHat, Siren, TrafficCone, TriangleAlert, type IconNode } from "lucide";
import type { EventType } from "@/lib/events/types";

const NODES: Record<EventType, IconNode> = {
  failure: Siren,
  planned_works: HardHat,
  water_outage: DropletOff,
  low_pressure: Gauge,
  traffic: TrafficCone,
  other: TriangleAlert,
};

const escapeAttr = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

/** SVG ikony rodzaju zdarzenia jako tekst (do L.divIcon). */
export function eventIconSvg(type: EventType, color: string): string {
  const children = NODES[type]
    .map(([tag, attrs]) => {
      const a = Object.entries(attrs)
        .map(([k, v]) => `${k}="${escapeAttr(String(v))}"`)
        .join(" ");
      return `<${tag} ${a}/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${children}</svg>`;
}
