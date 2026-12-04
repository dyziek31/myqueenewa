import { z } from "zod";
import { isInServiceArea } from "@/lib/geo/bounds";
import { EVENT_STATUSES, EVENT_TYPES } from "./constants";
import type { EventGeometry } from "./types";

const MAX_POSITIONS = 20000;

const position = z
  .tuple([z.number().finite(), z.number().finite()])
  .rest(z.number().finite())
  .refine(([lng, lat]) => isInServiceArea(lng, lat), {
    message: "Geometria musi leżeć na obszarze działania PWiK (Przemyśl i okolice).",
  });

const lineCoords = z.array(position).min(2, "Linia musi mieć co najmniej 2 punkty.");
const ringCoords = z
  .array(position)
  .min(4, "Obszar musi mieć co najmniej 3 wierzchołki.")
  .refine(
    (ring) => {
      const a = ring[0];
      const b = ring[ring.length - 1];
      return a[0] === b[0] && a[1] === b[1];
    },
    { message: "Obszar musi być zamknięty." },
  );
const polygonCoords = z.array(ringCoords).min(1);

export const geometrySchema = z
  .discriminatedUnion("type", [
    z.object({ type: z.literal("Point"), coordinates: position }),
    z.object({ type: z.literal("MultiPoint"), coordinates: z.array(position).min(1) }),
    z.object({ type: z.literal("LineString"), coordinates: lineCoords }),
    z.object({ type: z.literal("MultiLineString"), coordinates: z.array(lineCoords).min(1) }),
    z.object({ type: z.literal("Polygon"), coordinates: polygonCoords }),
    z.object({ type: z.literal("MultiPolygon"), coordinates: z.array(polygonCoords).min(1) }),
  ])
  .refine((g) => countPositions(g as EventGeometry) <= MAX_POSITIONS, {
    message: "Geometria jest zbyt szczegółowa.",
  });

export function countPositions(g: EventGeometry): number {
  switch (g.type) {
    case "Point":
      return 1;
    case "MultiPoint":
    case "LineString":
      return g.coordinates.length;
    case "MultiLineString":
    case "Polygon":
      return g.coordinates.reduce((s, l) => s + l.length, 0);
    case "MultiPolygon":
      return g.coordinates.reduce((s, p) => s + p.reduce((t, r) => t + r.length, 0), 0);
  }
}

const isoDate = z.iso.datetime({ offset: true, message: "Niepoprawna data." });

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} może mieć najwyżej ${max} znaków.`)
    .transform((v) => (v.length ? v : null))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

export const SAVE_INTENTS = ["draft", "publish", "save"] as const;
export type SaveIntent = (typeof SAVE_INTENTS)[number];

export const eventInputSchema = z
  .object({
    id: z.uuid().optional(),
    intent: z.enum(SAVE_INTENTS),
    title: z
      .string()
      .trim()
      .min(3, "Tytuł musi mieć co najmniej 3 znaki.")
      .max(160, "Tytuł może mieć najwyżej 160 znaków."),
    type: z.enum(EVENT_TYPES as [string, ...string[]], { message: "Wybierz rodzaj ostrzeżenia." }),
    description: z.string().trim().max(4000, "Opis może mieć najwyżej 4000 znaków.").default(""),
    streets: z
      .array(z.string().trim().min(1).max(120))
      .max(50, "Można podać najwyżej 50 ulic.")
      .default([])
      .transform((list) => Array.from(new Set(list))),
    address_range: optionalText(500, "Zakres numerów"),
    status: z.enum(EVENT_STATUSES as [string, ...string[]]),
    starts_at: isoDate,
    estimated_ends_at: isoDate.nullable(),
    end_unknown: z.boolean().default(false),
    geometry: geometrySchema.nullable(),
    geometry_mode: z.enum(["point", "segment", "street", "area"]).nullable(),
    public_message: optionalText(1000, "Komunikat"),
  })
  .superRefine((v, ctx) => {
    const publishing =
      v.intent === "publish" || (v.intent === "save" && v.status !== "draft");

    if (publishing) {
      if (!v.geometry || !v.geometry_mode) {
        ctx.addIssue({
          code: "custom",
          path: ["geometry"],
          message: "Zaznacz miejsce zdarzenia na mapie.",
        });
      }
      if (!["planned", "active", "in_progress", "resolved", "archived"].includes(v.status)) {
        ctx.addIssue({ code: "custom", path: ["status"], message: "Wybierz status zdarzenia." });
      }
      if (!v.end_unknown && !v.estimated_ends_at) {
        ctx.addIssue({
          code: "custom",
          path: ["estimated_ends_at"],
          message: "Podaj przewidywany termin zakończenia lub zaznacz „Nieznany termin zakończenia”.",
        });
      }
    }
    if (v.estimated_ends_at && !v.end_unknown) {
      if (new Date(v.estimated_ends_at).getTime() < new Date(v.starts_at).getTime()) {
        ctx.addIssue({
          code: "custom",
          path: ["estimated_ends_at"],
          message: "Termin zakończenia nie może być wcześniejszy niż rozpoczęcie.",
        });
      }
    }
    if (v.geometry && v.geometry_mode) {
      const t = v.geometry.type;
      const ok =
        (v.geometry_mode === "point" && (t === "Point" || t === "MultiPoint")) ||
        ((v.geometry_mode === "segment" || v.geometry_mode === "street") &&
          (t === "LineString" || t === "MultiLineString")) ||
        (v.geometry_mode === "area" && (t === "Polygon" || t === "MultiPolygon"));
      if (!ok) {
        ctx.addIssue({
          code: "custom",
          path: ["geometry"],
          message: "Geometria nie pasuje do wybranego trybu zaznaczenia.",
        });
      }
    }
  });

export type EventInput = z.infer<typeof eventInputSchema>;

/** Zamienia błędy zod na mapę pole → komunikat (pierwszy błąd pola). */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
