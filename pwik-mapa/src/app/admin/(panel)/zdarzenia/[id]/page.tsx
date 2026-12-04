import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventEditor } from "@/components/admin/event-editor";
import { EventHistoryList } from "@/components/admin/event-history-list";
import { getEvent, getEventHistory, getStaffNames, listCurrentEvents } from "@/lib/events/dal.server";

export const metadata: Metadata = { title: "Edycja zdarzenia" };

export default async function EditEventPage({ params }: PageProps<"/admin/zdarzenia/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [event, history, names, current] = await Promise.all([
    getEvent(id),
    getEventHistory(id),
    getStaffNames(),
    listCurrentEvents(),
  ]);
  if (!event) notFound();
  return (
    <EventEditor
      key={`${event.id}-${event.updated_at}`}
      initial={event}
      contextEvents={current}
      footer={
        <section aria-labelledby="hist-title" className="mt-6 rounded-2xl border bg-white p-4">
          <h2 id="hist-title" className="mb-3 text-sm font-semibold text-primary">
            Historia zmian
          </h2>
          <EventHistoryList entries={history} names={names} />
        </section>
      }
    />
  );
}
