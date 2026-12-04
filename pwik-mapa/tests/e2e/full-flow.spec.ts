import { expect, test, type Page } from "@playwright/test";

const EMAIL = process.env.E2E_EMAIL || "admin@pwik.test";
const PASSWORD = process.env.E2E_PASSWORD || "Test-haslo-123";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";

const BLANK_TILE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#f2efe9"/></svg>';

async function stubTiles(page: Page) {
  await page.route(/tile\.openstreetmap\.org/, (r) =>
    r.fulfill({ status: 200, contentType: "image/svg+xml", body: BLANK_TILE }),
  );
}

/** Klika w punkt leżący w danym ułamku długości ścieżki SVG Leafleta. */
async function clickAlongPath(page: Page, selector: string, index: number, fraction: number) {
  const pt = await page.locator(selector).nth(index).evaluate((el, f) => {
    const path = el as SVGPathElement;
    const p = path.getPointAtLength(path.getTotalLength() * f);
    const m = path.getScreenCTM()!;
    return { x: p.x * m.a + p.y * m.c + m.e, y: p.x * m.b + p.y * m.d + m.f };
  }, fraction);
  await page.mouse.click(pt.x, pt.y);
}

test("pełny scenariusz: publikacja odcinka ulicy i jego zakończenie", async ({ page, browser }) => {
  const title = `E2E awaria Mickiewicza ${Date.now()}`;
  await stubTiles(page);

  // 1. logowanie pracownika
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/logowanie/);
  await page.getByLabel("Login lub adres e-mail").fill(EMAIL);
  await page.getByLabel("Hasło").fill(PASSWORD);
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await expect(page.getByRole("tab", { name: /Nowe zdarzenie/ })).toBeVisible();

  // 2. rodzaj (domyślnie awaria) i tytuł
  await page.getByLabel("Tytuł").fill(title);

  // 3. tryb „Odcinek ulicy” + wyszukanie ulicy
  await page.getByRole("radio", { name: /Odcinek ulicy/ }).click();
  await page.getByRole("combobox", { name: "Wyszukaj ulicę do zaznaczenia" }).fill("mick");
  await page.getByRole("option", { name: "Adama Mickiewicza" }).click();
  await expect(page.getByText(/Kliknij na mapie POCZĄTEK odcinka/)).toBeVisible();
  await page.waitForTimeout(800); // animacja przybliżenia

  // 4. początek i koniec odcinka na zakrzywionej ulicy
  const guide = 'path[stroke="#12306b"]';
  await expect(page.locator(guide)).toHaveCount(3);
  await clickAlongPath(page, guide, 0, 0.3);
  await expect(page.getByText(/Kliknij KONIEC odcinka/)).toBeVisible();
  await clickAlongPath(page, guide, 2, 0.7);
  await expect(page.getByText(/Zaznaczono 1 linię/)).toBeVisible();
  await expect(page.getByText("Adama Mickiewicza", { exact: true }).first()).toBeVisible();

  // 5. termin i podgląd
  await page.getByLabel("Nieznany termin zakończenia").check();
  await page.getByRole("button", { name: "Podgląd na mapie" }).click();
  await expect(page.getByText("Podgląd – tak zdarzenie zobaczą mieszkańcy.")).toBeVisible();
  await page.getByRole("button", { name: "Zakończ podgląd" }).click();

  // 6. publikacja
  await page.getByRole("button", { name: "Opublikuj" }).click();
  await expect(page).toHaveURL(/\/admin\/zdarzenia\/[0-9a-f-]{36}/);
  const id = page.url().split("/").pop()!;
  await expect(page.getByText(/Opublikowano/).first()).toBeVisible();

  // geometria zapisana jako odcinek zgodny z łukiem ulicy (wiele punktów)
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/events?id=eq.${id}&select=geometry,geometry_mode,streets,status`,
    { headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` } },
  );
  const [row] = (await res.json()) as {
    geometry: { type: string; coordinates: number[][][] };
    geometry_mode: string;
    streets: string[];
    status: string;
  }[];
  expect(row.geometry_mode).toBe("segment");
  expect(row.status).toBe("active");
  expect(row.streets).toContain("Adama Mickiewicza");
  expect(row.geometry.type).toBe("MultiLineString");
  expect(row.geometry.coordinates[0].length).toBeGreaterThan(6);

  // 7. mieszkaniec widzi zdarzenie na mapie
  const resident = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await stubTiles(resident);
  await resident.goto("/");
  await resident.getByRole("button", { name: /Lista zdarzeń/ }).click();
  await resident.getByRole("button", { name: new RegExp(`^${title}`) }).click();
  await expect(resident.getByRole("heading", { name: title })).toBeVisible();
  await expect(resident.getByText("Termin nieznany")).toBeVisible();
  await expect(resident).toHaveURL(new RegExp(`zdarzenie=${id}`));
  await resident.screenshot({ path: "test-results/mieszkaniec-awaria.png" });

  // 8. pracownik kończy awarię
  await page.getByRole("button", { name: "Zakończ zdarzenie" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Zakończ zdarzenie" }).click();
  await expect(page.getByText(/zniknęło z mapy publicznej/)).toBeVisible();

  // 9. oznaczenie znika z mapy mieszkańca (Realtime – bez przeładowania)
  await expect(resident.getByRole("heading", { name: title })).toHaveCount(0, { timeout: 20_000 });
  await expect(resident.getByRole("button", { name: new RegExp(title) })).toHaveCount(0);

  // 10. zdarzenie pozostaje w historii panelu i w eksporcie CSV
  await page.goto(`/admin/historia?q=${encodeURIComponent("E2E awaria")}`);
  const row2 = page.getByRole("row", { name: new RegExp(title) });
  await expect(row2).toBeVisible();
  await expect(row2.getByText("Zakończone")).toBeVisible();
  const csv = await page.request.get(`/admin/historia/eksport?q=${encodeURIComponent(title)}`);
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain(title);

  await resident.close();
});

test("niezalogowany użytkownik nie ma dostępu do panelu ani eksportu", async ({ request }) => {
  const r = await request.get("/admin/historia/eksport", { maxRedirects: 0 });
  expect([302, 303, 307, 401]).toContain(r.status());
});

test("mapa publiczna – podstawowe elementy", async ({ page }) => {
  await stubTiles(page);
  await page.goto("/");
  await expect(page.getByText("Mapa awarii i utrudnień", { exact: true })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Wyszukaj ulicę" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pokaż moją lokalizację" })).toBeVisible();
  await expect(page.getByText(/Ostatnia aktualizacja/)).toBeVisible();
  await expect(page.getByText("Współtwórcy OpenStreetMap")).toBeVisible();
  // wyszukiwanie ulicy przybliża mapę
  await page.getByRole("combobox", { name: "Wyszukaj ulicę" }).fill("lwow");
  await page.getByRole("option", { name: "Lwowska" }).click();
  await expect(page.getByText("Wyszukano:")).toBeVisible();
});
