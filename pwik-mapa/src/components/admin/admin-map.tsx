"use client";

import "./leaflet-global";
import "@geoman-io/leaflet-geoman-free";
import "@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import { Marker, Polyline, useMap, useMapEvents } from "react-leaflet";
import BaseMap from "@/components/map/base-map";
import { EventShapes, eventMarkerIcon, type ShapeEvent } from "@/components/map/event-shapes";
import { EVENT_TYPE_META } from "@/lib/events/constants";
import type { EventGeometry, EventType, GeometryMode } from "@/lib/events/types";
import type { LngLat } from "@/lib/geo/street-graph";

// tylko warstwy jawnie oznaczone pmIgnore: false są edytowalne
L.PM.setOptIn(true);

export type EditorTool = "idle" | "draw" | "edit";

export interface AdminMapProps {
  mode: GeometryMode;
  geometry: EventGeometry | null;
  onGeometryChange: (g: EventGeometry | null) => void;
  tool: EditorTool;
  onToolDone: () => void;
  onMapClick: (p: LngLat) => void;
  streetWays: LngLat[][] | null;
  segmentStart: LngLat | null;
  eventType: EventType;
  contextEvents: ShapeEvent[];
  highlightId?: string | null;
  onContextSelect?: (id: string) => void;
  preview: (ShapeEvent & { geometry: EventGeometry }) | null;
  focus: { bounds: [[number, number], [number, number]]; key: number } | null;
}

const toLatLng = (p: number[]) => L.latLng(p[1], p[0]);
const toLngLat = (ll: L.LatLng): LngLat => [
  Math.round(ll.lng * 1e7) / 1e7,
  Math.round(ll.lat * 1e7) / 1e7,
];

const startIcon = L.divIcon({
  className: "",
  html: '<div style="width:18px;height:18px;border-radius:9999px;background:#16a34a;border:3px solid #fff;box-shadow:0 0 0 2px #14532d"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

function ClickHandler({ enabled, onClick }: { enabled: boolean; onClick: (p: LngLat) => void }) {
  useMapEvents({
    click(e) {
      if (enabled) onClick(toLngLat(e.latlng));
    },
  });
  return null;
}

function FocusController({ focus }: { focus: AdminMapProps["focus"] }) {
  const map = useMap();
  const key = focus?.key;
  useEffect(() => {
    if (!focus) return;
    const [[s, w], [n, e]] = focus.bounds;
    if (s === n && w === e) map.flyTo([s, w], Math.max(map.getZoom(), 17), { duration: 0.5 });
    else map.flyToBounds(focus.bounds, { padding: [48, 48], maxZoom: 18, duration: 0.5 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reagujemy wyłącznie na zmianę klucza
  }, [key, map]);
  return null;
}

/** Linie i wielokąty edytowalne przez Leaflet-Geoman. */
function EditableShapes({
  mode,
  geometry,
  onGeometryChange,
  tool,
  onToolDone,
  color,
}: {
  mode: GeometryMode;
  geometry: EventGeometry | null;
  onGeometryChange: (g: EventGeometry | null) => void;
  tool: EditorTool;
  onToolDone: () => void;
  color: string;
}) {
  const map = useMap();
  const groupRef = useRef<L.FeatureGroup | null>(null);
  const lastEmitted = useRef<EventGeometry | null>(null);
  const geometryRef = useRef(geometry);
  const onChangeRef = useRef(onGeometryChange);
  const onDoneRef = useRef(onToolDone);
  useEffect(() => {
    geometryRef.current = geometry;
    onChangeRef.current = onGeometryChange;
    onDoneRef.current = onToolDone;
  });

  const isArea = mode === "area";
  const isLine = mode === "segment" || mode === "street";

  // grupa warstw
  useEffect(() => {
    const group = L.featureGroup().addTo(map);
    groupRef.current = group;
    return () => {
      group.remove();
      groupRef.current = null;
    };
  }, [map]);

  // odczyt geometrii z warstw po edycji
  const readBack = () => {
    const group = groupRef.current;
    if (!group) return;
    const layers = group.getLayers() as (L.Polyline | L.Polygon)[];
    let g: EventGeometry | null = null;
    if (isArea) {
      const polys = layers
        .filter((l) => l instanceof L.Polygon)
        .map((l) => {
          const rings = (l as L.Polygon).getLatLngs() as L.LatLng[][];
          return rings.map((r) => {
            const ring = r.map(toLngLat);
            if (ring.length) ring.push(ring[0]);
            return ring;
          });
        })
        .filter((p) => p[0]?.length >= 4);
      g = polys.length === 0 ? null : polys.length === 1 ? { type: "Polygon", coordinates: polys[0] } : { type: "MultiPolygon", coordinates: polys };
    } else {
      const lines = layers
        .map((l) => ((l as L.Polyline).getLatLngs() as L.LatLng[]).map(toLngLat))
        .filter((l) => l.length >= 2);
      g = lines.length ? { type: "MultiLineString", coordinates: lines } : null;
    }
    lastEmitted.current = g;
    onChangeRef.current(g);
  };
  const readBackRef = useRef(readBack);
  useEffect(() => {
    readBackRef.current = readBack;
  });

  // budowa warstw z geometrii (pomijamy zmiany pochodzące z edycji na mapie)
  useEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    if (geometry && geometry === lastEmitted.current) return;
    group.clearLayers();
    if (!geometry) return;
    const style = { color, weight: 8, opacity: 0.8, lineCap: "round" as const, lineJoin: "round" as const, pmIgnore: false };
    if (geometry.type === "LineString") {
      L.polyline(geometry.coordinates.map(toLatLng), style).addTo(group);
    } else if (geometry.type === "MultiLineString") {
      geometry.coordinates.forEach((line) => L.polyline(line.map(toLatLng), style).addTo(group));
    } else if (geometry.type === "Polygon" || geometry.type === "MultiPolygon") {
      const polys = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
      polys.forEach((p) =>
        L.polygon(
          p.map((r) => r.slice(0, -1).map(toLatLng)),
          { color, weight: 3, opacity: 0.95, fillColor: color, fillOpacity: 0.2, pmIgnore: false },
        ).addTo(group),
      );
    }
    group.getLayers().forEach((l) => L.PM.reInitLayer(l));
  }, [geometry, color]);

  // tryb edycji wierzchołków
  useEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    const layers = group.getLayers() as L.Polyline[];
    if (tool !== "edit") {
      layers.forEach((l) => l.pm?.disable());
      return;
    }
    const handler = () => readBackRef.current();
    layers.forEach((l) => {
      l.pm.enable({ allowSelfIntersection: false, snappable: true, snapDistance: 20 });
      l.on("pm:edit", handler);
    });
    return () => {
      layers.forEach((l) => {
        l.off("pm:edit", handler);
        l.pm?.disable();
      });
    };
  }, [tool, geometry]);

  // rysowanie ręczne
  useEffect(() => {
    if (tool !== "draw" || (!isArea && !isLine)) return;
    const shape = isArea ? "Polygon" : "Line";
    map.pm.setLang("pl");
    map.pm.enableDraw(shape, {
      snappable: true,
      snapDistance: 20,
      allowSelfIntersection: false,
      finishOn: isArea ? undefined : "dblclick",
      templineStyle: { color, weight: 6 },
      hintlineStyle: { color, dashArray: "5,5", weight: 3 },
      pathOptions: { color, weight: 8, fillColor: color, fillOpacity: 0.2 },
    });
    const onCreate = (e: { layer: L.Layer }) => {
      const layer = e.layer as L.Polyline;
      const latlngs = layer.getLatLngs();
      layer.remove();
      const current = geometryRef.current;
      if (isArea) {
        const ring = (latlngs as L.LatLng[][])[0].map(toLngLat);
        if (ring.length >= 3) {
          ring.push(ring[0]);
          const polys =
            current?.type === "Polygon"
              ? [current.coordinates]
              : current?.type === "MultiPolygon"
                ? current.coordinates
                : [];
          const all = [...polys, [ring]];
          onChangeRef.current(all.length === 1 ? { type: "Polygon", coordinates: all[0] } : { type: "MultiPolygon", coordinates: all });
        }
      } else {
        const line = (latlngs as L.LatLng[]).map(toLngLat);
        if (line.length >= 2) {
          const lines =
            current?.type === "MultiLineString"
              ? current.coordinates
              : current?.type === "LineString"
                ? [current.coordinates]
                : [];
          onChangeRef.current({ type: "MultiLineString", coordinates: [...lines, line] });
        }
      }
      onDoneRef.current();
    };
    map.on("pm:create", onCreate);
    return () => {
      map.off("pm:create", onCreate);
      map.pm.disableDraw();
    };
  }, [tool, isArea, isLine, map, color]);

  return null;
}

