import { expect, test, type Page } from "@playwright/test";

const EMAIL = process.env.E2E_EMAIL || "admin@pwik.test";
const PASSWORD = process.env.E2E_PASSWORD || "Test-haslo-123";

async function login(page: Page) {
  await page.route(/tile\.openstreetmap\.org/, (r) =>
    r.fulfill({ status: 200, contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' }),
  );
  await page.goto("/admin/logowanie");
  await page.getByLabel("Login lub adres e-mail").fill(EMAIL);
  await page.getByLabel("Hasło").fill(PASSWORD);
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await expect(page.getByRole("tab", { name: /Nowe zdarzenie/ })).toBeVisible();
}

async function mapBox(page: Page) {
  const box = await page.getByRole("region", { name: "Mapa" }).boundingBox();
  if (!box) throw new Error("brak mapy");
  return box;
}

test("tryb Punkt: szkic bez publikacji nie trafia na mapę publiczną", async ({ page }) => {
  const title = `E2E szkic punkt ${Date.now()}`;
  await login(page);
  await page.getByLabel("Tytuł").fill(title);
  const box = await mapBox(page);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByText("Zaznaczono punkt")).toBeVisible();
  await page.getByRole("button", { name: "Zapisz jako szkic" }).click();
  await expect(page).toHaveURL(/\/admin\/zdarzenia\//);
  await expect(page.getByText("Szkic – niewidoczny dla mieszkańców").first()).toBeVisible();

  await page.goto("/");
  await expect(page.getByText(/Ostatnia aktualizacja/)).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);

  // usunięcie szkicu z potwierdzeniem
  await page.goBack();
  await page.getByRole("button", { name: "Usuń szkic" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Usuń szkic" }).click();
  await expect(page).toHaveURL(/\/admin$/);
});

test("tryb Cała ulica i Obszar rysowany ręcznie", async ({ page }) => {
  await login(page);
  await page.getByLabel("Tytuł").fill(`E2E cała ulica ${Date.now()}`);
  await page.getByRole("radio", { name: /Cała ulica/ }).click();
  const search = page.getByRole("combobox", { name: "Wyszukaj ulicę do zaznaczenia" });
  await search.fill("lwow");
  await page.getByRole("option", { name: "Lwowska" }).click();
  await expect(page.getByText(/Zaznaczono 1 linię/)).toBeVisible();
  await search.fill("slow");
  await page.getByRole("option", { name: "Juliusza Słowackiego" }).click();
  await expect(page.getByText(/Zaznaczono 2 linie/)).toBeVisible();
  await expect(page.getByRole("list", { name: "Wybrane ulice" })).toContainText("Lwowska");

  // walidacja: brak terminu zakończenia
  await page.getByRole("button", { name: "Opublikuj" }).click();
  await expect(page.getByText(/Podaj przewidywany termin zakończenia/)).toBeVisible();

  // zmiana trybu wymaga potwierdzenia
  await page.getByRole("radio", { name: /Obszar/ }).click();
  await page.getByRole("button", { name: "Tak, zmień tryb" }).click();
  await expect(page.getByText("Nie zaznaczono")).toBeVisible();

  // rysowanie wielokąta (Leaflet-Geoman)
  await page.getByRole("button", { name: "Rysuj obszar" }).click();
  const box = await mapBox(page);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  for (const [dx, dy] of [
    [-80, -60],
    [80, -60],
    [90, 60],
    [-70, 70],
  ]) {
    await page.mouse.click(cx + dx, cy + dy);
    await page.waitForTimeout(150);
  }
  await page.mouse.click(cx - 80, cy - 60); // zamknięcie wielokąta
  await expect(page.getByText("Zaznaczono obszar")).toBeVisible();

  // ręczna korekta wierzchołka
  await page.getByRole("button", { name: "Popraw przebieg" }).click();
  const vertex = page.locator(".marker-icon").first();
  await expect(vertex).toBeVisible();
  const vb = (await vertex.boundingBox())!;
  await page.mouse.move(vb.x + vb.width / 2, vb.y + vb.height / 2);
  await page.mouse.down();
  await page.mouse.move(vb.x - 30, vb.y - 30, { steps: 5 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Zakończ poprawianie" }).click();
  await expect(page.getByText("Zaznaczono obszar")).toBeVisible();

  await page.getByLabel("Przewidywane zakończenie").fill("2030-01-01T12:00");
  await page.getByRole("button", { name: "Opublikuj" }).click();
  await expect(page).toHaveURL(/\/admin\/zdarzenia\//);
  await expect(page.getByText("Historia zmian")).toBeVisible();
  await expect(page.getByText("Opublikowano").first()).toBeVisible();

  // archiwizacja po zakończeniu
  await page.getByRole("button", { name: "Zakończ zdarzenie" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Zakończ zdarzenie" }).click();
  await expect(page.getByRole("button", { name: "Archiwizuj" })).toBeVisible();
  await page.getByRole("button", { name: "Archiwizuj" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Archiwizuj" }).click();
  await expect(page.getByText("Zarchiwizowane").first()).toBeVisible();
});
