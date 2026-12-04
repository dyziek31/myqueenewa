import { cn } from "@/lib/utils";

/**
 * Miejsce na oficjalne logo PWiK.
 * Aby użyć właściwego logo: umieść plik w `public/logo/` (np. pwik-logo.svg)
 * i ustaw zmienną NEXT_PUBLIC_BRAND_LOGO=/logo/pwik-logo.svg.
 * Do tego czasu wyświetlany jest neutralny znacznik tekstowy „PWiK”.
 */
const LOGO_SRC = process.env.NEXT_PUBLIC_BRAND_LOGO || "";

export function BrandLogo({ className }: { className?: string }) {
  if (LOGO_SRC) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- logo może być SVG dowolnego rozmiaru
      <img
        src={LOGO_SRC}
        alt="PWiK Przemyśl"
        className={cn("h-9 w-auto max-w-[120px] object-contain", className)}
      />
    );
  }
  return (
    <span
      className={cn(
        "inline-grid h-9 min-w-9 shrink-0 place-items-center rounded-lg border-2 border-dashed border-primary/30 bg-secondary px-1.5 text-[11px] font-bold tracking-tight text-primary",
        className,
      )}
      title="Miejsce na logo PWiK"
    >
      PWiK
    </span>
  );
}
