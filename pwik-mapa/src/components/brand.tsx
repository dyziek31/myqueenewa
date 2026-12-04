import { cn } from "@/lib/utils";

/**
 * Logo PWiK z `public/logo/pwik.png`. Można je podmienić zmienną
 * NEXT_PUBLIC_BRAND_LOGO (np. /logo/pwik-logo.svg); wartość „none”
 * przywraca tekstowy znacznik „PWiK”.
 */
const LOGO_ENV = process.env.NEXT_PUBLIC_BRAND_LOGO;
const LOGO_SRC = LOGO_ENV === "none" ? "" : LOGO_ENV || "/logo/pwik.png";

export function BrandLogo({ className }: { className?: string }) {
  if (LOGO_SRC) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- logo może być SVG dowolnego rozmiaru
      <img
        src={LOGO_SRC}
        alt="PWiK Przemyśl"
        className={cn("h-9 w-auto max-w-[90px] object-contain", className)}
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
