"use client";

import L from "leaflet";
import { Fragment, useMemo } from "react";
import { Marker, Polygon, Polyline } from "react-leaflet";
import { EVENT_TYPE_META } from "@/lib/events/constants";
import type { EventGeometry, EventStatus, EventType } from "@/lib/events/types";
import { labelPoint } from "@/lib/geo/geojson";
import { eventIconSvg } from "./marker-svg";

export interface ShapeEvent {
  id: string;
  title: string;
  type: EventType;
  status: EventStatus;
  geometry: EventGeometry | null;
}

const iconCache = new Map<string, L.DivIcon>();

export function eventMarkerIcon(
  type: EventType,
  opts: { pulse?: boolean; selected?: boolean; small?: boolean; muted?: boolean } = {},
): L.DivIcon {
  const k = `${type}|${opts.pulse ? 1 : 0}|${opts.selected ? 1 : 0}|${opts.small ? 1 : 0}|${opts.muted ? 1 : 0}`;
  const hit = iconCache.get(k);
  if (hit) return hit;
  const meta = EVENT_TYPE_META[type];
  const size = opts.small ? 28 : 34;
  const classes = [
    "pwik-marker",
    opts.pulse && "pwik-marker--pulse",
    opts.selected && "pwik-marker--selected",
    opts.small && "pwik-marker--small",
  ]
    .filter(Boolean)
    .join(" ");
  const icon = L.divIcon({
    className: classes,
    html: `<div class="pwik-marker__pin" style="background:${meta.color};--pulse-color:${meta.color};${opts.muted ? "opacity:.55;" : ""}">${eventIconSvg(type, meta.onColor)}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
  iconCache.set(k, icon);
  return icon;
}

const toLatLng = (p: number[]) => [p[1], p[0]] as [number, number];

function linesOf(g: EventGeometry): [number, number][][] {
  if (g.type === "LineString") return [g.coordinates.map(toLatLng)];
  if (g.type === "MultiLineString") return g.coordinates.map((l) => l.map(toLatLng));
  return [];
}

function polygonsOf(g: EventGeometry): [number, number][][][] {
  if (g.type === "Polygon") return [g.coordinates.map((r) => r.map(toLatLng))];
  if (g.type === "MultiPolygon") return g.coordinates.map((p) => p.map((r) => r.map(toLatLng)));
  return [];
}

function pointsOf(g: EventGeometry): [number, number][] {
  if (g.type === "Point") return [toLatLng(g.coordinates)];
  if (g.type === "MultiPoint") return g.coordinates.map(toLatLng);
  return [];
}

export const isPulsing = (e: Pick<ShapeEvent, "type" | "status">) =>
  e.type === "failure" && (e.status === "active" || e.status === "in_progress");

function EventShape({
  event,
  selected,
  muted,
  onSelect,
  interactive,
}: {
  event: ShapeEvent;
  selected: boolean;
  muted: boolean;
  interactive: boolean;
  onSelect?: (id: string) => void;
}) {
  const g = event.geometry!;
  const meta = EVENT_TYPE_META[event.type];
  const handlers = useMemo(
    () => (onSelect && interactive ? { click: () => onSelect(event.id) } : undefined),
    [onSelect, interactive, event.id],
  );
  const lines = linesOf(g);
  const polys = polygonsOf(g);
  const points = pointsOf(g);
  const label = lines.length || polys.length ? labelPoint(g) : null;
  const pulse = isPulsing(event) && !muted;
  const statusLabel = event.status === "planned" ? " (zaplanowane)" : "";
  const name = `${meta.label}: ${event.title}${statusLabel}`;

  return (
    <>
      {polys.map((p, i) => (
        <Polygon
          key={`p${i}`}
          positions={p}
          interactive={interactive}
          eventHandlers={handlers}
          bubblingMouseEvents={false}
          pathOptions={{
            color: meta.color,
            weight: selected ? 4 : 2.5,
            opacity: muted ? 0.5 : 0.95,
            dashArray: "7 5",
            fillColor: meta.color,
            fillOpacity: muted ? 0.08 : selected ? 0.3 : 0.18,
          }}
        />
      ))}
      {lines.map((l, i) => (
        <Fragment key={`l${i}`}>
          <Polyline
            positions={l}
            interactive={interactive}
            eventHandlers={handlers}
            bubblingMouseEvents={false}
            pathOptions={{
              color: "#ffffff",
              weight: selected ? 17 : 13,
              opacity: muted ? 0.3 : 0.75,
              lineCap: "round",
              lineJoin: "round",
            }}
          />
          <Polyline
            positions={l}
            interactive={interactive}
            eventHandlers={handlers}
            bubblingMouseEvents={false}
            pathOptions={{
              color: meta.color,
              weight: selected ? 12 : 9,
              opacity: muted ? 0.35 : selected ? 0.85 : 0.62,
              lineCap: "round",
              lineJoin: "round",
              dashArray: event.status === "planned" ? "1 14" : undefined,
            }}
          />
        </Fragment>
      ))}
      {points.map((pt, i) => (
        <Marker
          key={`m${i}`}
          position={pt}
          icon={eventMarkerIcon(event.type, { pulse, selected, muted })}
          title={name}
          alt={name}
          keyboard={interactive}
          interactive={interactive}
          eventHandlers={handlers}
          zIndexOffset={selected ? 1000 : pulse ? 500 : 0}
        />
      ))}
      {label && (
        <Marker
          position={toLatLng(label)}
          icon={eventMarkerIcon(event.type, { pulse, selected, small: true, muted })}
          title={name}
          alt={name}
          keyboard={interactive}
          interactive={interactive}
          eventHandlers={handlers}
          zIndexOffset={selected ? 1000 : pulse ? 500 : 0}
        />
      )}
    </>
  );
}

/** Rysuje zdarzenia na mapie – wspólne dla mapy publicznej i panelu. */
export function EventShapes({
  events,
  selectedId,
  onSelect,
  interactive = true,
  muted = false,
}: {
  events: ShapeEvent[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  interactive?: boolean;
  muted?: boolean;
}) {
  // wybrane zdarzenie rysujemy na końcu (na wierzchu)
  const ordered = useMemo(() => {
    const list = events.filter((e) => e.geometry);
    return [...list.filter((e) => e.id !== selectedId), ...list.filter((e) => e.id === selectedId)];
  }, [events, selectedId]);
  return (
    <>
      {ordered.map((e) => (
        <EventShape
          key={e.id}
          event={e}
          selected={e.id === selectedId}
          muted={muted}
          interactive={interactive}
          onSelect={onSelect}
        />
      ))}
    </>
  );
}
