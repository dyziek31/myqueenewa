"use client";

import { Hexagon, MapPin, Pencil, PenLine, Route, Spline, Trash2, Undo2, X } from "lucide-react";
import { StreetSearch } from "@/components/street-search";
import { Button } from "@/components/ui/button";
import { GEOMETRY_MODE_LABEL } from "@/lib/events/constants";
import type { EventGeometry, GeometryMode } from "@/lib/events/types";
import type { StreetGeometryResponse } from "@/lib/geo/client";
import { lineLength, type LngLat } from "@/lib/geo/street-graph";
import { cn } from "@/lib/utils";
import type { EditorTool } from "./admin-map";

const MODES: { mode: GeometryMode; icon: typeof MapPin; hint: string }[] = [
  { mode: "point", icon: MapPin, hint: "np. miejsce pęknięcia rury" },
  { mode: "segment", icon: Spline, hint: "fragment ulicy od–do" },
  { mode: "street", icon: Route, hint: "cała ulica" },
  { mode: "area", icon: Hexagon, hint: "kilka ulic lub budynków" },
];

export function geometrySummary(g: EventGeometry | null): string {
  if (!g) return "Nie zaznaczono";
  switch (g.type) {
    case "Point":
      return "Zaznaczono punkt";
    case "MultiPoint":
      return `Zaznaczono punkty: ${g.coordinates.length}`;
    case "LineString":
      return `Zaznaczono linię (${Math.round(lineLength(g.coordinates as LngLat[]))} m)`;
    case "MultiLineString": {
      const m = g.coordinates.reduce((s, l) => s + lineLength(l as LngLat[]), 0);
      const n = g.coordinates.length;
      return `Zaznaczono ${n === 1 ? "1 linię" : `${n} linie`} (łącznie ${m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`})`;
    }
    case "Polygon":
      return "Zaznaczono obszar";
    case "MultiPolygon":
      return `Zaznaczono obszary: ${g.coordinates.length}`;
  }
}

export interface GeometryPanelProps {
  mode: GeometryMode;
  onModeChange: (m: GeometryMode) => void;
  geometry: EventGeometry | null;
  tool: EditorTool;
  onToolChange: (t: EditorTool) => void;
  onClear: () => void;
  onUndo: () => void;
  onStreet: (s: StreetGeometryResponse) => void;
  onStreetError: (message: string) => void;
  streetName: string | null;
  segmentStart: LngLat | null;
  onCancelSegment: () => void;
  error?: string;
}

export function GeometryPanel(p: GeometryPanelProps) {
  const isLine = p.mode === "segment" || p.mode === "street";
  const parts =
    p.geometry?.type === "MultiLineString"
      ? p.geometry.coordinates.length
      : p.geometry?.type === "MultiPolygon"
        ? p.geometry.coordinates.length
        : p.geometry
          ? 1
          : 0;

  let instruction: string;
  if (p.tool === "draw") {
    instruction =
      p.mode === "area"
        ? "Klikaj kolejne wierzchołki obszaru. Kliknij pierwszy punkt, aby zamknąć obszar."
        : "Klikaj kolejne punkty przebiegu. Kliknij dwukrotnie ostatni punkt, aby zakończyć linię.";
  } else if (p.tool === "edit") {
    instruction = "Przeciągaj punkty, aby poprawić przebieg. Kliknij punkt pośredni, aby dodać wierzchołek; prawy przycisk usuwa wierzchołek.";
  } else if (p.mode === "point") {
    instruction = p.geometry
      ? "Możesz przeciągnąć znacznik lub kliknąć w inne miejsce mapy."
      : "Kliknij na mapie miejsce zdarzenia.";
  } else if (p.mode === "segment") {
    instruction = !p.streetName
      ? "1. Wyszukaj ulicę."
      : !p.segmentStart
        ? `2. Kliknij na mapie POCZĄTEK odcinka na ulicy ${p.streetName}.`
        : "3. Kliknij KONIEC odcinka – zostanie dopasowany do przebiegu ulicy.";
  } else if (p.mode === "street") {
    instruction = "Wyszukaj ulicę i wybierz ją z podpowiedzi – zostanie podświetlona w całości. Możesz dodać kilka ulic.";
  } else {
    instruction = "Kliknij „Rysuj obszar” i zaznacz wielokąt obejmujący ulice lub budynki.";
  }

  return (
    <fieldset className="flex flex-col gap-3" aria-describedby={p.error ? "geometry-error" : undefined}>
      <legend className="mb-1 text-sm font-medium">
        Miejsce na mapie <span className="text-destructive">*</span>
      </legend>
      <div role="radiogroup" aria-label="Sposób zaznaczenia" className="grid grid-cols-2 gap-2">
        {MODES.map(({ mode, icon: Icon, hint }) => {
          const on = p.mode === mode;
          return (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => p.onModeChange(mode)}
              className={cn(
                "flex items-start gap-2 rounded-xl border p-2.5 text-left transition focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                on ? "border-primary bg-secondary ring-1 ring-primary" : "bg-white hover:bg-muted",
              )}
            >
              <Icon aria-hidden className={cn("mt-0.5 size-5 shrink-0", on ? "text-primary" : "text-muted-foreground")} />
              <span>
                <span className="block text-sm font-semibold">{GEOMETRY_MODE_LABEL[mode]}</span>
                <span className="block text-xs text-muted-foreground">{hint}</span>
              </span>
            </button>
          );
        })}
      </div>

      {isLine ? (
        <StreetSearch
          key={p.mode}
          label="Wyszukaj ulicę do zaznaczenia"
          placeholder={p.mode === "street" ? "Dodaj ulicę, np. Mickiewicza" : "Wyszukaj ulicę, np. Słowackiego"}
          onSelect={p.onStreet}
          onError={p.onStreetError}
          clearOnSelect={p.mode === "street"}
          id={`geo-street-${p.mode}`}
        />
      ) : null}

      <div className="rounded-xl bg-blue-50 px-3 py-2.5 text-sm text-blue-950 ring-1 ring-blue-100" aria-live="polite">
        {instruction}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {p.mode !== "point" ? (
          p.tool === "draw" ? (
            <Button type="button" size="sm" variant="secondary" onClick={() => p.onToolChange("idle")}>
              <X aria-hidden /> Anuluj rysowanie
            </Button>
          ) : (
            <Button type="button" size="sm" variant="outline" onClick={() => p.onToolChange("draw")}>
              <PenLine aria-hidden /> {p.mode === "area" ? "Rysuj obszar" : "Rysuj ręcznie"}
            </Button>
          )
        ) : null}
        {p.mode !== "point" && p.geometry ? (
          <Button
            type="button"
            size="sm"
            variant={p.tool === "edit" ? "default" : "outline"}
            aria-pressed={p.tool === "edit"}
            onClick={() => p.onToolChange(p.tool === "edit" ? "idle" : "edit")}
          >
            <Pencil aria-hidden /> {p.tool === "edit" ? "Zakończ poprawianie" : "Popraw przebieg"}
          </Button>
        ) : null}
        {p.segmentStart ? (
          <Button type="button" size="sm" variant="ghost" onClick={p.onCancelSegment}>
            <X aria-hidden /> Anuluj początek
          </Button>
        ) : null}
        {parts > 1 ? (
          <Button type="button" size="sm" variant="ghost" onClick={p.onUndo}>
            <Undo2 aria-hidden /> Usuń ostatni element
          </Button>
        ) : null}
        {p.geometry ? (
          <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={p.onClear}>
            <Trash2 aria-hidden /> Wyczyść
          </Button>
        ) : null}
      </div>

      <p className={cn("text-sm", p.geometry ? "font-medium text-emerald-800" : "text-muted-foreground")}>
        {geometrySummary(p.geometry)}
      </p>
      {p.error ? (
        <p id="geometry-error" role="alert" className="text-sm font-medium text-destructive">
          {p.error}
        </p>
      ) : null}
    </fieldset>
  );
}
