-- =============================================================================
-- PWiK Mapa – schemat bazy danych
-- Mapa awarii i utrudnień Przedsiębiorstwa Wodociągów i Kanalizacji w Przemyślu
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Typy wyliczeniowe
-- -----------------------------------------------------------------------------
create type public.event_type as enum (
  'failure',        -- awaria wodociągowa (czerwony)
  'planned_works',  -- planowane prace (pomarańczowy)
  'water_outage',   -- przerwa w dostawie wody (niebieski)
  'low_pressure',   -- obniżone ciśnienie wody (fioletowy)
  'traffic',        -- utrudnienia drogowe związane z pracami PWiK (żółty)
  'other'           -- inne ostrzeżenia (szary)
);

create type public.event_status as enum (
  'draft',        -- szkic
  'planned',      -- zaplanowane
  'active',       -- aktywne
  'in_progress',  -- w trakcie usuwania awarii
  'resolved',     -- zakończone
  'archived'      -- zarchiwizowane
);

create type public.geometry_mode as enum ('point', 'segment', 'street', 'area');

create type public.staff_role as enum ('admin', 'editor');

-- -----------------------------------------------------------------------------
-- Profile pracowników
-- Konto w auth.users nie daje żadnych uprawnień – dopiero aktywny profil.
-- Profili nie tworzy żaden trigger: dodaje je administrator (patrz README).
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '' check (char_length(full_name) <= 120),
  email       text,
  role        public.staff_role not null default 'editor',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.profiles is 'Pracownicy PWiK uprawnieni do panelu administracyjnego.';

-- -----------------------------------------------------------------------------
-- Funkcje pomocnicze autoryzacji
-- -----------------------------------------------------------------------------
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active and p.role = 'admin'
  );
$$;

revoke all on function public.is_staff() from public;
revoke all on function public.is_admin() from public;
grant execute on function public.is_staff() to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Walidacja geometrii GeoJSON (podstawowa – szczegółowa walidacja w aplikacji)
-- -----------------------------------------------------------------------------
create or replace function public.is_valid_event_geometry(g jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  if g is null then
    return true;
  end if;
  if jsonb_typeof(g) <> 'object' then
    return false;
  end if;
  if not (g ->> 'type' = any (array['Point','MultiPoint','LineString','MultiLineString','Polygon','MultiPolygon'])) then
    return false;
  end if;
  if jsonb_typeof(g -> 'coordinates') <> 'array' or jsonb_array_length(g -> 'coordinates') = 0 then
    return false;
  end if;
  -- limit rozmiaru (~1 MB) chroni bazę przed nadmiernie dużymi geometriami
  if pg_column_size(g) > 1000000 then
    return false;
  end if;
  return true;
end;
$$;

create or replace function public.streets_to_text(streets text[])
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_to_string(streets, ', '), '');
$$;

-- -----------------------------------------------------------------------------
-- Zdarzenia
-- -----------------------------------------------------------------------------
create table public.events (
  id                 uuid primary key default gen_random_uuid(),
  title              text not null check (char_length(btrim(title)) between 3 and 160),
  type               public.event_type not null,
  description        text not null default '' check (char_length(description) <= 4000),
  streets            text[] not null default '{}' check (cardinality(streets) <= 50),
  streets_text       text generated always as (public.streets_to_text(streets)) stored,
  address_range      text check (char_length(address_range) <= 500),
  geometry           jsonb check (public.is_valid_event_geometry(geometry)),
  geometry_mode      public.geometry_mode,
  status             public.event_status not null default 'draft',
  starts_at          timestamptz not null default now(),
  estimated_ends_at  timestamptz,
  end_unknown        boolean not null default false,
  public_message     text check (char_length(public_message) <= 1000),
  is_demo            boolean not null default false,
  published_at       timestamptz,
  resolved_at        timestamptz,
  archived_at        timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  created_by         uuid references auth.users (id) on delete set null,
  updated_by         uuid references auth.users (id) on delete set null,

  constraint events_end_after_start
    check (estimated_ends_at is null or estimated_ends_at >= starts_at),
  constraint events_end_unknown_consistent
    check (not (end_unknown and estimated_ends_at is not null)),
  -- tylko szkic może nie mieć geometrii
  constraint events_geometry_required
    check (status = 'draft' or (geometry is not null and geometry_mode is not null)),
  -- szkic nigdy nie jest opublikowany
  constraint events_draft_not_published
    check (status <> 'draft' or published_at is null)
);

