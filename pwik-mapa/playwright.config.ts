import { defineConfig, devices } from "@playwright/test";

/**
 * Testy E2E wymagają lokalnego Supabase (`npx supabase start`) z migracjami
 * oraz konta testowego (patrz README → „Testy”). Usługi OSM są zastępowane
 * lokalną atrapą (tests/mock-osm), a kafelki mapy – pustym obrazem.
 */
const PORT = Number(process.env.E2E_PORT || 3100);

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "pl-PL",
    timezoneId: "Europe/Warsaw",
    trace: "off",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: [
    {
      command: "node tests/mock-osm/server.mjs",
      port: 4010,
      reuseExistingServer: true,
    },
    {
      command: `npx next start -p ${PORT}`,
      port: PORT,
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
