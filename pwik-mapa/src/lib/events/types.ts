import type {
  LineString,
  MultiLineString,
  MultiPoint,
  MultiPolygon,
  Point,
  Polygon,
} from "geojson";

export type EventType =
  | "failure"
  | "planned_works"
  | "water_outage"
  | "low_pressure"
  | "traffic"
  | "other";

export type EventStatus =
  | "draft"
  | "planned"
  | "active"
  | "in_progress"
  | "resolved"
  | "archived";

export type GeometryMode = "point" | "segment" | "street" | "area";

export type EventGeometry =
  | Point
  | MultiPoint
  | LineString
  | MultiLineString
  | Polygon
  | MultiPolygon;

/** Dane zdarzenia dostępne publicznie (mieszkańcy). */
export interface PublicEvent {
  id: string;
  title: string;
  type: EventType;
  description: string;
  streets: string[];
  address_range: string | null;
  geometry: EventGeometry;
  geometry_mode: GeometryMode;
  status: EventStatus;
  starts_at: string;
  estimated_ends_at: string | null;
  end_unknown: boolean;
  public_message: string | null;
  is_demo: boolean;
  published_at: string | null;
  updated_at: string;
}

/** Pełny rekord zdarzenia (panel pracownika). */
export interface EventRecord extends Omit<PublicEvent, "geometry" | "geometry_mode"> {
  geometry: EventGeometry | null;
  geometry_mode: GeometryMode | null;
  resolved_at: string | null;
  archived_at: string | null;
  created_at: string;
  created_by: string | null;
  updated_by: string | null;
}

export interface EventHistoryEntry {
  id: number;
  event_id: string;
  action: string;
  old_status: EventStatus | null;
  new_status: EventStatus | null;
  changed_fields: string[];
  snapshot: Partial<EventRecord>;
  changed_by: string | null;
  changed_at: string;
}

export interface StaffProfile {
  id: string;
  full_name: string;
  email: string | null;
  role: "admin" | "editor";
  is_active: boolean;
}
