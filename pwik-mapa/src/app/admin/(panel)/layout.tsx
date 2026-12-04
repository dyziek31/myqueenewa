import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminShell, AdminShellSkeleton } from "@/components/admin/admin-shell";
import { NoAccess } from "@/components/admin/no-access";
import { requireStaffPage } from "@/lib/events/dal.server";

export const metadata: Metadata = {
  title: { default: "Panel pracownika", template: "%s – Panel PWiK" },
  robots: { index: false, follow: false },
};

async function Gate({ children }: { children: React.ReactNode }) {
  const check = await requireStaffPage();
  if (check.status !== "ok") return <NoAccess email={check.email} />;
  return <AdminShell profile={check.session.profile}>{children}</AdminShell>;
}

export default function PanelLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<AdminShellSkeleton />}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}
