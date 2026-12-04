# PWiK Mapa – mapa awarii i utrudnień

Aplikacja dla **Przedsiębiorstwa Wodociągów i Kanalizacji w Przemyślu**:

- **mapa publiczna** (`/`) – mieszkańcy widzą aktualne awarie, przerwy w dostawie wody, planowane prace i utrudnienia,
- **panel pracownika** (`/admin`) – pracownicy dodają, publikują, edytują i kończą zdarzenia, zaznaczając je na mapie.

Technologie: Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · shadcn/ui (Radix) · Leaflet + React Leaflet + Leaflet-Geoman · OpenStreetMap (Overpass, Nominatim) · Supabase (Postgres, Auth, Realtime, RLS) · Lucide · Vercel.

---

## Spis treści

1. [Funkcje](#funkcje)
2. [Szybki start lokalnie](#szybki-start-lokalnie)
3. [Konfiguracja Supabase (produkcja)](#konfiguracja-supabase-produkcja)
4. [Pierwsze konto administratora](#pierwsze-konto-administratora)
5. [Wdrożenie na Vercel](#wdrożenie-na-vercel)
6. [Zmienne środowiskowe](#zmienne-środowiskowe)
7. [Dane demonstracyjne](#dane-demonstracyjne)
8. [Testy](#testy)
9. [Architektura i bezpieczeństwo](#architektura-i-bezpieczeństwo)
10. [Logo, podkład mapowy, limity usług OSM](#logo-podkład-mapowy-limity-usług-osm)

---

## Funkcje

### Mapa publiczna

- pełnoekranowa mapa Przemyśla (środek 49.783, 22.767), jasny, stonowany podkład OSM,
- 6 rodzajów zdarzeń: każdy ma **kolor i ikonę** (czytelne także dla osób z zaburzeniami rozpoznawania barw):

  | Kolor | Rodzaj | Ikona |
  |---|---|---|
  | czerwony | awaria wodociągowa | syrena |
  | pomarańczowy | planowane prace | kask |
  | niebieski | przerwa w dostawie wody | przekreślona kropla |
  | fioletowy | obniżone ciśnienie wody | manometr |
  | żółty | utrudnienia drogowe (prace PWiK) | pachołek |
  | szary | inne ostrzeżenia | trójkąt ostrzegawczy |

- zdarzenia jako punkt, odcinek ulicy, cała ulica lub obszar; odcinki to grube, półprzezroczyste linie dopasowane do przebiegu drogi; zdarzenia **zaplanowane** mają linię kropkowaną,
- aktywne awarie subtelnie pulsują (wyłączone przy `prefers-reduced-motion`),
- okno szczegółów (na telefonie – panel wysuwany od dołu): rodzaj, ulice, numery budynków, opis, początek, przewidywany koniec, status, ostatnia aktualizacja, komunikat dla mieszkańców,
- legenda z **licznikami** aktywnych awarii i planowanych prac, **filtrowanie** po rodzaju, lista zdarzeń (alternatywa tekstowa dla mapy),
- wyszukiwarka ulic z automatycznym przybliżeniem, przycisk lokalizacji, informacja o ostatniej aktualizacji,
- **link do zdarzenia** (`/?zdarzenie=<id>`) – przycisk „Udostępnij”,
- komunikat „Brak aktualnych awarii i utrudnień”, gdy nic się nie dzieje,
- dane odświeżane na żywo (Supabase Realtime) + automatycznie co 60 s i po powrocie do karty.

### Panel pracownika

- logowanie e-mail + hasło, **bez publicznej rejestracji**,
- mapa z bocznym formularzem; zakładka „Bieżące” z szybką zmianą statusu i zakończeniem,
- **4 tryby zaznaczania**:
  - **A – Punkt**: kliknięcie mapy (znacznik można przeciągnąć),
  - **B – Odcinek ulicy**: wyszukanie ulicy → kliknięcie początku i końca → odcinek **dopasowany do rzeczywistego przebiegu ulicy** z OSM (graf dróg + algorytm Dijkstry; nigdy prosta linia na zakręcie). Można dodać kilka odcinków, poprawić przebieg (przeciąganie wierzchołków) lub narysować odcinek ręcznie (z przyciąganiem do ulicy),
  - **C – Cała ulica**: wybór ulicy z podpowiedzi → podświetlenie całego przebiegu (można dodać kilka ulic),
  - **D – Obszar**: rysowanie wielokąta (Leaflet-Geoman), z możliwością korekty,
- gdy usługi OSM są niedostępne – czytelny komunikat i rysowanie ręczne,
- formularz: rodzaj, tytuł, ulice, zakres numerów, opis, początek, przewidywany koniec / „Nieznany termin zakończenia”, status, geometria, komunikat,
- przyciski: **Zapisz jako szkic**, **Podgląd na mapie**, **Opublikuj**, **Zapisz zmiany**, **Zakończ zdarzenie** (z potwierdzeniem), Przywróć, Archiwizuj, Usuń szkic,
- **historia** z wyszukiwaniem i filtrami (rodzaj, status, zakres dat), **eksport CSV** (Excel, separator `;`), dziennik zmian każdego zdarzenia.

### Statusy

`Szkic` → `Zaplanowane` / `Aktywne` / `W trakcie usuwania awarii` → `Zakończone` → `Zarchiwizowane`.

Mapa publiczna pokazuje wyłącznie **opublikowane** zdarzenia o statusach *Zaplanowane*, *Aktywne*, *W trakcie usuwania awarii*. Po zakończeniu oznaczenie znika z mapy (bez ponownego wdrażania), ale zostaje w historii. Przekroczenie przewidywanego terminu **nie** kończy zdarzenia automatycznie. Wszystkie daty są prezentowane i wprowadzane w strefie **Europe/Warsaw**.

---

## Szybki start lokalnie

Wymagania: Node.js ≥ 20.9, Docker (dla lokalnego Supabase).

```bash
cd pwik-mapa
npm install
npx supabase start            # lokalny Supabase (Postgres, Auth, Realtime)
npx supabase migration up     # schemat bazy, RLS, Realtime
cp .env.example .env.local    # uzupełnij wartości z `npx supabase status`
npm run create-user -- --email admin@pwik.local --name "Administrator" --role admin
npm run dev
```

- mapa: http://localhost:3000
- panel: http://localhost:3000/admin

`npx supabase status` pokazuje `API_URL` (→ `NEXT_PUBLIC_SUPABASE_URL`), `PUBLISHABLE_KEY` i `SECRET_KEY` (→ `SUPABASE_SERVICE_ROLE_KEY`, tylko do skryptu).

---

## Konfiguracja Supabase (produkcja)

1. Utwórz projekt na https://supabase.com (region np. *Central EU (Frankfurt)*).
2. **Schemat bazy** – jedna z dwóch metod:
   - *CLI*: `npx supabase login` → `npx supabase link --project-ref <ref>` → `npx supabase db push`,
   - *ręcznie*: Supabase → **SQL Editor** → wklej i uruchom zawartość `supabase/migrations/20261204000000_init.sql`.
3. **Wyłącz publiczną rejestrację**: *Authentication → Sign In / Providers → „Allow new users to sign up”* = **wyłączone**.
   (Nawet gdyby ktoś założył konto, bez profilu pracownika nie ma żadnych uprawnień – pilnują tego polityki RLS.)
4. *Authentication → URL Configuration*: **Site URL** = `https://pwik-mapa.vercel.app` (lub Twój adres).
5. **Realtime**: migracja dodaje tabelę `map_state` do publikacji `supabase_realtime`. Sprawdź w *Database → Publications*, że jest zaznaczona.
6. Skopiuj z *Project Settings → API Keys*: adres projektu, klucz **publishable** (do Vercel) oraz **secret** (tylko lokalnie, do utworzenia konta).

---

## Pierwsze konto administratora

**Metoda 1 – skrypt (zalecana)**, uruchamiana lokalnie z kluczem *secret*:

```bash
# .env.local: NEXT_PUBLIC_SUPABASE_URL i SUPABASE_SERVICE_ROLE_KEY projektu produkcyjnego
PWIK_USER_PASSWORD='MocneHaslo-2026!' npm run create-user -- \
  --email jan.kowalski@pwik.przemysl.pl --name "Jan Kowalski" --role admin
```

Bez `PWIK_USER_PASSWORD` hasło zostanie wygenerowane i wyświetlone jednorazowo. Tak samo dodaje się kolejnych pracowników (`--role editor`).

**Metoda 2 – panel Supabase:**

1. *Authentication → Users → Add user → Create new user* (e-mail, hasło, zaznacz „Auto Confirm User”).
2. *SQL Editor*:

   ```sql
   insert into public.profiles (id, email, full_name, role)
   select id, email, 'Jan Kowalski', 'admin' from auth.users
   where email = 'jan.kowalski@pwik.przemysl.pl';
   ```

**Role:** `admin` – pełne uprawnienia (także usuwanie opublikowanych zdarzeń i zarządzanie profilami); `editor` – dodawanie, edycja, publikacja, kończenie i archiwizacja (może usuwać tylko szkice).
**Odebranie dostępu:** `update public.profiles set is_active = false where email = '…';`

---

## Wdrożenie na Vercel

Projekt znajduje się w podkatalogu **`pwik-mapa/`** repozytorium.

1. Vercel → **Add New… → Project** → importuj repozytorium z GitHuba.
2. **Project Name:** `pwik-mapa` (adres `pwik-mapa.vercel.app`, jeśli wolny).
3. **Root Directory:** `pwik-mapa` · Framework: Next.js (wykrywany automatycznie).
4. **Environment Variables** (Production + Preview):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `NEXT_PUBLIC_SITE_URL` = `https://pwik-mapa.vercel.app`
   - opcjonalnie: `NEXT_PUBLIC_BRAND_LOGO`, `NOMINATIM_EMAIL`, `NEXT_PUBLIC_MAP_TILE_URL`
   - **nie** ustawiaj `SUPABASE_SERVICE_ROLE_KEY` ani `NEXT_PUBLIC_SHOW_DEMO_EVENTS=true`.
5. **Deploy.** Wdrożenie produkcyjne powstaje z gałęzi produkcyjnej (domyślnie `main`).

Alternatywnie Vercel CLI (z katalogu `pwik-mapa/`):

```bash
npx vercel link --project pwik-mapa      # nie nadpisuj istniejącego projektu bez sprawdzenia!
npx vercel env add NEXT_PUBLIC_SUPABASE_URL production
npx vercel env add NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY production
npx vercel env add NEXT_PUBLIC_SITE_URL production
npx vercel --prod
```

Publikowanie zdarzeń **nie wymaga** ponownego wdrożenia – dane są pobierane na żywo z Supabase.

---

## Zmienne środowiskowe

| Zmienna | Wymagana | Gdzie | Opis |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | tak | Vercel, lokalnie | adres projektu Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | tak | Vercel, lokalnie | klucz publiczny (lub `NEXT_PUBLIC_SUPABASE_ANON_KEY`) |
| `NEXT_PUBLIC_SITE_URL` | zalecana | Vercel | adres serwisu (SEO, User-Agent dla OSM) |
| `SUPABASE_SERVICE_ROLE_KEY` | tylko skrypt | **tylko lokalnie** | do `npm run create-user` |
| `NEXT_PUBLIC_BRAND_LOGO` | nie | Vercel | inne logo niż domyślne `/logo/pwik.png` (`none` = znacznik tekstowy) |
| `NEXT_PUBLIC_MAP_TILE_URL`, `NEXT_PUBLIC_MAP_ATTRIBUTION` | nie | Vercel | własny serwer kafelków |
| `OVERPASS_API_URL` | nie | Vercel | serwery Overpass (po przecinku) |
| `NOMINATIM_API_URL`, `NOMINATIM_EMAIL` | nie | Vercel | serwer i kontakt dla Nominatim |
| `NEXT_PUBLIC_SHOW_DEMO_EVENTS` | nie | tylko testy | `true` pokazuje dane demonstracyjne |

---

## Dane demonstracyjne

Plik `supabase/seed-demo.sql` zawiera kilka przykładowych zdarzeń z prefiksem **„[TEST]”**, flagą `is_demo = true` i oznaczeniem „Dane testowe”. **Nie** są wczytywane automatycznie, a mapa publiczna je ukrywa, dopóki nie ustawisz `NEXT_PUBLIC_SHOW_DEMO_EVENTS=true`.

```bash
npm run seed:demo                                   # lokalnie
# usunięcie: delete from public.events where is_demo;
```

---

## Testy

```bash
npm run lint         # ESLint
npm run typecheck    # TypeScript
npm test             # testy jednostkowe (Vitest): geometria, strefa czasowa, walidacja, CSV, OSM
npm run test:db      # testy polityk RLS na lokalnej bazie
npm run build
npm run test:e2e     # testy E2E (Playwright) – wymagają lokalnego Supabase i konta testowego:
                     # PWIK_USER_PASSWORD='Test-haslo-123' npm run create-user -- --email admin@pwik.test --role admin
```

Testy E2E przechodzą scenariusz: pracownik loguje się → wyszukuje ulicę → zaznacza odcinek na zakrzywionej ulicy → publikuje awarię → mieszkaniec widzi ją na mapie → pracownik kończy awarię → oznaczenie znika z mapy mieszkańca (Realtime, bez przeładowania) → zdarzenie jest w historii i w CSV. Testowane są też tryby Punkt, Cała ulica i Obszar (rysowanie i korekta wierzchołków), szkice i archiwizacja. Usługi OSM zastępuje lokalna atrapa (`tests/mock-osm`).

---

## Architektura i bezpieczeństwo

```
src/
  app/
    page.tsx                    mapa publiczna (statyczna powłoka, dane z Supabase w przeglądarce)
    api/geo/streets, street     wyszukiwanie ulic i geometria z OSM (cache, limity, rezerwa)
    admin/logowanie             logowanie
    admin/(panel)/…             panel: zdarzenia, edycja, historia, eksport CSV
    admin/actions.ts            akcje serwera (autoryzacja + walidacja zod)
  components/                   mapa, legenda, szczegóły, edytor, UI (shadcn/ui)
  lib/
    events/                     typy, słowniki, walidacja, DAL, CSV
    geo/                        dopasowanie odcinków (street-graph), GeoJSON, OSM
    supabase/                   klienci Supabase
  proxy.ts                      odświeżanie sesji i ochrona /admin
supabase/
  migrations/                   schemat, RLS, triggery historii, Realtime
  tests/rls_test.sql            testy uprawnień
```

- **RLS** na wszystkich tabelach. Anonim czyta tylko opublikowane zdarzenia aktywne/zaplanowane i tylko kolumny publiczne (GRANT na kolumny – bez `created_by` itp.). Zapis wyłącznie dla aktywnych profili pracowników.
- **Autoryzacja na serwerze**: każda akcja serwera i eksport CSV sprawdza sesję (`getUser()`) i profil; baza niezależnie weryfikuje uprawnienia.
- **Walidacja** danych (zod) po stronie serwera, w tym geometrii GeoJSON (obszar działania, zamknięte wielokąty, limit rozmiaru) oraz ograniczenia `CHECK` w bazie.
- **Historia zmian** zapisywana przez trigger (`event_history`) – także po usunięciu zdarzenia.
- Klucz administracyjny Supabase **nie** jest używany przez aplikację webową.
- Nagłówki bezpieczeństwa (HSTS, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`), ochrona eksportu CSV przed wstrzyknięciem formuł, brak open-redirect po logowaniu.
- Dostępność (WCAG 2.2 AA): kontrast, obsługa klawiatury (znaczniki na mapie, combobox ARIA, focus), etykiety, `aria-live`, ikony obok kolorów, alternatywna lista zdarzeń, `prefers-reduced-motion`.

---

## Logo, podkład mapowy, limity usług OSM

- **Logo**: logo PWiK jest w `public/logo/pwik.png` (dostarczone przez zamawiającego). Aby je podmienić, zastąp plik albo ustaw `NEXT_PUBLIC_BRAND_LOGO`.
- **Podkład**: domyślnie kafelki `tile.openstreetmap.org` (z atrybucją „© Współtwórcy OpenStreetMap”), wizualnie wyciszone stylami CSS. [Zasady OSM](https://operations.osmfoundation.org/policies/tiles/) dopuszczają umiarkowany ruch; przy dużym ruchu ustaw własny lub komercyjny serwer kafelków (`NEXT_PUBLIC_MAP_TILE_URL`).
- **Overpass / Nominatim**: zapytania idą przez serwer aplikacji (identyfikujący User-Agent), są buforowane (pamięć instancji 24 h + CDN Vercel), limitowane per IP, Nominatim max 1 zapytanie/s. Wyszukiwanie ograniczone do Przemyśla i okolic. Przy awarii serwera Overpass używany jest zapasowy, potem Nominatim, a w ostateczności panel pozwala narysować geometrię ręcznie.
