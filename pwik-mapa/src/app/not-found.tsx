import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-slate-50 p-6">
      <div className="max-w-sm text-center">
        <p className="text-sm font-semibold text-brand-blue">Błąd 404</p>
        <h1 className="mt-1 text-2xl font-semibold text-primary">Nie znaleziono strony</h1>
        <p className="mt-2 text-sm text-muted-foreground">Sprawdź adres lub wróć do mapy awarii i utrudnień.</p>
        <Link href="/" className="mt-5 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white hover:bg-primary/90">
          Wróć do mapy
        </Link>
      </div>
    </main>
  );
}
