"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AuthError, requireStaff } from "@/lib/events/dal.server";
import { eventInputSchema, fieldErrors } from "@/lib/events/schema";
import type { EventStatus } from "@/lib/events/types";
import { roundGeometry } from "@/lib/geo/geojson";
import type { EventGeometry } from "@/lib/events/types";
import { createServerSupabase } from "@/lib/supabase/server";

export type ActionResult<T = object> =
  | ({ ok: true; message?: string } & T)
  | { ok: false; message: string; errors?: Record<string, string> };

function failure(e: unknown): { ok: false; message: string } {
  if (e instanceof AuthError) return { ok: false, message: e.message };
  console.error("[admin]", e);
  return { ok: false, message: "Operacja nie powiodła się. Spróbuj ponownie." };
}

function dbMessage(error: { message: string; code?: string }): string {
  if (error.code === "42501") return "Brak uprawnień do wykonania tej operacji.";
  if (error.code === "23514") return "Dane nie spełniają wymagań (sprawdź daty, geometrię i status).";
  return "Nie udało się zapisać zmian w bazie danych.";
}

// --- logowanie ----------------------------------------------------------------

export interface SignInState {
  error?: string;
  email?: string;
}

/** Domena kont logujących się samym loginem (np. „admin” → admin@pwik-mapa.local). */
const LOGIN_DOMAIN = "pwik-mapa.local";

function loginToEmail(login: string): string {
  const v = login.trim().toLowerCase();
  return v.includes("@") ? v : `${v}@${LOGIN_DOMAIN}`;
}

const signInSchema = z.object({
  email: z.email("Podaj poprawny login lub adres e-mail."),
  password: z.string().min(1, "Podaj hasło."),
  next: z.string().optional(),
});

export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const parsed = signInSchema.safeParse({
    email: loginToEmail(String(formData.get("email") ?? "")),
    password: String(formData.get("password") ?? ""),
    next: String(formData.get("next") ?? ""),
  });
  const email = String(formData.get("email") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0].message, email };

  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error || !data.user) {
    return { error: "Nieprawidłowy login lub hasło.", email };
  }
  const { data: profile } = await supabase
    .from("profiles")
    .select("is_active")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!profile?.is_active) {
    await supabase.auth.signOut();
    return { error: "To konto nie ma dostępu do panelu pracownika PWiK.", email };
  }
  const next = parsed.data.next;
  // przekierowanie wyłącznie w obrębie panelu (ochrona przed open redirect)
  const target = next && /^\/admin(\/[\w\-/]*)?$/.test(next) ? next : "/admin";
  redirect(target);
}

export async function signOut() {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  redirect("/admin/logowanie");
}

// --- zdarzenia ----------------------------------------------------------------

