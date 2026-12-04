import { describe, expect, it } from "vitest";
import { formatDateTime, isoToWarsawLocal, warsawLocalToIso } from "@/lib/time";

describe("strefa Europe/Warsaw", () => {
  it("zimą (UTC+1)", () => {
    expect(warsawLocalToIso("2026-12-04T10:30")).toBe("2026-12-04T09:30:00.000Z");
    expect(isoToWarsawLocal("2026-12-04T09:30:00.000Z")).toBe("2026-12-04T10:30");
  });
  it("latem (UTC+2)", () => {
    expect(warsawLocalToIso("2026-07-01T08:00")).toBe("2026-07-01T06:00:00.000Z");
    expect(isoToWarsawLocal("2026-07-01T06:00:00Z")).toBe("2026-07-01T08:00");
  });
  it("w dniu zmiany czasu", () => {
    expect(warsawLocalToIso("2026-03-29T12:00")).toBe("2026-03-29T10:00:00.000Z");
    expect(warsawLocalToIso("2026-10-25T12:00")).toBe("2026-10-25T11:00:00.000Z");
  });
  it("odrzuca niepoprawne wartości", () => {
    expect(warsawLocalToIso("")).toBeNull();
    expect(warsawLocalToIso("jutro")).toBeNull();
  });
  it("formatuje po polsku", () => {
    expect(formatDateTime("2026-12-04T20:05:00Z")).toMatch(/4 grudnia 2026.*21:05/);
    expect(formatDateTime(null)).toBe("—");
  });
});
