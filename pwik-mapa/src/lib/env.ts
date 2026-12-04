/** Publiczna konfiguracja Supabase (bezpieczna do użycia w przeglądarce). */
export function supabasePublicEnv(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return { url, key };
}

export function requireSupabasePublicEnv(): { url: string; key: string } {
  const env = supabasePublicEnv();
  if (!env) {
    throw new Error(
      "Brak konfiguracji Supabase: ustaw NEXT_PUBLIC_SUPABASE_URL i NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (patrz README).",
    );
  }
  return env;
}

/** Czy pokazywać dane demonstracyjne (is_demo) na mapie publicznej. Domyślnie: nie. */
export const SHOW_DEMO_EVENTS = process.env.NEXT_PUBLIC_SHOW_DEMO_EVENTS === "true";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://pwik-mapa.vercel.app").replace(
  /\/$/,
  "",
);
