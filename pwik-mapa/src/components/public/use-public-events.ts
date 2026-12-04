"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PUBLIC_EVENT_COLUMNS, PUBLIC_STATUSES } from "@/lib/events/constants";
import type { PublicEvent } from "@/lib/events/types";
import { SHOW_DEMO_EVENTS } from "@/lib/env";
import { getBrowserSupabase } from "@/lib/supabase/client";

const POLL_MS = 60_000;

export interface PublicEventsState {
  events: PublicEvent[];
  /** chwila ostatniej zmiany danych na mapie (z bazy) */
  lastUpdate: string | null;
  /** chwila ostatniego pobrania danych */
  fetchedAt: Date | null;
  loading: boolean;
  error: string | null;
  configured: boolean;
  refresh: () => void;
}

/**
 * Pobiera opublikowane zdarzenia bezpośrednio z Supabase (klucz publiczny,
 * dostęp ograniczony przez RLS). Zmiany docierają przez Supabase Realtime
 * (tabela map_state), a dodatkowo dane są odświeżane co minutę oraz po
 * powrocie do karty – dzięki temu mapa jest aktualna nawet bez Realtime.
 */
export function usePublicEvents(): PublicEventsState {
  const supabase = getBrowserSupabase();
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [lastUpdate, setLastUpdate] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState<Date | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [error, setError] = useState<string | null>(null);
  const inflight = useRef(false);
  const lastFetch = useRef(0);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    if (!supabase || inflight.current) return;
    inflight.current = true;
    lastFetch.current = Date.now();
    try {
      let query = supabase
        .from("events")
        .select(PUBLIC_EVENT_COLUMNS)
        .not("published_at", "is", null)
        .in("status", PUBLIC_STATUSES as string[])
        .order("starts_at", { ascending: false })
        .limit(500);
      if (!SHOW_DEMO_EVENTS) query = query.eq("is_demo", false);
      const [ev, state] = await Promise.all([
        query,
        supabase.from("map_state").select("updated_at").eq("id", 1).maybeSingle(),
      ]);
      if (ev.error) throw ev.error;
      setEvents((ev.data ?? []) as unknown as PublicEvent[]);
      setLastUpdate((state.data?.updated_at as string | undefined) ?? null);
      setFetchedAt(new Date());
      setError(null);
    } catch {
      setError("Nie udało się pobrać aktualnych danych. Ponawiamy próbę…");
    } finally {
      inflight.current = false;
      setLoading(false);
    }
  }, [supabase]);

  /** odświeżenie z ograniczeniem częstotliwości (max raz na 3 s) */
  const refresh = useCallback(() => {
    if (pending.current) return;
    const wait = Math.max(0, lastFetch.current + 3000 - Date.now());
    pending.current = setTimeout(() => {
      pending.current = null;
      void load();
    }, wait);
  }, [load]);

  useEffect(() => {
    if (!supabase) return;
    // pierwsze pobranie danych po zamontowaniu (zewnętrzne źródło danych)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();

    const channel = supabase
      .channel("pwik-map-state")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "map_state" },
        () => refresh(),
      )
      .subscribe();

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastFetch.current > 15_000) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", refresh);

    return () => {
      clearInterval(interval);
      if (pending.current) clearTimeout(pending.current);
      pending.current = null;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", refresh);
      void supabase.removeChannel(channel);
    };
  }, [supabase, load, refresh]);

  return {
    events,
    lastUpdate,
    fetchedAt,
    loading,
    error,
    configured: Boolean(supabase),
    refresh,
  };
}