export default function AdminMap(props: AdminMapProps) {
  const {
    mode,
    geometry,
    onGeometryChange,
    tool,
    onToolDone,
    onMapClick,
    streetWays,
    segmentStart,
    eventType,
    contextEvents,
    highlightId,
    onContextSelect,
    preview,
    focus,
  } = props;
  const color = EVENT_TYPE_META[eventType].color;
  const points =
    !preview && geometry
      ? geometry.type === "Point"
        ? [geometry.coordinates]
        : geometry.type === "MultiPoint"
          ? geometry.coordinates
          : []
      : [];

  return (
    <BaseMap ariaLabel="Mapa – zaznaczanie miejsca zdarzenia" zoomPosition="topright" mapOptions={{ pmIgnore: false }}>
      <ClickHandler enabled={tool === "idle" && !preview} onClick={onMapClick} />
      <FocusController focus={focus} />
      <EventShapes
        events={preview ? [...contextEvents, preview] : contextEvents}
        selectedId={preview ? preview.id : highlightId}
        muted={!preview}
        interactive={Boolean(onContextSelect) || Boolean(preview)}
        onSelect={onContextSelect}
      />
      {!preview && streetWays
        ? streetWays.map((way, i) => (
            <Polyline
              key={i}
              positions={way.map(([lng, lat]) => [lat, lng] as [number, number])}
              interactive={false}
              pathOptions={{ color: "#12306b", weight: 4, opacity: 0.55, dashArray: "6 6" }}
            />
          ))
        : null}
      {!preview ? (
        <EditableShapes
          mode={mode}
          geometry={geometry && geometry.type !== "Point" && geometry.type !== "MultiPoint" ? geometry : null}
          onGeometryChange={onGeometryChange}
          tool={tool}
          onToolDone={onToolDone}
          color={color}
        />
      ) : null}
      {points.map((p, i) => (
        <Marker
          key={`${i}-${p[0]}-${p[1]}`}
          position={[p[1], p[0]]}
          draggable
          icon={eventMarkerIcon(eventType, { selected: true })}
          title="Przeciągnij, aby poprawić położenie"
          eventHandlers={{
            dragend: (e) => {
              const ll = (e.target as L.Marker).getLatLng();
              onGeometryChange({ type: "Point", coordinates: toLngLat(ll) });
            },
          }}
        />
      ))}
      {segmentStart && !preview ? (
        <Marker position={[segmentStart[1], segmentStart[0]]} icon={startIcon} interactive={false} keyboard={false} />
      ) : null}
    </BaseMap>
  );
}
