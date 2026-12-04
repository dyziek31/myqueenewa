import { describe, expect, it } from "vitest";
import { eventInputSchema, fieldErrors } from "@/lib/events/schema";

const base = {
  intent: "publish" as const,
  title: "Awaria wodociągu",
  type: "failure",
  description: "",
  streets: ["Mickiewicza"],
  address_range: "",
  status: "active",
  starts_at: "2026-12-04T09:00:00.000Z",
  estimated_ends_at: "2026-12-04T15:00:00.000Z",
  end_unknown: false,
  geometry: { type: "Point", coordinates: [22.767, 49.783] },
  geometry_mode: "point",
  public_message: "",
};

describe("eventInputSchema", () => {
  it("akceptuje poprawne zdarzenie", () => {
    const r = eventInputSchema.safeParse(base);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.address_range).toBeNull();
      expect(r.data.public_message).toBeNull();
    }
  });
  it("wymaga geometrii przy publikacji", () => {
    const r = eventInputSchema.safeParse({ ...base, geometry: null, geometry_mode: null });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).geometry).toMatch(/Zaznacz/);
  });
  it("pozwala zapisać szkic bez geometrii i terminu", () => {
    const r = eventInputSchema.safeParse({
      ...base,
      intent: "draft",
      status: "draft",
      geometry: null,
      geometry_mode: null,
      estimated_ends_at: null,
    });
    expect(r.success).toBe(true);
  });
  it("wymaga terminu zakończenia albo opcji „nieznany”", () => {
    const r = eventInputSchema.safeParse({ ...base, estimated_ends_at: null });
    expect(r.success).toBe(false);
    const ok = eventInputSchema.safeParse({ ...base, estimated_ends_at: null, end_unknown: true });
    expect(ok.success).toBe(true);
  });
  it("odrzuca zakończenie przed rozpoczęciem", () => {
    const r = eventInputSchema.safeParse({ ...base, estimated_ends_at: "2026-12-04T08:00:00.000Z" });
    expect(r.success).toBe(false);
  });
  it("odrzuca geometrię spoza obszaru działania", () => {
    const r = eventInputSchema.safeParse({
      ...base,
      geometry: { type: "Point", coordinates: [21.0, 52.2] },
    });
    expect(r.success).toBe(false);
  });
  it("odrzuca niezgodność trybu i geometrii", () => {
    const r = eventInputSchema.safeParse({ ...base, geometry_mode: "area" });
    expect(r.success).toBe(false);
  });
  it("odrzuca niezamknięty wielokąt", () => {
    const r = eventInputSchema.safeParse({
      ...base,
      geometry_mode: "area",
      geometry: {
        type: "Polygon",
        coordinates: [[[22.76, 49.78], [22.77, 49.78], [22.77, 49.79], [22.76, 49.79]]],
      },
    });
    expect(r.success).toBe(false);
  });
  it("usuwa duplikaty ulic", () => {
    const r = eventInputSchema.parse({ ...base, streets: ["A", "A", "B"] });
    expect(r.streets).toEqual(["A", "B"]);
  });
});
