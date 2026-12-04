// Atrapa Overpass API / Nominatim do testów E2E (bez dostępu do internetu).
// Geometrie są FIKCYJNE – służą wyłącznie do testowania dopasowania odcinków.
import http from "node:http";

const PORT = Number(process.env.MOCK_OSM_PORT || 4010);

// zakrzywiona ulica złożona z 3 dróg (kształt łuku)
const arc = (cx, cy, r, a0, a1, n) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return { lon: +(cx + r * Math.cos(a) * 1.5).toFixed(7), lat: +(cy + r * Math.sin(a)).toFixed(7) };
  });
const mick = arc(22.767, 49.779, 0.004, Math.PI, Math.PI * 2, 24);
const STREETS = {
  "Adama Mickiewicza": [mick.slice(0, 9), mick.slice(8, 17), mick.slice(16)],
  "Juliusza Słowackiego": [
    [
      { lat: 49.7835, lon: 22.755 },
      { lat: 49.784, lon: 22.758 },
      { lat: 49.7838, lon: 22.7615 },
      { lat: 49.7842, lon: 22.765 },
    ],
  ],
  Lwowska: [
    [
      { lat: 49.779, lon: 22.785 },
      { lat: 49.7772, lon: 22.7905 },
      { lat: 49.7751, lon: 22.7962 },
    ],
  ],
};

const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const url = new URL(req.url, "http://x");
    if (url.pathname.startsWith("/search")) {
      res.writeHead(200, { "content-type": "application/json" });
      return res.end("[]");
    }
    const data = new URLSearchParams(body).get("data") || url.searchParams.get("data") || "";
    if (data.includes("out:csv")) {
      res.writeHead(200, { "content-type": "text/csv" });
      return res.end(Object.keys(STREETS).join("\n") + "\n");
    }
    const m = /"name"="((?:[^"\\]|\\.)*)"/.exec(data);
    const name = m ? m[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\") : "";
    const ways = STREETS[name] || [];
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ elements: ways.map((g, i) => ({ type: "way", id: i + 1, geometry: g })) }));
  });
});
server.listen(PORT, "127.0.0.1", () => console.log(`mock OSM na http://127.0.0.1:${PORT}`));
