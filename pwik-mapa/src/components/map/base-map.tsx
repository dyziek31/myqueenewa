"use client";

import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap, MapOptions } from "leaflet";
import type { ReactNode } from "react";
import { MapContainer, TileLayer, ZoomControl } from "react-leaflet";
import { DEFAULT_ZOOM, MAX_BOUNDS, PRZEMYSL_CENTER } from "@/lib/geo/bounds";
import { cn } from "@/lib/utils";

const TILE_URL =
  process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION =
  process.env.NEXT_PUBLIC_MAP_ATTRIBUTION ||
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">Współtwórcy OpenStreetMap</a>';

export interface BaseMapProps {
  children?: ReactNode;
  className?: string;
  onReady?: (map: LeafletMap) => void;
  zoomPosition?: "topleft" | "topright" | "bottomleft" | "bottomright";
  ariaLabel?: string;
  /** dodatkowe opcje mapy Leaflet (np. pmIgnore dla Geomana) */
  mapOptions?: MapOptions;
}

/** Podkład mapowy OpenStreetMap wyśrodkowany na Przemyślu. */
export default function BaseMap({
  children,
  className,
  onReady,
  zoomPosition = "bottomright",
  ariaLabel = "Mapa Przemyśla",
  mapOptions,
}: BaseMapProps) {
  return (
    <MapContainer
      {...mapOptions}
      center={PRZEMYSL_CENTER}
      zoom={DEFAULT_ZOOM}
      minZoom={10}
      maxZoom={19}
      maxBounds={MAX_BOUNDS}
      maxBoundsViscosity={0.8}
      zoomControl={false}
      attributionControl
      className={cn("pwik-map h-full w-full", className)}
      ref={(map) => {
        if (map && onReady) onReady(map);
      }}
      aria-label={ariaLabel}
    >
      <TileLayer
        url={TILE_URL}
        attribution={TILE_ATTRIBUTION}
        maxZoom={19}
        maxNativeZoom={19}
        crossOrigin="anonymous"
      />
      <ZoomControl position={zoomPosition} zoomInTitle="Przybliż" zoomOutTitle="Oddal" />
      {children}
    </MapContainer>
  );
}
