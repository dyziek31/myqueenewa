import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mapa awarii i utrudnień – PWiK Przemyśl",
    short_name: "PWiK Mapa",
    description: "Awarie, przerwy w dostawie wody i planowane prace PWiK w Przemyślu.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#12306b",
    lang: "pl",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
