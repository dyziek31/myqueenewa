-- =============================================================================
-- DANE DEMONSTRACYJNE (TESTOWE) – PWiK Mapa
--
-- Wszystkie rekordy mają is_demo = true oraz tytuł z prefiksem „[TEST]”.
-- Mapa publiczna NIE pokazuje ich, dopóki nie ustawisz zmiennej
-- NEXT_PUBLIC_SHOW_DEMO_EVENTS=true (tylko środowiska testowe!).
-- Plik nie jest wczytywany automatycznie (seed wyłączony w config.jsonc).
-- Geometrie są przybliżone i służą wyłącznie do prezentacji.
--
-- Wczytanie:  npm run seed:demo   (lub wklej w SQL Editor w Supabase)
-- Usunięcie:  delete from public.events where is_demo;
-- =============================================================================

delete from public.events where is_demo;

insert into public.events
  (title, type, description, streets, address_range, geometry, geometry_mode, status,
   starts_at, estimated_ends_at, end_unknown, public_message, is_demo, published_at)
values
(
  '[TEST] Awaria sieci wodociągowej',
  'failure',
  'DANE TESTOWE. Pęknięcie przewodu wodociągowego. Ekipa PWiK pracuje na miejscu.',
  array['Rynek'],
  '1–10',
  '{"type":"Point","coordinates":[22.7676,49.7839]}',
  'point',
  'in_progress',
  now() - interval '2 hours',
  now() + interval '4 hours',
  false,
  'DANE TESTOWE. Prosimy o korzystanie z beczkowozu ustawionego przy Rynku.',
  true,
  now() - interval '2 hours'
),
(
  '[TEST] Przerwa w dostawie wody',
  'water_outage',
  'DANE TESTOWE. Wyłączenie dopływu wody w związku z wymianą zasuwy.',
  array['Słowackiego', 'Mickiewicza'],
  'Słowackiego 1–40, Mickiewicza 2–18',
  '{"type":"Polygon","coordinates":[[[22.7585,49.7805],[22.7650,49.7812],[22.7668,49.7783],[22.7604,49.7770],[22.7585,49.7805]]]}',
  'area',
  'active',
  now() - interval '30 minutes',
  null,
  true,
  null,
  true,
  now() - interval '30 minutes'
),
(
  '[TEST] Planowana wymiana przyłącza',
  'planned_works',
  'DANE TESTOWE. Planowana wymiana odcinka sieci wodociągowej.',
  array['Grunwaldzka'],
  null,
  '{"type":"LineString","coordinates":[[22.7720,49.7848],[22.7745,49.7853],[22.7771,49.7861],[22.7796,49.7867]]}',
  'segment',
  'planned',
  now() + interval '2 days',
  now() + interval '3 days',
  false,
  null,
  true,
  now()
),
(
  '[TEST] Obniżone ciśnienie wody',
  'low_pressure',
  'DANE TESTOWE. Możliwe obniżone ciśnienie wody na wyższych kondygnacjach.',
  array['Lwowska'],
  null,
  '{"type":"MultiLineString","coordinates":[[[22.7850,49.7790],[22.7905,49.7772],[22.7962,49.7751]]]}',
  'street',
  'active',
  now() - interval '1 day',
  now() + interval '1 day',
  false,
  null,
  true,
  now() - interval '1 day'
),
(
  '[TEST] Utrudnienia w ruchu – zajęty pas jezdni',
  'traffic',
  'DANE TESTOWE. Zajęty prawy pas jezdni w związku z pracami PWiK.',
  array['Jagiellońska'],
  null,
  '{"type":"LineString","coordinates":[[22.7693,49.7826],[22.7712,49.7817],[22.7734,49.7808]]}',
  'segment',
  'active',
  now() - interval '3 hours',
  now() + interval '5 hours',
  false,
  null,
  true,
  now() - interval '3 hours'
),
(
  '[TEST] Szkic komunikatu',
  'other',
  'DANE TESTOWE. Szkic – nie jest widoczny publicznie.',
  array[]::text[],
  null,
  null,
  null,
  'draft',
  now(),
  null,
  false,
  null,
  true,
  null
);
