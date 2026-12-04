/**
 * Obsługa dat w strefie Europe/Warsaw – niezależnie od strefy czasowej
 * przeglądarki pracownika i serwera (Vercel działa w UTC).
 */
export const TIME_ZONE = "Europe/Warsaw";

const dateTimeFmt = new Intl.DateTimeFormat("pl-PL", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const shortDateTimeFmt = new Intl.DateTimeFormat("pl-PL", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const timeFmt = new Intl.DateTimeFormat("pl-PL", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
});

const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

/** np. „4 grudnia 2026 o 21:05” */
export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = toDate(value);
  if (Number.isNaN(d.getTime())) return "—";
  return dateTimeFmt.format(d);
}

/** np. „04.12.2026, 21:05” */
export function formatShortDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = toDate(value);
  if (Number.isNaN(d.getTime())) return "—";
  return shortDateTimeFmt.format(d);
}

export function formatTime(value: string | Date): string {
  return timeFmt.format(toDate(value));
}

/** Zwraca składowe daty w strefie Warszawy. */
function warsawParts(date: Date) {
  const parts = Object.fromEntries(
    partsFmt.formatToParts(date).map((p) => [p.type, p.value]),
  ) as Record<string, string>;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/** Przesunięcie strefy Warszawy względem UTC (w minutach) w danej chwili. */
function warsawOffsetMinutes(date: Date): number {
  const p = warsawParts(date);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/**
 * Zamienia wartość pola `datetime-local` („2026-12-04T10:30”) rozumianą jako
 * czas warszawski na ISO 8601 w UTC. Zwraca null dla pustej/niepoprawnej wartości.
 */
export function warsawLocalToIso(local: string | null | undefined): string | null {
  if (!local) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(local.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m;
  const naiveUtc = Date.UTC(+y, +mo - 1, +d, +h, +mi, s ? +s : 0);
  if (Number.isNaN(naiveUtc)) return null;
  // dwa przybliżenia wystarczają, aby poprawnie obsłużyć zmianę czasu
  let offset = warsawOffsetMinutes(new Date(naiveUtc));
  let utc = naiveUtc - offset * 60000;
  const offset2 = warsawOffsetMinutes(new Date(utc));
  if (offset2 !== offset) {
    offset = offset2;
    utc = naiveUtc - offset * 60000;
  }
  return new Date(utc).toISOString();
}

/** Zamienia ISO (UTC) na wartość pola `datetime-local` w czasie warszawskim. */
export function isoToWarsawLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = warsawParts(d);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** Bieżąca chwila jako wartość `datetime-local` (czas warszawski). */
export function nowWarsawLocal(): string {
  return isoToWarsawLocal(new Date().toISOString());
}
