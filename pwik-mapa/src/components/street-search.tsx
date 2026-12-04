"use client";

import { Loader2, MapPin, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { fetchStreetGeometry, fetchStreetSuggestions, type StreetGeometryResponse } from "@/lib/geo/client";
import { cn } from "@/lib/utils";

export interface StreetSearchProps {
  onSelect: (street: StreetGeometryResponse) => void;
  onError?: (message: string) => void;
  placeholder?: string;
  label?: string;
  className?: string;
  inputClassName?: string;
  autoFocus?: boolean;
  /** czyści pole po wybraniu ulicy */
  clearOnSelect?: boolean;
  id?: string;
}

/**
 * Wyszukiwarka ulic (Przemyśl i okolice) z podpowiedziami – wzorzec ARIA combobox.
 */
export function StreetSearch({
  onSelect,
  onError,
  placeholder = "Szukaj ulicy…",
  label = "Wyszukaj ulicę",
  className,
  inputClassName,
  autoFocus,
  clearOnSelect,
  id,
}: StreetSearchProps) {
  const autoId = useId();
  const inputId = id ?? `street-${autoId}`;
  const listId = `${inputId}-list`;
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const q = query.trim();
    abortRef.current?.abort();
    if (q.length < 2) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const t = setTimeout(async () => {
      setLoading(true);
      setMessage(null);
      try {
        const res = await fetchStreetSuggestions(q, ctrl.signal);
        setItems(res);
        setActive(res.length ? 0 : -1);
        setOpen(true);
        if (!res.length) setMessage("Nie znaleziono ulicy o tej nazwie.");
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        setItems([]);
        setOpen(true);
        setMessage((e as Error).message);
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  async function choose(name: string) {
    setOpen(false);
    setQuery(clearOnSelect ? "" : name);
    setResolving(true);
    try {
      const geom = await fetchStreetGeometry(name);
      onSelect(geom);
    } catch (e) {
      const msg = (e as Error).message;
      setMessage(msg);
      onError?.(msg);
    } finally {
      setResolving(false);
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(items.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      if (open && active >= 0 && items[active]) {
        e.preventDefault();
        void choose(items[active]);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const showList = open && query.trim().length >= 2 && (items.length > 0 || message);

  return (
    <div className={cn("relative", className)}>
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={Boolean(showList)}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          autoFocus={autoFocus}
          value={query}
          placeholder={placeholder}
          onChange={(e) => {
            const v = e.target.value;
            setQuery(v);
            if (v.trim().length < 2) {
              setItems([]);
              setMessage(null);
              setOpen(false);
              setLoading(false);
            }
          }}
          onKeyDown={onKeyDown}
          onFocus={() => items.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          className={cn(
            "h-11 w-full rounded-xl border border-input bg-white pr-10 pl-9 text-sm shadow-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40",
            inputClassName,
          )}
        />
        <span className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center">
          {loading || resolving ? (
            <Loader2 aria-label="Wyszukiwanie" className="size-4 animate-spin text-muted-foreground" />
          ) : query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setItems([]);
                setMessage(null);
                setOpen(false);
              }}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              aria-label="Wyczyść wyszukiwanie"
            >
              <X className="size-4" />
            </button>
          ) : null}
        </span>
      </div>
      {showList ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Podpowiedzi ulic"
          className="absolute z-[1100] mt-1.5 max-h-72 w-full overflow-auto rounded-xl border bg-white p-1 shadow-lg"
        >
          {items.map((name, i) => (
            <li
              key={name}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                void choose(name);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm",
                i === active ? "bg-accent text-accent-foreground" : "text-foreground",
              )}
            >
              <MapPin aria-hidden className="size-4 shrink-0 text-brand-blue" />
              {name}
            </li>
          ))}
          {!items.length && message ? (
            <li role="option" aria-selected={false} aria-disabled className="px-3 py-2 text-sm text-muted-foreground">
              {message}
            </li>
          ) : null}
        </ul>
      ) : null}
      <span className="sr-only" aria-live="polite">
        {open && items.length ? `${items.length} podpowiedzi` : ""}
      </span>
    </div>
  );
}
