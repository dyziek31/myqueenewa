import { ExternalLink, History, LogOut, MapPinned } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/app/admin/actions";
import { BrandLogo } from "@/components/brand";
import type { StaffProfile } from "@/lib/events/types";
import { AdminNavLink } from "./nav-link";

export function AdminShell({ profile, children }: { profile: StaffProfile; children: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col bg-slate-50">
      <header className="z-[1100] flex h-14 shrink-0 items-center gap-3 border-b bg-white px-3 shadow-sm sm:px-4">
        <Link href="/admin" className="flex items-center gap-2.5 rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          <BrandLogo className="h-8" />
          <span className="hidden text-sm leading-tight font-semibold text-primary sm:block">
            Panel pracownika
            <span className="block text-xs font-normal text-muted-foreground">Mapa awarii i utrudnień</span>
          </span>
        </Link>
        <nav aria-label="Panel" className="ml-2 flex items-center gap-1">
          <AdminNavLink href="/admin" icon={<MapPinned aria-hidden className="size-4" />}>
            Zdarzenia
          </AdminNavLink>
          <AdminNavLink href="/admin/historia" icon={<History aria-hidden className="size-4" />}>
            Historia
          </AdminNavLink>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <a
            href="/"
            target="_blank"
            rel="noopener"
            className="hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground md:inline-flex"
          >
            Mapa publiczna <ExternalLink aria-hidden className="size-3.5" />
            <span className="sr-only">(otwiera się w nowej karcie)</span>
          </a>
          <span className="hidden max-w-48 truncate text-right text-sm lg:block">
            <span className="block truncate font-medium">{profile.full_name || profile.email}</span>
            <span className="block text-xs text-muted-foreground">
              {profile.role === "admin" ? "Administrator" : "Redaktor"}
            </span>
          </span>
          <form action={signOut}>
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <LogOut aria-hidden className="size-4" />
              <span className="hidden sm:inline">Wyloguj</span>
            </button>
          </form>
        </div>
      </header>
      <main id="main" className="min-h-0 flex-1">
        {children}
      </main>
    </div>
  );
}

export function AdminShellSkeleton() {
  return (
    <div className="flex h-dvh flex-col bg-slate-50" aria-busy="true">
      <div className="h-14 border-b bg-white" />
      <div className="grid flex-1 place-items-center text-sm text-muted-foreground">Wczytywanie panelu…</div>
    </div>
  );
}
