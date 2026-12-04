import { EVENT_STATUS_LABEL, EVENT_TYPE_META, GEOMETRY_MODE_LABEL } from "./constants";
import type { EventRecord } from "./types";
import { formatShortDateTime } from "@/lib/time";

/** Pole CSV z ochroną przed wstrzyknięciem formuł (Excel/LibreOffice). */
export function csvField(value: unknown): string {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[";\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

const HEADERS = [
  "ID",
  "Tytuł",
  "Rodzaj",
  "Status",
  "Ulice",
  "Numery budynków",
  "Opis",
  "Komunikat",
  "Tryb zaznaczenia",
  "Rozpoczęcie",
  "Przewidywane zakończenie",
  "Opublikowano",
  "Zakończono",
  "Utworzono",
  "Ostatnia zmiana",
  "Dane testowe",
];

/** CSV (separator „;”, UTF-8 z BOM) – otwiera się poprawnie w polskim Excelu. */
export function eventsToCsv(events: EventRecord[]): string {
  const rows = events.map((e) =>
    [
      e.id,
      e.title,
      EVENT_TYPE_META[e.type]?.label ?? e.type,
      EVENT_STATUS_LABEL[e.status] ?? e.status,
      e.streets.join(", "),
      e.address_range ?? "",
      e.description,
      e.public_message ?? "",
      e.geometry_mode ? GEOMETRY_MODE_LABEL[e.geometry_mode] : "",
      formatShortDateTime(e.starts_at),
      e.end_unknown ? "nieznany" : e.estimated_ends_at ? formatShortDateTime(e.estimated_ends_at) : "",
      e.published_at ? formatShortDateTime(e.published_at) : "",
      e.resolved_at ? formatShortDateTime(e.resolved_at) : "",
      formatShortDateTime(e.created_at),
      formatShortDateTime(e.updated_at),
      e.is_demo ? "tak" : "nie",
    ]
      .map(csvField)
      .join(";"),
  );
  return "﻿" + [HEADERS.join(";"), ...rows].join("\r\n") + "\r\n";
}
