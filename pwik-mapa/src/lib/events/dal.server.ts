import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import type { EventHistoryEntry, EventRecord, StaffProfile } from "./types";

/**
 * Warstwa dostępu do danych (DAL). Każda operacja administracyjna przechodzi
 * przez requireStaff(), a baza dodatkowo weryfikuje uprawnienia przez RLS.
 */

export interface StaffSession {
  userId: string;
  email: string | null;
  profile: StaffProfile;
}

export type StaffCheck =
  | { status: "ok"; session: StaffSession }
  | { status: "anonymous" }
  | { status: "forbidden"; email: string | null };

export const checkStaff = cache(async (): Promise<StaffCheck> => {
  // dane sesji są zawsze dynamiczne (nie mogą trafić do prerenderu)
  await connection();
  const supabase = await createServerSupabase();
  // getUser() weryfikuje token po stronie serwera Auth
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { status: "anonymous" };
  const { data: profile } = await supabase
    .from("profiles")
    .select("id,full_name,email,role,is_active")
    .eq("id", data.user.id)
    .maybeSingle<StaffProfile>();
  if (!profile || !profile.is_active) {
    return { status: "forbidden", email: data.user.email ?? null };
  }
  return {
    status: "ok",
    session: { userId: data.user.id, email: data.user.email ?? null, profile },
  };
});

/** Dla stron panelu: przekierowuje niezalogowanych. */
export async function requireStaffPage(): Promise<StaffCheck & { status: "ok" | "forbidden" }> {
  const check = await checkStaff();
  if (check.status === "anonymous") redirect("/admin/logowanie");
  return check;
}

export class AuthError extends Error {}

/** Dla akcji serwera: rzuca wyjątek, jeśli użytkownik nie jest aktywnym pracownikiem. */
export async function requireStaff(): Promise<StaffSession> {
  const check = await checkStaff();
  if (check.status !== "ok") {
    throw new AuthError("Brak uprawnień. Zaloguj się ponownie jako pracownik PWiK.");
  }
  return check.session;
}

// --- dane panelu --------------------------------------------------------------

const ADMIN_COLUMNS =
  "id,title,type,description,streets,address_range,geometry,geometry_mode,status,starts_at,estimated_ends_at,end_unknown,public_message,is_demo,published_at,resolved_at,archived_at,created_at,updated_at,created_by,updated_by";

export async function listCurrentEvents(): Promise<EventRecord[]> {
  await requireStaff();
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("events")
    .select(ADMIN_COLUMNS)
    .in("status", ["draft", "planned", "active", "in_progress"])
    .order("updated_at", { ascending: false })
    .limit(300);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as EventRecord[];
}

export interface HistoryFilters {
  q?: string;
  type?: string;
  status?: string;
  from?: string;
  to?: string;
}

export async function listEventsForHistory(
  filters: HistoryFilters,
  limit = 1000,
): Promise<EventRecord[]> {
  await requireStaff();
  const supabase = await createServerSupabase();
  let query = supabase
    .from("events")
    .select(ADMIN_COLUMNS)
    .order("starts_at", { ascending: false })
    .limit(limit);
  if (filters.type) query = query.eq("type", filters.type);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.from) query = query.gte("starts_at", filters.from);
  if (filters.to) query = query.lte("starts_at", filters.to);
  if (filters.q) {
    // usuwamy znaki mające znaczenie w składni filtrów PostgREST
    const q = filters.q.replace(/[%,()*\\:"']/g, " ").trim();
    if (q) {
      query = query.or(
        `title.ilike.%${q}%,description.ilike.%${q}%,address_range.ilike.%${q}%,streets_text.ilike.%${q}%`,
      );
    }
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as EventRecord[];
}

export async function getEvent(id: string): Promise<EventRecord | null> {
  await requireStaff();
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from("events").select(ADMIN_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as unknown as EventRecord) ?? null;
}

export async function getEventHistory(id: string): Promise<EventHistoryEntry[]> {
  await requireStaff();
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("event_history")
    .select("id,event_id,action,old_status,new_status,changed_fields,snapshot,changed_by,changed_at")
    .eq("event_id", id)
    .order("changed_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as EventHistoryEntry[];
}

export async function getStaffNames(): Promise<Record<string, string>> {
  await requireStaff();
  const supabase = await createServerSupabase();
  const { data } = await supabase.from("profiles").select("id,full_name,email");
  const out: Record<string, string> = {};
  for (const p of data ?? []) out[p.id as string] = (p.full_name as string) || (p.email as string) || "—";
  return out;
}
