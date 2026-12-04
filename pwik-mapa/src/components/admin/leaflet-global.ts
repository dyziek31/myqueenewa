// Leaflet-Geoman oczekuje globalnego obiektu `L` – ten moduł musi być
// zaimportowany przed "@geoman-io/leaflet-geoman-free".
import L from "leaflet";

if (typeof window !== "undefined") {
  (window as unknown as { L: typeof L }).L = L;
}