export async function saveEvent(raw: unknown): Promise<ActionResult<{ id: string; status: EventStatus; published: boolean }>> {
  try {
    await requireStaff();
    const parsed = eventInputSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        message: "Popraw zaznaczone pola formularza.",
        errors: fieldErrors(parsed.error),
      };
    }
    const input = parsed.data;
    const supabase = await createServerSupabase();

    let existing: { status: EventStatus; published_at: string | null } | null = null;
    if (input.id) {
      const { data, error } = await supabase
        .from("events")
        .select("status,published_at")
        .eq("id", input.id)
        .maybeSingle();
      if (error) return { ok: false, message: dbMessage(error) };
      if (!data) return { ok: false, message: "Nie znaleziono zdarzenia (mogło zostać usunięte)." };
      existing = data as { status: EventStatus; published_at: string | null };
    }

    let status = input.status as EventStatus;
    let published_at: string | null = existing?.published_at ?? null;
    const now = new Date();

    if (input.intent === "draft") {
      if (existing?.published_at) {
        return { ok: false, message: "Opublikowanego zdarzenia nie można zamienić w szkic." };
      }
      status = "draft";
      published_at = null;
    } else if (input.intent === "publish") {
      if (!["planned", "active", "in_progress"].includes(status)) {
        status = new Date(input.starts_at) > now ? "planned" : "active";
      }
      published_at = published_at ?? now.toISOString();
    } else {
      // „Zapisz zmiany” – stan publikacji pozostaje bez zmian
      if (!existing?.published_at) {
        status = "draft";
      } else if (status === "draft") {
        status = existing.status;
      }
    }

    const record = {
      title: input.title,
      type: input.type,
      description: input.description,
      streets: input.streets,
      address_range: input.address_range,
      geometry: input.geometry ? roundGeometry(input.geometry as EventGeometry) : null,
      geometry_mode: input.geometry_mode,
      status,
      starts_at: input.starts_at,
      estimated_ends_at: input.end_unknown ? null : input.estimated_ends_at,
      end_unknown: input.end_unknown,
      public_message: input.public_message,
      published_at,
    };

    const query = input.id
      ? supabase.from("events").update(record).eq("id", input.id).select("id,status,published_at").single()
      : supabase.from("events").insert(record).select("id,status,published_at").single();
    const { data, error } = await query;
    if (error || !data) return { ok: false, message: dbMessage(error ?? { message: "brak danych" }) };

    revalidatePath("/admin", "layout");
    const published = Boolean(data.published_at);
    return {
      ok: true,
      id: data.id as string,
      status: data.status as EventStatus,
      published,
      message:
        input.intent === "draft"
          ? "Zapisano szkic."
          : input.intent === "publish" && !existing?.published_at
            ? "Opublikowano – zdarzenie jest widoczne na mapie publicznej."
            : "Zapisano zmiany.",
    };
  } catch (e) {
    return failure(e);
  }
}

const statusSchema = z.object({
  id: z.uuid(),
  status: z.enum(["planned", "active", "in_progress", "resolved", "archived"]),
});

const STATUS_MESSAGE: Record<string, string> = {
  planned: "Zmieniono status na „Zaplanowane”.",
  active: "Zmieniono status na „Aktywne”.",
  in_progress: "Zmieniono status na „W trakcie usuwania awarii”.",
  resolved: "Zdarzenie zakończone – zniknęło z mapy publicznej i pozostaje w historii.",
  archived: "Zdarzenie zarchiwizowane.",
};

export async function setEventStatus(id: string, status: string): Promise<ActionResult> {
  try {
    await requireStaff();
    const parsed = statusSchema.safeParse({ id, status });
    if (!parsed.success) return { ok: false, message: "Niepoprawny status." };
    const supabase = await createServerSupabase();
    const { data: current, error: readError } = await supabase
      .from("events")
      .select("status,published_at")
      .eq("id", parsed.data.id)
      .maybeSingle();
    if (readError) return { ok: false, message: dbMessage(readError) };
    if (!current) return { ok: false, message: "Nie znaleziono zdarzenia." };
    const target = parsed.data.status;
    if (current.status === "draft" && target !== "archived") {
      return { ok: false, message: "Szkic należy najpierw opublikować." };
    }
    const patch: Record<string, unknown> = { status: target };
    const { error } = await supabase.from("events").update(patch).eq("id", parsed.data.id);
    if (error) return { ok: false, message: dbMessage(error) };
    revalidatePath("/admin", "layout");
    return { ok: true, message: STATUS_MESSAGE[target] };
  } catch (e) {
    return failure(e);
  }
}

export async function deleteEvent(id: string): Promise<ActionResult> {
  try {
    const session = await requireStaff();
    if (!z.uuid().safeParse(id).success) return { ok: false, message: "Niepoprawny identyfikator." };
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.from("events").delete().eq("id", id).select("id");
    if (error) return { ok: false, message: dbMessage(error) };
    if (!data?.length) {
      return {
        ok: false,
        message:
          session.profile.role === "admin"
            ? "Nie znaleziono zdarzenia."
            : "Możesz usuwać tylko szkice. Opublikowane zdarzenia zakończ lub zarchiwizuj.",
      };
    }
    revalidatePath("/admin", "layout");
    return { ok: true, message: "Usunięto zdarzenie." };
  } catch (e) {
    return failure(e);
  }
}
