import { EVENT_STATUS_LABEL, FIELD_LABEL, HISTORY_ACTION_LABEL } from "@/lib/events/constants";
import type { EventHistoryEntry } from "@/lib/events/types";
import { formatShortDateTime } from "@/lib/time";

export function EventHistoryList({
  entries,
  names,
}: {
  entries: EventHistoryEntry[];
  names: Record<string, string>;
}) {
  if (!entries.length) return <p className="text-sm text-muted-foreground">Brak wpisów.</p>;
  return (
    <ol className="relative flex flex-col gap-3 border-l border-border pl-4">
      {entries.map((h) => (
        <li key={h.id} className="relative">
          <span aria-hidden className="absolute top-1.5 -left-[21px] size-2.5 rounded-full bg-primary/70 ring-2 ring-white" />
          <p className="text-sm font-medium">
            {HISTORY_ACTION_LABEL[h.action] ?? h.action}
            {h.action === "status_changed" && h.old_status && h.new_status
              ? `: ${EVENT_STATUS_LABEL[h.old_status]} → ${EVENT_STATUS_LABEL[h.new_status]}`
              : null}
          </p>
          <p className="text-xs text-muted-foreground">
            {formatShortDateTime(h.changed_at)} · {h.changed_by ? (names[h.changed_by] ?? "pracownik") : "system"}
          </p>
          {h.action === "updated" && h.changed_fields.length ? (
            <p className="text-xs text-muted-foreground">
              Zmienione: {h.changed_fields.map((f) => FIELD_LABEL[f] ?? f).join(", ")}
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
