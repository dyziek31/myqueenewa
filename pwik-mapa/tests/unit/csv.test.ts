import { describe, expect, it } from "vitest";
import { csvField, eventsToCsv } from "@/lib/events/csv";
import type { EventRecord } from "@/lib/events/types";

describe("eksport CSV", () => {
  it("chroni przed wstrzyknięciem formuł i cytuje separatory", () => {
    expect(csvField("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvField("a;b")).toBe('"a;b"');
    expect(csvField('cytat "x"')).toBe('"cytat ""x"""');
    expect(csvField('a "b";c')).toBe('"a ""b"";c"');
    expect(csvField(null)).toBe("");
  });
  it("tworzy plik z nagłówkiem i BOM", () => {
    const ev = {
      id: "1",
      title: "Awaria",
      type: "failure",
      status: "resolved",
      description: "Opis\nwieloliniowy",
      streets: ["Lwowska", "Mickiewicza"],
      address_range: null,
      geometry: null,
      geometry_mode: "point",
      starts_at: "2026-12-04T09:00:00Z",
      estimated_ends_at: null,
      end_unknown: true,
      public_message: null,
      is_demo: false,
      published_at: "2026-12-04T09:00:00Z",
      resolved_at: "2026-12-04T12:00:00Z",
      archived_at: null,
      created_at: "2026-12-04T09:00:00Z",
      updated_at: "2026-12-04T12:00:00Z",
      created_by: null,
      updated_by: null,
    } as EventRecord;
    const csv = eventsToCsv([ev]);
    expect(csv.startsWith("﻿ID;Tytuł;Rodzaj")).toBe(true);
    expect(csv).toContain("Awaria wodociągowa;Zakończone;Lwowska, Mickiewicza");
    expect(csv).toContain('"Opis\nwieloliniowy"');
    expect(csv).toContain("04.12.2026, 10:00");
  });
});
