import type { EventStatus, EventType, GeometryMode } from "./types";

export const EVENT_TYPES: readonly EventType[] = [
  "failure",
  "planned_works",
  "water_outage",
  "low_pressure",
  "traffic",
  "other",
] as const;

export const EVENT_STATUSES: readonly EventStatus[] = [
  "draft",
  "planned",
  "active",
  "in_progress",
  "resolved",
  "archived",
] as const;

/** Statusy widoczne na publicznej mapie (dla opublikowanych zdarzeń). */
export const PUBLIC_STATUSES: readonly EventStatus[] = ["planned", "active", "in_progress"];

/** Statusy, które pracownik wybiera w formularzu przy publikacji. */
export const EDITABLE_PUBLIC_STATUSES: readonly EventStatus[] = ["planned", "active", "in_progress"];

export interface EventTypeMeta {
  label: string;
  /** krótka etykieta do legendy */
  short: string;
  /** kolor główny (HEX) – używany na mapie */
  color: string;
  /** kolor tekstu na tle `color` (kontrast WCAG AA) */
  onColor: string;
  /** jasne tło dla plakietek */
  soft: string;
  /** ciemny odcień do tekstu na jasnym tle (kontrast ≥ 4.5:1) */
  ink: string;
}

export const EVENT_TYPE_META: Record<EventType, EventTypeMeta> = {
  failure: {
    label: "Awaria wodociągowa",
    short: "Awaria",
    color: "#dc2626",
    onColor: "#ffffff",
    soft: "#fee2e2",
    ink: "#991b1b",
  },
  planned_works: {
    label: "Planowane prace",
    short: "Planowane prace",
    color: "#ea580c",
    onColor: "#ffffff",
    soft: "#ffedd5",
    ink: "#9a3412",
  },
  water_outage: {
    label: "Przerwa w dostawie wody",
    short: "Brak wody",
    color: "#2563eb",
    onColor: "#ffffff",
    soft: "#dbeafe",
    ink: "#1e40af",
  },
  low_pressure: {
    label: "Obniżone ciśnienie wody",
    short: "Niskie ciśnienie",
    color: "#7c3aed",
    onColor: "#ffffff",
    soft: "#ede9fe",
    ink: "#5b21b6",
  },
  traffic: {
    label: "Utrudnienia drogowe (prace PWiK)",
    short: "Utrudnienia drogowe",
    color: "#eab308",
    onColor: "#1f2937",
    soft: "#fef9c3",
    ink: "#854d0e",
  },
  other: {
    label: "Inne ostrzeżenie",
    short: "Inne",
    color: "#6b7280",
    onColor: "#ffffff",
    soft: "#f3f4f6",
    ink: "#374151",
  },
};

export const EVENT_STATUS_LABEL: Record<EventStatus, string> = {
  draft: "Szkic",
  planned: "Zaplanowane",
  active: "Aktywne",
  in_progress: "W trakcie usuwania awarii",
  resolved: "Zakończone",
  archived: "Zarchiwizowane",
};

export const EVENT_STATUS_TONE: Record<EventStatus, string> = {
  draft: "bg-slate-100 text-slate-700 ring-slate-300",
  planned: "bg-orange-50 text-orange-800 ring-orange-200",
  active: "bg-red-50 text-red-800 ring-red-200",
  in_progress: "bg-blue-50 text-blue-800 ring-blue-200",
  resolved: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  archived: "bg-zinc-100 text-zinc-600 ring-zinc-300",
};

export const GEOMETRY_MODE_LABEL: Record<GeometryMode, string> = {
  point: "Punkt",
  segment: "Odcinek ulicy",
  street: "Cała ulica",
  area: "Obszar",
};

export const HISTORY_ACTION_LABEL: Record<string, string> = {
  created: "Utworzono",
  updated: "Zmieniono",
  status_changed: "Zmiana statusu",
  published: "Opublikowano",
  unpublished: "Wycofano z publikacji",
  deleted: "Usunięto",
};

export const FIELD_LABEL: Record<string, string> = {
  title: "tytuł",
  type: "rodzaj",
  description: "opis",
  streets: "ulice",
  address_range: "numery budynków",
  geometry: "geometria",
  geometry_mode: "tryb zaznaczenia",
  status: "status",
  starts_at: "rozpoczęcie",
  estimated_ends_at: "przewidywane zakończenie",
  end_unknown: "nieznany termin",
  public_message: "komunikat",
  published_at: "publikacja",
  resolved_at: "zakończenie",
  archived_at: "archiwizacja",
  is_demo: "dane testowe",
};

/** Kolumny dostępne publicznie (muszą odpowiadać GRANT w migracji). */
export const PUBLIC_EVENT_COLUMNS =
  "id,title,type,description,streets,address_range,geometry,geometry_mode,status,starts_at,estimated_ends_at,end_unknown,public_message,is_demo,published_at,updated_at";
