"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabasePublicEnv } from "@/lib/env";

let client: SupabaseClient | null = null;

/** Klient Supabase w przeglądarce (klucz publiczny; dostęp ograniczony przez RLS). */
export function getBrowserSupabase(): SupabaseClient | null {
  if (client) return client;
  const env = supabasePublicEnv();
  if (!env) return null;
  client = createBrowserClient(env.url, env.key);
  return client;
}
