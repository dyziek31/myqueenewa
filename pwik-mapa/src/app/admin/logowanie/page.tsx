import type { Metadata } from "next";
import { Suspense } from "react";
import { BrandLogo } from "@/components/brand";
import { LoginForm } from "@/components/admin/login-form";

export const metadata: Metadata = {
  title: "Logowanie pracownika",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-gradient-to-b from-slate-50 to-blue-50/60 p-4">
      <div className="w-full max-w-sm rounded-2xl border bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <BrandLogo />
          <div>
            <h1 className="text-lg leading-tight font-semibold text-primary">Panel pracownika</h1>
            <p className="text-sm text-muted-foreground">Mapa awarii i utrudnień PWiK</p>
          </div>
        </div>
        <Suspense fallback={null}>
          <LoginForm />
        </Suspense>
        <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
          Dostęp wyłącznie dla upoważnionych pracowników PWiK. Konta zakłada administrator systemu.
        </p>
      </div>
    </main>
  );
}
