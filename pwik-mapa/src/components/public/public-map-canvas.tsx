"use client";

import L, { type Map as LeafletMap } from "leaflet";
import { Circle, Marker, Polyline, useMapEvents } from "react-leaflet";
import BaseMap from "@/components/map/base-map";
import { EventShapes } from "@/components/map/event-shapes";
import type { PublicEvent } from "@/lib/events/types";
import type { LngLat } from "@/lib/geo/street-graph";

const userIcon = L.divIcon({
  className: "",
  html: '<div class="pwik-user-location"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

function BackgroundClick({ onClick }: { onClick: () => void }) {
  useMapEvents({ click: onClick });
  return null;
}

export interface PublicMapCanvasProps {
  events: PublicEvent[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onBackgroundClick: () => void;
  onReady: (map: LeafletMap) => void;
  searchedStreet: LngLat[][] | null;
  userLocation: { lat: number; lng: number; accuracy: number } | null;
}

export default function PublicMapCanvas({
  events,
  selectedId,
  onSelect,
  onBackgroundClick,
  onReady,
  searchedStreet,
  userLocation,
}: PublicMapCanvasProps) {
  return (
    <BaseMap onReady={onReady} ariaLabel="Mapa awarii i utrudnień w Przemyślu">
      <BackgroundClick onClick={onBackgroundClick} />
      {searchedStreet?.map((way, i) => (
        <Polyline
          key={i}
          positions={way.map(([lng, lat]) => [lat, lng] as [number, number])}
          interactive={false}
          pathOptions={{ color: "#12306b", weight: 5, opacity: 0.55, dashArray: "2 9", lineCap: "round" }}
        />
      ))}
      <EventShapes events={events} selectedId={selectedId} onSelect={onSelect} />
      {userLocation ? (
        <>
          <Circle
            center={[userLocation.lat, userLocation.lng]}
            radius={Math.min(userLocation.accuracy, 500)}
            interactive={false}
            pathOptions={{ color: "#1d5fd6", weight: 1, fillOpacity: 0.08 }}
          />
          <Marker
            position={[userLocation.lat, userLocation.lng]}
            icon={userIcon}
            interactive={false}
            keyboard={false}
            title="Twoja lokalizacja"
          />
        </>
      ) : null}
    </BaseMap>
  );
}
