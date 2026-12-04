"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { deleteEvent, setEventStatus } from "@/app/admin/actions";

export function useEventActions() {
  const router = useRouter();
  return {
    async changeStatus(id: string, status: string) {
      const r = await setEventStatus(id, status);
      if (r.ok) {
        toast.success(r.message ?? "Zapisano.");
        router.refresh();
      } else toast.error(r.message);
      return r.ok;
    },
    async remove(id: string, after?: () => void) {
      const r = await deleteEvent(id);
      if (r.ok) {
        toast.success(r.message ?? "Usunięto.");
        after?.();
        router.refresh();
      } else toast.error(r.message);
      return r.ok;
    },
  };
}
