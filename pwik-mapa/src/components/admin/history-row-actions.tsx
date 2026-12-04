"use client";

import { Archive, Trash2 } from "lucide-react";
import type { EventStatus } from "@/lib/events/types";
import { ConfirmButton } from "./confirm-button";
import { useEventActions } from "./use-event-actions";

export function HistoryRowActions({
  id,
  title,
  status,
  canDelete,
}: {
  id: string;
  title: string;
  status: EventStatus;
  canDelete: boolean;
}) {
  const actions = useEventActions();
  return (
    <>
      {status === "resolved" ? (
        <ConfirmButton
          size="sm"
          title="Zarchiwizować zdarzenie?"
          description={`„${title}” zostanie przeniesione do archiwum.`}
          confirmLabel="Archiwizuj"
          onConfirm={() => actions.changeStatus(id, "archived")}
        >
          <Archive aria-hidden /> Archiwizuj
        </ConfirmButton>
      ) : null}
      {canDelete ? (
        <ConfirmButton
          size="sm"
          variant="ghost"
          className="text-destructive"
          title="Usunąć zdarzenie?"
          description={`„${title}” zostanie trwale usunięte. Wpis o usunięciu pozostanie w dzienniku zmian bazy.`}
          confirmLabel="Usuń"
          confirmVariant="destructive"
          onConfirm={() => actions.remove(id)}
        >
          <Trash2 aria-hidden /> <span className="sr-only">Usuń: {title}</span>
        </ConfirmButton>
      ) : null}
    </>
  );
}
