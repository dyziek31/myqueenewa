import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { requireSupabasePublicEnv } from "@/lib/env";

/**
 * Klient Supabase działający w imieniu zalogowanego pracownika (sesja z cookies).
 * Wszystkie zapytania podlegają politykom RLS.
 */
export async function createServerSupabase() {
  const { url, key } = requireSupabasePublicEnv();
  const cookieStore = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // wywołane z Server Component – sesję odświeża proxy
        }
      },
    },
  });
}
