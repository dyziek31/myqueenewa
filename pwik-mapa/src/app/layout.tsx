import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { Toaster } from "@/components/ui/sonner";
import { SITE_URL } from "@/lib/env";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Mapa awarii i utrudnień – PWiK Przemyśl",
    template: "%s – PWiK Przemyśl",
  },
  description:
    "Aktualne awarie wodociągowe, przerwy w dostawie wody, planowane prace i utrudnienia Przedsiębiorstwa Wodociągów i Kanalizacji w Przemyślu na interaktywnej mapie.",
  applicationName: "PWiK Mapa",
  keywords: ["PWiK", "Przemyśl", "awaria wody", "przerwa w dostawie wody", "wodociągi", "mapa awarii"],
  openGraph: {
    type: "website",
    locale: "pl_PL",
    siteName: "PWiK Mapa – Przemyśl",
    title: "Mapa awarii i utrudnień – PWiK Przemyśl",
    description: "Sprawdź aktualne awarie, przerwy w dostawie wody i planowane prace w Przemyślu.",
  },
  twitter: { card: "summary" },
  alternates: { canonical: "/" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#12306b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pl" className={`${GeistSans.variable} h-full`}>
      <body className="min-h-full font-sans antialiased">
        <a
          href="#main"
          className="sr-only z-[2000] rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Przejdź do treści
        </a>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
