/** Normalizacja nazw ulic do wyszukiwania (bez polskich znaków, wielkości liter, „ul.”). */
export function normalizeStreet(s: string): string {
  return s
    .toLocaleLowerCase("pl-PL")
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/^\s*(ulica|ul\.?|aleja|al\.?|plac|pl\.?|osiedle|os\.?)\s+/, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Dopasowuje nazwy ulic do zapytania. Kolejność: początek nazwy,
 * początek dowolnego słowa, dowolny fragment.
 */
export function rankStreets(names: string[], query: string, limit = 10): string[] {
  const q = normalizeStreet(query);
  if (!q) return [];
  const scored: { name: string; score: number }[] = [];
  for (const name of names) {
    const n = normalizeStreet(name);
    const full = name
      .toLocaleLowerCase("pl-PL")
      .replace(/ł/g, "l")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");
    let score = -1;
    if (n.startsWith(q)) score = 0;
    else if (n.split(" ").some((w) => w.startsWith(q))) score = 1;
    else if (n.includes(q) || full.includes(q)) score = 2;
    if (score >= 0) scored.push({ name, score });
  }
  scored.sort((a, b) => a.score - b.score || a.name.localeCompare(b.name, "pl"));
  return scored.slice(0, limit).map((s) => s.name);
}