comment on table public.events is 'Awarie, planowane prace i utrudnienia publikowane na mapie.';
comment on column public.events.geometry is 'Geometria GeoJSON (WGS84, [lng, lat]).';
comment on column public.events.is_demo is 'Dane testowe – nie są pokazywane na produkcyjnej mapie.';

create index events_public_idx on public.events (status, published_at) where published_at is not null;
create index events_updated_idx on public.events (updated_at desc);
create index events_type_idx on public.events (type);

-- -----------------------------------------------------------------------------
-- Historia zmian zdarzeń (zapisywana wyłącznie przez trigger)
-- -----------------------------------------------------------------------------
create table public.event_history (
  id              bigint generated always as identity primary key,
  event_id        uuid not null,  -- celowo bez FK: historia przetrwa usunięcie zdarzenia
  action          text not null check (action in ('created','updated','status_changed','published','unpublished','deleted')),
  old_status      public.event_status,
  new_status      public.event_status,
  changed_fields  text[] not null default '{}',
  snapshot        jsonb not null,
  changed_by      uuid references auth.users (id) on delete set null,
  changed_at      timestamptz not null default now()
);

create index event_history_event_idx on public.event_history (event_id, changed_at desc);

-- -----------------------------------------------------------------------------
-- Stan mapy publicznej – jeden wiersz, którego zmiana (przez Realtime)
-- informuje przeglądarki mieszkańców, że należy pobrać dane ponownie.
-- -----------------------------------------------------------------------------
create table public.map_state (
  id          smallint primary key default 1 check (id = 1),
  updated_at  timestamptz not null default now()
);
insert into public.map_state (id) values (1);

-- -----------------------------------------------------------------------------
-- Triggery
-- -----------------------------------------------------------------------------
create or replace function public.events_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := coalesce((select auth.uid()), new.created_by);
  else
    -- pól audytowych nie można nadpisać
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;

  new.updated_at := now();
  new.updated_by := coalesce((select auth.uid()), new.updated_by);
  new.title := btrim(new.title);

  if new.end_unknown then
    new.estimated_ends_at := null;
  end if;

  -- znaczniki czasu wynikające ze statusu
  if new.status = 'resolved' then
    new.resolved_at := coalesce(new.resolved_at, now());
  elsif new.status in ('planned','active','in_progress','draft') then
    new.resolved_at := null;
  end if;

  if new.status = 'archived' then
    new.archived_at := coalesce(new.archived_at, now());
  else
    new.archived_at := null;
  end if;

  if new.status = 'draft' then
    new.published_at := null;
  end if;

  return new;
end;
$$;

create trigger events_before_write
  before insert or update on public.events
  for each row execute function public.events_before_write();

create or replace function public.event_is_public(e public.events)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select e.published_at is not null and e.status in ('planned','active','in_progress');
$$;

create or replace function public.events_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action  text;
  v_fields  text[] := '{}';
  v_old     jsonb;
  v_new     jsonb;
  v_public_change boolean := false;
