"use client";

import {
  Archive,
  CheckCircle2,
  Eye,
  EyeOff,
  ExternalLink,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { saveEvent } from "@/app/admin/actions";
import { EventDetails, StatusBadge } from "@/components/event-details";
import { EventTypeIcon } from "@/components/event-icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { EDITABLE_PUBLIC_STATUSES, EVENT_STATUS_LABEL, EVENT_TYPE_META, EVENT_TYPES } from "@/lib/events/constants";
import type { SaveIntent } from "@/lib/events/schema";
import type { EventGeometry, EventRecord, EventStatus, EventType, GeometryMode } from "@/lib/events/types";
import type { StreetGeometryResponse } from "@/lib/geo/client";
import { geometryBounds } from "@/lib/geo/geojson";
import { mergeWays, segmentAlongStreet, snapToWays, type LngLat } from "@/lib/geo/street-graph";
import { formatDateTime, isoToWarsawLocal, nowWarsawLocal, warsawLocalToIso } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { EditorTool } from "./admin-map";
import { ConfirmButton } from "./confirm-button";
import { CurrentEventsList } from "./current-events-list";
import { GeometryPanel } from "./geometry-panel";
import { useEventActions } from "./use-event-actions";

const AdminMap = dynamic(() => import("./admin-map"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center bg-[#eef2f6]">
      <Loader2 className="size-6 animate-spin text-primary" aria-label="Wczytywanie mapy" />
    </div>
  ),
});

/** maks. odległość (m) wskazanego punktu od wybranej ulicy w trybie odcinka */
const MAX_SNAP_METERS = 150;

function Field({
  id,
  label,
  required,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>
        {label}
        {required ? <span className="text-destructive" aria-hidden>*</span> : null}
      </Label>
      {children}
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function linesOf(g: EventGeometry | null): LngLat[][] {
  if (!g) return [];
  if (g.type === "MultiLineString") return g.coordinates as LngLat[][];
  if (g.type === "LineString") return [g.coordinates as LngLat[]];
  return [];
}

export interface EventEditorProps {
  initial: EventRecord | null;
  /** zdarzenia w tle mapy (bieżące) */
  contextEvents: EventRecord[];
  /** dodatkowa treść pod formularzem (np. historia zmian) */
  footer?: ReactNode;
  /** czy pokazać zakładkę „Bieżące zdarzenia” */
  showCurrentList?: boolean;
}

export function EventEditor({ initial, contextEvents, footer, showCurrentList }: EventEditorProps) {
  const router = useRouter();
  const actions = useEventActions();
  const isNew = !initial;
  const isPublished = Boolean(initial?.published_at);

  const [tab, setTab] = useState(isNew ? "new" : "edit");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [type, setType] = useState<EventType>(initial?.type ?? "failure");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [streets, setStreets] = useState<string[]>(initial?.streets ?? []);
  const [streetInput, setStreetInput] = useState("");
  const [addressRange, setAddressRange] = useState(initial?.address_range ?? "");
  const [startsLocal, setStartsLocal] = useState(
    initial ? isoToWarsawLocal(initial.starts_at) : nowWarsawLocal(),
  );
  const [endsLocal, setEndsLocal] = useState(isoToWarsawLocal(initial?.estimated_ends_at));
  const [endUnknown, setEndUnknown] = useState(initial?.end_unknown ?? false);
  const [status, setStatus] = useState<EventStatus>(
    initial && initial.status !== "draft" ? initial.status : "active",
  );
  const [publicMessage, setPublicMessage] = useState(initial?.public_message ?? "");

  const [mode, setMode] = useState<GeometryMode>(initial?.geometry_mode ?? "point");
  const [geometry, setGeometry] = useState<EventGeometry | null>(initial?.geometry ?? null);
  const [tool, setTool] = useState<EditorTool>("idle");
  const [street, setStreet] = useState<StreetGeometryResponse | null>(null);
  const [segmentStart, setSegmentStart] = useState<LngLat | null>(null);
  const [pendingMode, setPendingMode] = useState<GeometryMode | null>(null);
  const [preview, setPreview] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ bounds: [[number, number], [number, number]]; key: number } | null>(() => {
    const b = initial?.geometry ? geometryBounds(initial.geometry) : null;
    return b ? { bounds: b, key: 1 } : null;
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<SaveIntent | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const focusOn = (g: EventGeometry | null) => {
    const b = g ? geometryBounds(g) : null;
    if (b) setFocus((f) => ({ bounds: b, key: (f?.key ?? 0) + 1 }));
  };

  const addStreetName = (name: string) => {
    const n = name.trim();
    if (!n) return;
    setStreets((list) => (list.some((s) => s.toLowerCase() === n.toLowerCase()) ? list : [...list, n]));
  };

  const updateGeometry = (g: EventGeometry | null) => {
    setGeometry(g);
    setErrors((e) => ({ ...e, geometry: "" }));
  };

  function applyMode(m: GeometryMode) {
    setMode(m);
    updateGeometry(null);
    setTool("idle");
    setStreet(null);
    setSegmentStart(null);
    setPendingMode(null);
  }

  function requestMode(m: GeometryMode) {
    if (m === mode) return;
    if (geometry) setPendingMode(m);
    else applyMode(m);
  }

  function onStreet(s: StreetGeometryResponse) {
    addStreetName(s.name);
    const lines = mergeWays(s.ways);
    const b = geometryBounds({ type: "MultiLineString", coordinates: s.ways });
    if (b) setFocus((f) => ({ bounds: b, key: (f?.key ?? 0) + 1 }));
    if (mode === "street") {
      updateGeometry({ type: "MultiLineString", coordinates: [...linesOf(geometry), ...lines] });
      setStreet(null);
      toast.success(`Podświetlono ulicę ${s.name}.`);
    } else {
      setStreet(s);
      setSegmentStart(null);
    }
  }

  function onMapClick(p: LngLat) {
    if (preview) return;
    if (mode === "point") {
      updateGeometry({ type: "Point", coordinates: p });
      return;
    }
    if (mode !== "segment") return;
    if (!street) {
      toast.info("Najpierw wyszukaj ulicę albo użyj „Rysuj ręcznie”.");
      return;
    }
    const snap = snapToWays(street.ways, p);
    if (!snap || snap.distance > MAX_SNAP_METERS) {
      toast.warning(`Kliknij bliżej ulicy ${street.name} (zaznaczonej przerywaną linią).`);
      return;
    }
    if (!segmentStart) {
      setSegmentStart(snap.point);
      return;
    }
    const seg = segmentAlongStreet(street.ways, segmentStart, p);
    if (!seg) {
      toast.error("Nie udało się wyznaczyć ciągłego odcinka między tymi punktami. Wskaż inne punkty lub narysuj odcinek ręcznie.");
      return;
    }
    updateGeometry({ type: "MultiLineString", coordinates: [...linesOf(geometry), seg.coordinates] });
    setSegmentStart(null);
    toast.success(`Dodano odcinek ulicy ${street.name} (${Math.round(seg.length)} m). Możesz dodać kolejny.`);
  }

  function undoLast() {
    if (!geometry) return;
    if (geometry.type === "MultiLineString") {
      const c = geometry.coordinates.slice(0, -1);
      updateGeometry(c.length ? { type: "MultiLineString", coordinates: c } : null);
    } else if (geometry.type === "MultiPolygon") {
      const c = geometry.coordinates.slice(0, -1);
      updateGeometry(c.length === 1 ? { type: "Polygon", coordinates: c[0] } : { type: "MultiPolygon", coordinates: c });
    } else updateGeometry(null);
  }

  const startsIso = warsawLocalToIso(startsLocal);
  const effectiveStatus: EventStatus = isPublished
    ? status
    : startsIso && new Date(startsIso) > new Date() && status === "active"
      ? "planned"
      : status;

  const previewEvent = useMemo(
    () =>
      geometry
        ? {
            id: "__preview__",
            title: title || "(bez tytułu)",
            type,
            status: effectiveStatus === "draft" ? "active" : effectiveStatus,
            geometry,
          }
        : null,
    [geometry, title, type, effectiveStatus],
  );

  const context = useMemo(
    () => contextEvents.filter((e) => e.id !== initial?.id && e.status !== "draft"),
    [contextEvents, initial?.id],
  );

  async function submit(intent: SaveIntent) {
    setTool("idle");
    const starts = warsawLocalToIso(startsLocal);
    const ends = endUnknown ? null : warsawLocalToIso(endsLocal);
    const localErrors: Record<string, string> = {};
    if (!starts) localErrors.starts_at = "Podaj datę i godzinę rozpoczęcia.";
    if (!endUnknown && endsLocal && !ends) localErrors.estimated_ends_at = "Niepoprawna data zakończenia.";
    if (Object.keys(localErrors).length) {
      setErrors(localErrors);
      toast.error("Popraw zaznaczone pola formularza.");
      return;
    }
    const pendingStreet = streetInput.trim();
    const allStreets = pendingStreet ? [...streets, pendingStreet] : streets;
    setSaving(intent);
    const res = await saveEvent({
      id: initial?.id,
      intent,
      title,
      type,
      description,
      streets: allStreets,
      address_range: addressRange,
      status: intent === "draft" ? "draft" : isPublished ? status : intent === "publish" ? effectiveStatus : "draft",
      starts_at: starts,
      estimated_ends_at: ends,
      end_unknown: endUnknown,
      geometry,
      geometry_mode: geometry ? mode : null,
      public_message: publicMessage,
    });
    setSaving(null);
    if (!res.ok) {
      setErrors(res.errors ?? {});
      toast.error(res.message);
      const first = res.errors ? Object.keys(res.errors)[0] : null;
      if (first) {
        const el = formRef.current?.querySelector<HTMLElement>(`[data-field="${first}"]`);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }
    if (pendingStreet) {
      setStreets(allStreets);
      setStreetInput("");
    }
    setErrors({});
    toast.success(res.message ?? "Zapisano.");
    if (isNew) router.push(`/admin/zdarzenia/${res.id}`);
    else router.refresh();
  }

  const typeMeta = EVENT_TYPE_META[type];
  const busy = saving !== null;

  const form = (
    <form
      ref={formRef}
      className="flex flex-col gap-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit(isNew || !isPublished ? "publish" : "save");
      }}
    >
      {!isNew && initial ? (
        <div className="flex flex-col gap-2 rounded-xl border bg-white p-3">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={initial.status} />
            {initial.is_demo ? (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">Dane testowe</span>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            {initial.published_at
              ? `Opublikowano ${formatDateTime(initial.published_at)}`
              : "Szkic – niewidoczny dla mieszkańców"}
            {" · "}ostatnia zmiana {formatDateTime(initial.updated_at)}
          </p>
          {initial.published_at && ["planned", "active", "in_progress"].includes(initial.status) ? (
            <a
              href={`/?zdarzenie=${initial.id}`}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-blue hover:underline"
            >
              Zobacz na mapie publicznej <ExternalLink aria-hidden className="size-3" />
            </a>
          ) : null}
        </div>
      ) : null}

      <div data-field="type">
        <Field id="ev-type" label="Rodzaj ostrzeżenia" required error={errors.type}>
          <Select value={type} onValueChange={(v) => setType(v as EventType)}>
            <SelectTrigger id="ev-type" aria-invalid={Boolean(errors.type)}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EVENT_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  <span className="flex items-center gap-2">
                    <EventTypeIcon type={t} size="sm" /> {EVENT_TYPE_META[t].label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <div data-field="title">
        <Field id="ev-title" label="Tytuł" required error={errors.title} hint="Krótko i konkretnie, np. „Awaria wodociągu – brak wody”.">
          <Input
            id="ev-title"
            value={title}
            maxLength={160}
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? "ev-title-error" : "ev-title-hint"}
            required
          />
        </Field>
      </div>

      <div data-field="geometry" className="rounded-2xl border bg-white p-3.5">
        <GeometryPanel
          mode={mode}
          onModeChange={requestMode}
          geometry={geometry}
          tool={tool}
          onToolChange={setTool}
          onClear={() => {
            updateGeometry(null);
            setSegmentStart(null);
            setTool("idle");
          }}
          onUndo={undoLast}
          onStreet={onStreet}
          onStreetError={(m) =>
            toast.error(m, { description: "Możesz zaznaczyć miejsce ręcznie przyciskiem „Rysuj ręcznie”." })
          }
          streetName={street?.name ?? null}
          segmentStart={segmentStart}
          onCancelSegment={() => setSegmentStart(null)}
          error={errors.geometry || undefined}
        />
        {pendingMode ? (
          <div role="alertdialog" aria-label="Zmiana trybu" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-200">
            Zmiana trybu usunie bieżące zaznaczenie na mapie. Kontynuować?
            <div className="mt-2 flex gap-2">
              <Button type="button" size="sm" onClick={() => applyMode(pendingMode)}>
                Tak, zmień tryb
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setPendingMode(null)}>
                Anuluj
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <div data-field="streets">
        <Field id="ev-streets" label="Ulice" error={errors.streets} hint="Ulice wybrane na mapie dodają się automatycznie. Wpisz nazwę i naciśnij Enter, aby dodać ręcznie.">
          {streets.length ? (
            <ul className="flex flex-wrap gap-1.5" aria-label="Wybrane ulice">
              {streets.map((s) => (
                <li key={s} className="inline-flex items-center gap-1 rounded-full bg-secondary py-1 pr-1 pl-3 text-sm text-secondary-foreground">
                  {s}
                  <button
                    type="button"
                    onClick={() => setStreets((l) => l.filter((x) => x !== s))}
                    className="rounded-full p-0.5 hover:bg-white focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    aria-label={`Usuń ulicę ${s}`}
                  >
                    <X className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex gap-2">
            <Input
              id="ev-streets"
              value={streetInput}
              placeholder="np. Adama Mickiewicza"
              onChange={(e) => setStreetInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addStreetName(streetInput);
                  setStreetInput("");
                }
              }}
              aria-describedby="ev-streets-hint"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Dodaj ulicę"
              onClick={() => {
                addStreetName(streetInput);
                setStreetInput("");
              }}
            >
              <Plus />
            </Button>
          </div>
        </Field>
      </div>

      <div data-field="address_range">
        <Field id="ev-range" label="Numery budynków (opcjonalnie)" error={errors.address_range} hint="np. 1–25, 30, 32A lub „numery parzyste 2–40”.">
          <Input id="ev-range" value={addressRange} maxLength={500} onChange={(e) => setAddressRange(e.target.value)} aria-describedby="ev-range-hint" />
        </Field>
      </div>

      <div data-field="description">
        <Field id="ev-desc" label="Opis" error={errors.description}>
          <Textarea id="ev-desc" rows={4} value={description} maxLength={4000} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div data-field="starts_at">
          <Field id="ev-start" label="Rozpoczęcie" required error={errors.starts_at}>
            <Input
              id="ev-start"
              type="datetime-local"
              value={startsLocal}
              onChange={(e) => setStartsLocal(e.target.value)}
              aria-invalid={Boolean(errors.starts_at)}
              required
            />
          </Field>
        </div>
        <div data-field="estimated_ends_at">
          <Field id="ev-end" label="Przewidywane zakończenie" error={errors.estimated_ends_at}>
            <Input
              id="ev-end"
              type="datetime-local"
              value={endUnknown ? "" : endsLocal}
              disabled={endUnknown}
              min={startsLocal}
              onChange={(e) => setEndsLocal(e.target.value)}
              aria-invalid={Boolean(errors.estimated_ends_at)}
            />
          </Field>
        </div>
      </div>
      <div className="-mt-2 flex items-center gap-2">
        <Checkbox id="ev-unknown" checked={endUnknown} onCheckedChange={(v) => setEndUnknown(v === true)} />
        <Label htmlFor="ev-unknown" className="font-normal">
          Nieznany termin zakończenia
        </Label>
      </div>
      <p className="-mt-3 text-xs text-muted-foreground">Godziny w czasie polskim (Europe/Warsaw).</p>

      <div data-field="status">
        <Field
          id="ev-status"
          label={isPublished ? "Status" : "Status po publikacji"}
          error={errors.status}
          hint={
            !isPublished && effectiveStatus === "planned" && status === "active"
              ? "Rozpoczęcie jest w przyszłości – zdarzenie zostanie opublikowane jako zaplanowane."
              : undefined
          }
        >
          <Select value={status} onValueChange={(v) => setStatus(v as EventStatus)}>
            <SelectTrigger id="ev-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(isPublished && !EDITABLE_PUBLIC_STATUSES.includes(status)
                ? [...EDITABLE_PUBLIC_STATUSES, status]
                : EDITABLE_PUBLIC_STATUSES
              ).map((s) => (
                <SelectItem key={s} value={s}>
                  {EVENT_STATUS_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <div data-field="public_message">
        <Field id="ev-msg" label="Komunikat dla mieszkańców (opcjonalnie)" error={errors.public_message} hint="Wyróżniony na mapie, np. informacja o beczkowozie.">
          <Textarea id="ev-msg" rows={3} value={publicMessage} maxLength={1000} onChange={(e) => setPublicMessage(e.target.value)} aria-describedby="ev-msg-hint" />
        </Field>
      </div>

      {/* przyciski akcji */}
      <div className="sticky bottom-0 -mx-4 flex flex-col gap-2 border-t bg-slate-50/95 px-4 py-3 backdrop-blur">
        <div className="flex flex-wrap gap-2">
          {!isPublished ? (
            <>
              <Button type="submit" disabled={busy} className="flex-1">
                {saving === "publish" ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
                Opublikuj
              </Button>
              <Button type="button" variant="outline" disabled={busy} onClick={() => submit("draft")}>
                {saving === "draft" ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
                {isNew ? "Zapisz jako szkic" : "Zapisz szkic"}
              </Button>
            </>
          ) : (
            <Button type="submit" disabled={busy} className="flex-1">
              {saving === "save" ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
              Zapisz zmiany
            </Button>
          )}
          <Button
            type="button"
            variant={preview ? "secondary" : "outline"}
            aria-pressed={preview}
            onClick={() => {
              if (!geometry) {
                toast.info("Najpierw zaznacz miejsce na mapie.");
                return;
              }
              setTool("idle");
              setPreview((v) => !v);
              if (!preview) focusOn(geometry);
            }}
          >
            {preview ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
            {preview ? "Zakończ podgląd" : "Podgląd na mapie"}
          </Button>
        </div>
        {initial ? (
          <div className="flex flex-wrap gap-2">
            {initial.published_at && ["planned", "active", "in_progress"].includes(initial.status) ? (
              <ConfirmButton
                variant="success"
                className="flex-1"
                title="Zakończyć zdarzenie?"
                description="Oznaczenie zniknie z mapy publicznej. Zdarzenie pozostanie w historii panelu."
                confirmLabel="Zakończ zdarzenie"
                confirmVariant="success"
                onConfirm={() => actions.changeStatus(initial.id, "resolved")}
              >
                <CheckCircle2 aria-hidden /> Zakończ zdarzenie
              </ConfirmButton>
            ) : null}
            {initial.status === "resolved" ? (
              <>
                <ConfirmButton
                  title="Przywrócić zdarzenie?"
                  description="Zdarzenie wróci na mapę publiczną ze statusem „Aktywne”."
                  confirmLabel="Przywróć"
                  onConfirm={() => actions.changeStatus(initial.id, "active")}
                >
                  <RotateCcw aria-hidden /> Przywróć jako aktywne
                </ConfirmButton>
                <ConfirmButton
                  title="Zarchiwizować zdarzenie?"
                  description="Zdarzenie zostanie przeniesione do archiwum. Nadal będzie dostępne w historii."
                  confirmLabel="Archiwizuj"
                  onConfirm={() => actions.changeStatus(initial.id, "archived")}
                >
                  <Archive aria-hidden /> Archiwizuj
                </ConfirmButton>
              </>
            ) : null}
            {initial.status === "draft" ? (
              <ConfirmButton
                variant="ghost"
                className="text-destructive"
                title="Usunąć szkic?"
                description="Szkic zostanie trwale usunięty. Tej operacji nie można cofnąć."
                confirmLabel="Usuń szkic"
                confirmVariant="destructive"
                onConfirm={() => actions.remove(initial.id, () => router.push("/admin"))}
              >
                <Trash2 aria-hidden /> Usuń szkic
              </ConfirmButton>
            ) : null}
          </div>
        ) : null}
      </div>
    </form>
  );

  const mapHint =
    preview
      ? "Podgląd – tak zdarzenie zobaczą mieszkańcy."
      : mode === "point" && !geometry
        ? "Kliknij na mapie miejsce zdarzenia"
        : mode === "segment" && street && !segmentStart && tool === "idle"
          ? `Kliknij początek odcinka (ul. ${street.name})`
          : mode === "segment" && segmentStart
            ? "Kliknij koniec odcinka"
            : null;

  return (
    <div className="flex h-full flex-col lg:flex-row">
      <aside className="order-2 flex min-h-0 flex-1 flex-col border-r bg-slate-50 lg:order-1 lg:w-[460px] lg:flex-none">
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-4 pt-4">
          {isNew && showCurrentList ? (
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList className="mb-4">
                <TabsTrigger value="new">
                  <Plus aria-hidden className="size-4" /> Nowe zdarzenie
                </TabsTrigger>
                <TabsTrigger value="list">Bieżące ({contextEvents.length})</TabsTrigger>
              </TabsList>
              <TabsContent value="new">{form}</TabsContent>
              <TabsContent value="list" className="pb-6">
                <CurrentEventsList
                  events={contextEvents}
                  highlightId={highlightId}
                  onHighlight={(id) => {
                    setHighlightId(id);
                    const ev = contextEvents.find((e) => e.id === id);
                    if (ev?.geometry) focusOn(ev.geometry);
                    else toast.info("To zdarzenie nie ma jeszcze zaznaczenia na mapie.");
                  }}
                />
              </TabsContent>
            </Tabs>
          ) : (
            <>
              <div className="mb-4 flex items-center justify-between gap-2">
                <h1 className="text-lg font-semibold text-primary">{isNew ? "Nowe zdarzenie" : "Edycja zdarzenia"}</h1>
                <Link href="/admin" className="text-sm font-medium text-brand-blue hover:underline">
                  ← Wszystkie zdarzenia
                </Link>
              </div>
              {form}
              {footer ? <div className="pb-6">{footer}</div> : null}
            </>
          )}
        </div>
      </aside>

      <section aria-label="Mapa" className="relative order-1 h-[45vh] shrink-0 lg:order-2 lg:h-auto lg:flex-1">
        <AdminMap
          mode={mode}
          geometry={geometry}
          onGeometryChange={updateGeometry}
          tool={tool}
          onToolDone={() => setTool("idle")}
          onMapClick={onMapClick}
          streetWays={mode === "segment" ? (street?.ways ?? null) : null}
          segmentStart={segmentStart}
          eventType={type}
          contextEvents={tab === "list" ? contextEvents.filter((e) => e.geometry) : context}
          highlightId={highlightId}
          onContextSelect={tab === "list" ? (id) => setHighlightId(id) : undefined}
          preview={preview && previewEvent ? previewEvent : null}
          focus={focus}
        />
        {mapHint && tab !== "list" ? (
          <div className="pointer-events-none absolute top-3 left-3 z-[1000] flex max-w-[calc(100%-5rem)] items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-white shadow-lg">
            <EventTypeIcon type={type} size="sm" />
            {mapHint}
          </div>
        ) : null}
        {preview && geometry ? (
          <div className="absolute right-3 bottom-8 z-[1000] hidden w-[360px] rounded-2xl border bg-white p-4 shadow-xl md:block">
            <EventDetails
              event={{
                title: title || "(bez tytułu)",
                type,
                status: effectiveStatus === "draft" ? "active" : effectiveStatus,
                description,
                streets,
                address_range: addressRange || null,
                starts_at: startsIso ?? new Date().toISOString(),
                estimated_ends_at: endUnknown ? null : warsawLocalToIso(endsLocal),
                end_unknown: endUnknown,
                public_message: publicMessage || null,
                updated_at: new Date().toISOString(),
                is_demo: initial?.is_demo ?? false,
              }}
            />
          </div>
        ) : null}
        {!preview && tab !== "list" ? (
          <div className={cn("pointer-events-none absolute bottom-7 left-3 z-[1000] rounded-lg bg-white/90 px-2.5 py-1 text-xs shadow")}>
            <span style={{ color: typeMeta.ink }} className="font-semibold">
              {typeMeta.label}
            </span>
          </div>
        ) : null}
      </section>
    </div>
  );
}
