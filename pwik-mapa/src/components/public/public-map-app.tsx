"use client";

import type { Map as LeafletMap } from "leaflet";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Layers,
  Loader2,
  LocateFixed,
  Maximize2,
  Search,
  Share2,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/brand";
import { EventDetails } from "@/components/event-details";
import { StreetSearch } from "@/components/street-search";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { useIsDesktop } from "@/hooks/use-media-query";
import type { EventType, PublicEvent } from "@/lib/events/types";
import { geometryBounds } from "@/lib/geo/geojson";
import type { LngLat } from "@/lib/geo/street-graph";
import { formatDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { LegendContent } from "./legend-panel";
import { usePublicEvents } from "./use-public-events";

const PublicMapCanvas = dynamic(() => import("./public-map-canvas"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full w-full place-items-center bg-[#eef2f6]" aria-busy="true">
      <Loader2 className="size-6 animate-spin text-primary" aria-label="Wczytywanie mapy" />
    </div>
  ),
});

const EVENT_PARAM = "zdarzenie";

function waysBounds(ways: LngLat[][]): [[number, number], [number, number]] {
  let s = 90,
    w = 180,
    n = -90,
    e = -180;
  for (const way of ways)
    for (const [lng, lat] of way) {
      s = Math.min(s, lat);
      n = Math.max(n, lat);
      w = Math.min(w, lng);
      e = Math.max(e, lng);
    }
  return [
    [s, w],
    [n, e],
  ];
}

export function PublicMapApp() {
  const data = usePublicEvents();
  const isDesktop = useIsDesktop();
  const [map, setMap] = useState<LeafletMap | null>(null);
  const [hidden, setHidden] = useState<Set<EventType>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searched, setSearched] = useState<{ name: string; ways: LngLat[][] } | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [legendOpen, setLegendOpen] = useState(true);
  const [mobileLegend, setMobileLegend] = useState(false);
  const [mobileSearch, setMobileSearch] = useState(false);
  const urlHandled = useRef(false);

  const visibleEvents = useMemo(
    () => data.events.filter((e) => !hidden.has(e.type)),
    [data.events, hidden],
  );
  const selected = useMemo(
    () => data.events.find((e) => e.id === selectedId) ?? null,
    [data.events, selectedId],
  );
  const activeFailures = data.events.filter(
    (e) => e.type === "failure" && (e.status === "active" || e.status === "in_progress"),
  ).length;
  const plannedWorks = data.events.filter((e) => e.type === "planned_works" || e.status === "planned").length;

  const focusEvent = useCallback(
    (ev: PublicEvent) => {
      if (!map) return;
      const b = geometryBounds(ev.geometry);
      if (!b) return;
      const padding = isDesktop
        ? { paddingTopLeft: [40, 40] as [number, number], paddingBottomRight: [420, 40] as [number, number] }
        : {
            paddingTopLeft: [24, 80] as [number, number],
            paddingBottomRight: [24, Math.round(window.innerHeight * 0.5)] as [number, number],
          };
      map.flyToBounds(b, { maxZoom: 17, duration: 0.6, ...padding });
    },
    [map, isDesktop],
  );

  const select = useCallback(
    (id: string | null, opts: { fly?: boolean } = {}) => {
      setSelectedId(id);
      const url = new URL(window.location.href);
      if (id) url.searchParams.set(EVENT_PARAM, id);
      else url.searchParams.delete(EVENT_PARAM);
      window.history.replaceState(null, "", url);
      if (id && opts.fly) {
        const ev = data.events.find((e) => e.id === id);
        if (ev) focusEvent(ev);
      }
    },
    [data.events, focusEvent],
  );

  // obsługa linku do konkretnego zdarzenia (?zdarzenie=…)
  useEffect(() => {
    if (urlHandled.current || data.loading || !map || !data.configured) return;
    urlHandled.current = true;
    const id = new URLSearchParams(window.location.search).get(EVENT_PARAM);
    if (!id) return;
    const ev = data.events.find((e) => e.id === id);
    if (ev) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- jednorazowa synchronizacja z adresem URL
      setSelectedId(id);
      focusEvent(ev);
    } else {
      toast.info("To zdarzenie zostało zakończone lub nie jest już aktualne.");
      const url = new URL(window.location.href);
      url.searchParams.delete(EVENT_PARAM);
      window.history.replaceState(null, "", url);
    }
  }, [data.loading, data.events, data.configured, map, focusEvent]);

  const toggleType = (t: EventType) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });

  function locate() {
    if (!("geolocation" in navigator)) {
      toast.error("Twoja przeglądarka nie obsługuje lokalizacji.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
        setUserLocation(loc);
        map?.flyTo([loc.lat, loc.lng], Math.max(map.getZoom(), 16), { duration: 0.6 });
      },
      (err) => {
        setLocating(false);
        toast.error(
          err.code === err.PERMISSION_DENIED
            ? "Nie udzielono zgody na dostęp do lokalizacji."
            : "Nie udało się ustalić Twojej lokalizacji.",
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  async function share(ev: PublicEvent) {
    const url = `${window.location.origin}/?${EVENT_PARAM}=${ev.id}`;
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share && !isDesktop) {
      try {
        await nav.share({ title: ev.title, text: `${ev.title} – PWiK Przemyśl`, url });
        return;
      } catch {
        /* anulowano – kopiujemy link */
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Skopiowano link do zdarzenia.");
    } catch {
      window.prompt("Skopiuj link do zdarzenia:", url);
    }
  }

  function onStreetFound(street: { name: string; ways: LngLat[][] }) {
    setSearched(street);
    setMobileSearch(false);
    map?.flyToBounds(waysBounds(street.ways), {
      maxZoom: 17,
      duration: 0.6,
      paddingTopLeft: isDesktop ? [400, 40] : [24, 90],
      paddingBottomRight: [40, 40],
    });
    const related = data.events.filter((e) => e.streets.some((s) => s.toLowerCase() === street.name.toLowerCase()));
    if (related.length) {
      toast.info(
        `Na ulicy ${street.name} ${related.length === 1 ? "jest 1 aktualne zdarzenie" : `są aktualne zdarzenia: ${related.length}`}.`,
      );
    } else {
      toast.success(`Ulica ${street.name}: brak zgłoszonych utrudnień.`);
    }
  }

  const updateText = data.lastUpdate
    ? formatDateTime(data.lastUpdate)
    : data.fetchedAt
      ? formatDateTime(data.fetchedAt)
      : null;

  const detailsActions = selected ? (
    <>
      <Button size="sm" variant="outline" onClick={() => focusEvent(selected)}>
        <Maximize2 aria-hidden /> Pokaż na mapie
      </Button>
      <Button size="sm" variant="outline" onClick={() => share(selected)}>
        <Share2 aria-hidden /> Udostępnij
      </Button>
    </>
  ) : null;

  const legend = (
    <LegendContent
      events={data.events}
      hidden={hidden}
      onToggle={toggleType}
      onReset={() => setHidden(new Set())}
      onSelect={(id) => {
        setMobileLegend(false);
        select(id, { fly: true });
      }}
      activeFailures={activeFailures}
      plannedWorks={plannedWorks}
    />
  );

  return (
    <div className="relative h-dvh w-full overflow-hidden">
      <h1 className="sr-only">PWiK Przemyśl – mapa awarii i utrudnień</h1>
      <div className="absolute inset-0">
        <PublicMapCanvas
          events={visibleEvents}
          selectedId={selectedId}
          onSelect={(id) => select(id, { fly: !isDesktop })}
          onBackgroundClick={() => selectedId && select(null)}
          onReady={setMap}
          searchedStreet={searched?.ways ?? null}
          userLocation={userLocation}
        />
      </div>

      {/* Nagłówek + wyszukiwarka */}
      <div className="pointer-events-none absolute inset-x-2 top-2 z-[1010] md:inset-x-auto md:top-4 md:left-4 md:w-[360px]">
        <div className="pointer-events-auto rounded-2xl border border-white/60 bg-white/95 p-2.5 shadow-lg shadow-slate-900/10 backdrop-blur md:p-3">
          {!isDesktop && mobileSearch ? (
            <div className="flex items-center gap-1.5">
              <Button
                size="icon-sm"
                variant="ghost"
                onClick={() => setMobileSearch(false)}
                aria-label="Zamknij wyszukiwanie"
              >
                <ArrowLeft />
              </Button>
              <StreetSearch
                className="flex-1"
                inputClassName="h-10"
                autoFocus
                onSelect={onStreetFound}
                onError={(m) => toast.error(m)}
              />
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <BrandLogo />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] leading-tight font-semibold text-primary md:text-base">
                  Mapa awarii i utrudnień
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {data.loading ? (
                    "Wczytywanie danych…"
                  ) : updateText ? (
                    <>
                      <span className="hidden sm:inline">Ostatnia aktualizacja: </span>
                      <span className="sm:hidden">Aktualizacja: </span>
                      <time>{updateText}</time>
                    </>
                  ) : (
                    "PWiK Przemyśl"
                  )}
                </p>
              </div>
              {!isDesktop ? (
                <Button size="icon" variant="ghost" onClick={() => setMobileSearch(true)} aria-label="Szukaj ulicy">
                  <Search />
                </Button>
              ) : null}
            </div>
          )}
          {isDesktop ? (
            <StreetSearch className="mt-2.5" onSelect={onStreetFound} onError={(m) => toast.error(m)} />
          ) : null}
          {searched ? (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-secondary px-2.5 py-1.5 text-xs text-secondary-foreground">
              <span className="truncate">
                Wyszukano: <strong>{searched.name}</strong>
              </span>
              <button
                type="button"
                onClick={() => setSearched(null)}
                className="rounded p-0.5 hover:bg-white focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                aria-label="Usuń zaznaczenie wyszukanej ulicy"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Komunikaty o stanie */}
      <div
        className="pointer-events-none absolute inset-x-0 top-[76px] z-[1005] flex justify-center px-3 md:top-4"
        role="status"
        aria-live="polite"
      >
        {!data.configured ? (
          <p className="pointer-events-auto flex items-center gap-2 rounded-full bg-amber-50 px-4 py-2 text-sm font-medium text-amber-900 shadow-md ring-1 ring-amber-200">
            <AlertTriangle aria-hidden className="size-4" /> Mapa nie jest jeszcze połączona z bazą danych.
          </p>
        ) : data.error ? (
          <p className="pointer-events-auto flex items-center gap-2 rounded-full bg-red-50 px-4 py-2 text-sm font-medium text-red-900 shadow-md ring-1 ring-red-200">
            <AlertTriangle aria-hidden className="size-4" /> {data.error}
          </p>
        ) : data.loading ? (
          <p className="flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-sm text-muted-foreground shadow-md">
            <Loader2 aria-hidden className="size-4 animate-spin" /> Wczytywanie danych…
          </p>
        ) : data.events.length === 0 ? (
          <p className="flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-sm font-medium text-emerald-900 shadow-md ring-1 ring-emerald-200">
            <CheckCircle2 aria-hidden className="size-4 text-emerald-700" /> Brak aktualnych awarii i utrudnień
          </p>
        ) : visibleEvents.length === 0 ? (
          <p className="rounded-full bg-white/95 px-4 py-2 text-sm text-muted-foreground shadow-md">
            Brak zdarzeń dla wybranych filtrów
          </p>
        ) : null}
      </div>

      {/* Legenda – komputer */}
      {isDesktop ? (
        <section
          aria-label="Legenda i filtry"
          className="absolute bottom-8 left-4 z-[1010] w-[300px] rounded-2xl border border-white/60 bg-white/95 shadow-lg shadow-slate-900/10 backdrop-blur"
        >
          <button
            type="button"
            onClick={() => setLegendOpen((v) => !v)}
            aria-expanded={legendOpen}
            className="flex w-full items-center gap-2 rounded-2xl px-4 py-3 text-left text-sm font-semibold text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Layers aria-hidden className="size-4" />
            <span className="flex-1">Legenda</span>
            {!legendOpen ? (
              <span className="text-xs font-medium text-muted-foreground">
                {activeFailures} awarie · {plannedWorks} prace
              </span>
            ) : null}
            <ChevronDown aria-hidden className={cn("size-4 transition", legendOpen && "rotate-180")} />
          </button>
          {legendOpen ? <div className="scrollbar-thin max-h-[60vh] overflow-y-auto px-3 pb-3">{legend}</div> : null}
        </section>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setMobileLegend(true)}
            className="absolute bottom-7 left-2.5 z-[1010] flex items-center gap-2 rounded-full border border-white/60 bg-white/95 px-3.5 py-2.5 text-sm font-semibold text-primary shadow-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Layers aria-hidden className="size-4" />
            Legenda
            <span className="rounded-full bg-red-100 px-1.5 text-xs text-red-800 tabular-nums" aria-label={`${activeFailures} aktywnych awarii`}>
              {activeFailures}
            </span>
            <span className="rounded-full bg-orange-100 px-1.5 text-xs text-orange-800 tabular-nums" aria-label={`${plannedWorks} planowanych prac`}>
              {plannedWorks}
            </span>
          </button>
          <Drawer open={mobileLegend} onOpenChange={setMobileLegend}>
            <DrawerContent>
              <div className="flex items-center justify-between px-4 pt-1 pb-2">
                <DrawerTitle className="text-base font-semibold text-primary">Legenda i filtry</DrawerTitle>
                <Button size="icon-sm" variant="ghost" onClick={() => setMobileLegend(false)} aria-label="Zamknij legendę">
                  <X />
                </Button>
              </div>
              <DrawerDescription className="sr-only">Oznaczenia rodzajów zdarzeń i filtrowanie mapy</DrawerDescription>
              <div className="overflow-y-auto px-4 pb-6">
                {legend}
                {updateText ? (
                  <p className="mt-3 text-xs text-muted-foreground">Ostatnia aktualizacja: {updateText}</p>
                ) : null}
              </div>
            </DrawerContent>
          </Drawer>
        </>
      )}

      {/* Lokalizacja */}
      <Button
        size="icon"
        variant="outline"
        onClick={locate}
        disabled={locating}
        aria-label="Pokaż moją lokalizację"
        title="Pokaż moją lokalizację"
        className="absolute right-[10px] bottom-[122px] z-[1010] size-10 rounded-xl border-white bg-white text-primary shadow-[0_1px_3px_rgb(15_23_42/0.15),0_4px_12px_rgb(15_23_42/0.08)]"
      >
        {locating ? <Loader2 className="animate-spin" /> : <LocateFixed />}
      </Button>

      {/* Szczegóły zdarzenia */}
      {isDesktop ? (
        selected ? (
          <aside
            aria-labelledby="event-title"
            className="absolute top-4 right-4 z-[1020] flex max-h-[calc(100%-9rem)] w-[380px] flex-col rounded-2xl border border-white/60 bg-white shadow-xl shadow-slate-900/15 animate-in fade-in-0 slide-in-from-right-4"
          >
            <div className="flex justify-end px-2 pt-2">
              <Button size="icon-sm" variant="ghost" onClick={() => select(null)} aria-label="Zamknij szczegóły">
                <X />
              </Button>
            </div>
            <div className="scrollbar-thin overflow-y-auto px-5 pb-5">
              <EventDetails event={selected} titleId="event-title" actions={detailsActions} />
            </div>
          </aside>
        ) : null
      ) : (
        <Drawer open={Boolean(selected)} onOpenChange={(o) => !o && select(null)} modal={false}>
          <DrawerContent overlay={false} aria-describedby={undefined} className="max-h-[62dvh]">
            <DrawerTitle className="sr-only">{selected?.title ?? "Szczegóły zdarzenia"}</DrawerTitle>
            <div className="flex justify-end px-2">
              <Button size="icon-sm" variant="ghost" onClick={() => select(null)} aria-label="Zamknij szczegóły">
                <X />
              </Button>
            </div>
            <div className="overflow-y-auto px-4 pb-6">
              {selected ? <EventDetails event={selected} actions={detailsActions} /> : null}
            </div>
          </DrawerContent>
        </Drawer>
      )}
    </div>
  );
}
