import { describe, expect, it } from "vitest";
import { normalizeStreet, rankStreets } from "@/lib/geo/text";

describe("wyszukiwanie ulic", () => {
  const names = ["Adama Mickiewicza", "Juliusza Słowackiego", "Lwowska", "Słowiańska", "Plac Na Bramie"];
  it("normalizuje polskie znaki i prefiksy", () => {
    expect(normalizeStreet("ul. Łukasiewicza")).toBe("lukasiewicza");
    expect(normalizeStreet("Słowackiego")).toBe("slowackiego");
  });
  it("dopasowuje początek słowa bez polskich znaków", () => {
    expect(rankStreets(names, "mick")).toEqual(["Adama Mickiewicza"]);
    expect(rankStreets(names, "slow")).toEqual(["Słowiańska", "Juliusza Słowackiego"]);
    expect(rankStreets(names, "ul. lwow")).toEqual(["Lwowska"]);
  });
  it("zwraca pustą listę dla pustego zapytania", () => {
    expect(rankStreets(names, "  ")).toEqual([]);
  });
});
