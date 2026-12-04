-- Test polityk RLS i uprawnień. Uruchom na LOKALNEJ bazie (nie produkcyjnej!):
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql
-- Wszystko dzieje się w transakcji wycofywanej na końcu.
begin;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e1', 'editor@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000f1', 'obcy@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, full_name, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'Admin', 'admin'),
  ('00000000-0000-0000-0000-0000000000e1', 'Redaktor', 'editor');

-- jako redaktor
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}', true);

insert into public.events (id, title, type, status, geometry, geometry_mode, published_at, end_unknown)
values
  ('10000000-0000-0000-0000-000000000001', 'Awaria publiczna', 'failure', 'active',
   '{"type":"Point","coordinates":[22.767,49.783]}', 'point', now(), true),
  ('10000000-0000-0000-0000-000000000002', 'Szkic', 'other', 'draft', null, null, null, false),
  ('10000000-0000-0000-0000-000000000003', 'Zakończona', 'failure', 'resolved',
   '{"type":"Point","coordinates":[22.767,49.783]}', 'point', now(), true);

do $$ begin
  assert (select count(*) from public.events where id::text like '10000000-%') = 3, 'redaktor widzi wszystkie zdarzenia';
  assert (select created_by from public.events where id = '10000000-0000-0000-0000-000000000001')
         = '00000000-0000-0000-0000-0000000000e1', 'created_by ustawione przez trigger';
  assert (select resolved_at is not null from public.events where id = '10000000-0000-0000-0000-000000000003'),
         'resolved_at ustawione automatycznie';
end $$;

-- redaktor nie usunie opublikowanego zdarzenia (RLS – 0 wierszy)
delete from public.events where id = '10000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select count(*) from public.events where id = '10000000-0000-0000-0000-000000000001') = 1,
         'redaktor nie może usunąć opublikowanego zdarzenia';
end $$;

-- zakończenie awarii
update public.events set status = 'resolved' where id = '10000000-0000-0000-0000-000000000001';
update public.events set status = 'active' where id = '10000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select count(*) from public.event_history where event_id = '10000000-0000-0000-0000-000000000001') = 3,
         'historia zapisuje utworzenie i 2 zmiany statusu';
end $$;

-- obcy zalogowany użytkownik bez profilu
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}', true);
do $$ begin
  assert (select count(*) from public.events where id::text like '10000000-%') = 1, 'użytkownik bez profilu widzi tylko publiczne';
  assert (select count(*) from public.event_history) = 0, 'użytkownik bez profilu nie widzi historii';
  assert (select count(*) from public.events where status = 'draft') = 0, 'użytkownik bez profilu nie widzi szkiców';
end $$;
do $$ begin
  begin
    insert into public.events (title, type, status) values ('Atak', 'other', 'draft');
    raise exception 'insert powinien zostać odrzucony';
  exception when insufficient_privilege then null;
  end;
end $$;
update public.events set title = 'Zmienione' where id = '10000000-0000-0000-0000-000000000001';

-- anonim
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin
  assert (select count(*) from public.events where id::text like '10000000-%') = 1, 'anon widzi tylko opublikowane aktywne';
  assert (select title from public.events where id = '10000000-0000-0000-0000-000000000001') = 'Awaria publiczna', 'obcy nie zmienił tytułu';
  assert (select count(*) from public.map_state) = 1, 'anon czyta map_state';
end $$;
do $$ begin
  begin
    perform created_by from public.events;
    raise exception 'anon nie powinien czytać created_by';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.event_history;
    raise exception 'anon nie powinien czytać historii';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.map_state set updated_at = now();
    raise exception 'anon nie powinien zmieniać map_state';
  exception when insufficient_privilege then null;
  end;
end $$;

-- redaktor nie może nadać sobie roli administratora
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}', true);
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000e1';
do $$ begin
  assert (select role from public.profiles where id = '00000000-0000-0000-0000-0000000000e1') = 'editor',
         'redaktor nie podniesie sobie uprawnień';
end $$;

-- administrator może usunąć opublikowane zdarzenie, historia zostaje
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
delete from public.events where id = '10000000-0000-0000-0000-000000000003';
do $$ begin
  assert (select count(*) from public.events where id = '10000000-0000-0000-0000-000000000003') = 0, 'admin usuwa';
  assert (select count(*) from public.event_history where event_id = '10000000-0000-0000-0000-000000000003' and action = 'deleted') = 1,
         'historia usunięcia zachowana';
end $$;

-- walidacja geometrii
do $$ begin
  begin
    insert into public.events (title, type, status, geometry, geometry_mode, end_unknown)
    values ('Zła geometria', 'other', 'active', '{"type":"Circle","coordinates":[1,2]}', 'point', true);
    raise exception 'zła geometria powinna zostać odrzucona';
  exception when check_violation then null;
  end;
end $$;

select 'RLS: wszystkie testy zaliczone' as wynik;
rollback;
