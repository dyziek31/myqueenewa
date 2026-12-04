import type { Metadata } from "next";
import { EventEditor } from "@/components/admin/event-editor";
import { listCurrentEvents } from "@/lib/events/dal.server";

export const metadata: Metadata = { title: "Zdarzenia" };

export default async function AdminHomePage() {
  const current = await listCurrentEvents();
  return <EventEditor key="new" initial={null} contextEvents={current} showCurrentList />;
}
