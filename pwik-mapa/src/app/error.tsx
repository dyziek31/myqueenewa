"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-slate-50 p-6">
      <div className="max-w-sm text-center" role="alert">
        <h1 className="text-2xl font-semibold text-primary">Coś poszło nie tak</h1>
        <p className="mt-2 text-sm text-muted-foreground">Wystąpił nieoczekiwany błąd. Spróbuj ponownie za chwilę.</p>
        <button
          type="button"
          onClick={reset}
          className="mt-5 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white hover:bg-primary/90"
        >
          Spróbuj ponownie
        </button>
      </div>
    </main>
  );
}