begin
  if tg_op = 'INSERT' then
    v_action := 'created';
    v_new := to_jsonb(new);
    v_public_change := public.event_is_public(new);
  elsif tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    select coalesce(array_agg(k order by k), '{}') into v_fields
    from jsonb_object_keys(v_new) as k
    where k not in ('updated_at','updated_by','streets_text')
      and (v_new -> k) is distinct from (v_old -> k);

    if array_length(v_fields, 1) is null then
      return null; -- brak rzeczywistych zmian
    end if;

    if old.published_at is null and new.published_at is not null then
      v_action := 'published';
    elsif old.published_at is not null and new.published_at is null then
      v_action := 'unpublished';
    elsif old.status is distinct from new.status then
      v_action := 'status_changed';
    else
      v_action := 'updated';
    end if;
    v_public_change := public.event_is_public(old) or public.event_is_public(new);
  else
    v_action := 'deleted';
    v_new := to_jsonb(old);
    v_public_change := public.event_is_public(old);
  end if;

  insert into public.event_history (event_id, action, old_status, new_status, changed_fields, snapshot, changed_by)
  values (
    coalesce(new.id, old.id),
    v_action,
    case when tg_op = 'INSERT' then null else old.status end,
    case when tg_op = 'DELETE' then null else new.status end,
    v_fields,
    v_new,
    (select auth.uid())
  );

  if v_public_change then
    update public.map_state set updated_at = now() where id = 1;
  end if;

  return null;
end;
$$;

create trigger events_after_write
  after insert or update or delete on public.events
  for each row execute function public.events_after_write();

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Uprawnienia (GRANT) – zasada najmniejszych uprawnień
-- -----------------------------------------------------------------------------
revoke all on public.events, public.event_history, public.profiles, public.map_state from anon, authenticated;

-- Mieszkańcy (anon) widzą wyłącznie publiczne kolumny zdarzeń.
grant select (
  id, title, type, description, streets, address_range, geometry, geometry_mode,
  status, starts_at, estimated_ends_at, end_unknown, public_message, is_demo,
  published_at, updated_at
) on public.events to anon;

grant select, insert, update, delete on public.events to authenticated;
grant select on public.event_history to authenticated;
grant select on public.profiles to authenticated;
grant insert, update, delete on public.profiles to authenticated;
grant select on public.map_state to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.events enable row level security;
alter table public.event_history enable row level security;
alter table public.profiles enable row level security;
alter table public.map_state enable row level security;

-- Zdarzenia: publiczny odczyt tylko opublikowanych, aktywnych i zaplanowanych
create policy "Publiczny odczyt opublikowanych zdarzeń"
  on public.events for select
  to anon, authenticated
  using (published_at is not null and status in ('planned','active','in_progress'));

create policy "Pracownicy widzą wszystkie zdarzenia"
  on public.events for select
  to authenticated
  using ((select public.is_staff()));

create policy "Pracownicy dodają zdarzenia"
  on public.events for insert
  to authenticated
  with check ((select public.is_staff()));

create policy "Pracownicy edytują zdarzenia"
  on public.events for update
  to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

create policy "Usuwanie: szkice przez pracowników, pozostałe przez administratora"
  on public.events for delete
  to authenticated
  using ((select public.is_admin()) or ((select public.is_staff()) and status = 'draft'));

-- Historia: tylko odczyt dla pracowników (zapis wyłącznie przez trigger)
create policy "Pracownicy czytają historię"
  on public.event_history for select
  to authenticated
  using ((select public.is_staff()));

-- Profile
create policy "Pracownicy widzą profile"
  on public.profiles for select
  to authenticated
  using ((select public.is_staff()) or id = (select auth.uid()));

create policy "Administrator dodaje profile"
  on public.profiles for insert
  to authenticated
  with check ((select public.is_admin()));

create policy "Administrator edytuje profile"
  on public.profiles for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Administrator usuwa profile"
  on public.profiles for delete
  to authenticated
  using ((select public.is_admin()) and id <> (select auth.uid()));

-- Stan mapy: odczyt publiczny
create policy "Publiczny odczyt stanu mapy"
  on public.map_state for select
  to anon, authenticated
  using (true);

-- -----------------------------------------------------------------------------
-- Realtime: mieszkańcy subskrybują zmiany tabeli map_state
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.map_state;
  end if;
end;
$$;
