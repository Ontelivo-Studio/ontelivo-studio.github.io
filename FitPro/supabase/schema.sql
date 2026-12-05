-- FitPro šema za Supabase. Pokreni ceo fajl u Supabase SQL Editor-u (može više puta).
-- Trener vidi i menja samo svoje podatke. Klijent vidi samo svoje, a menja ih isključivo
-- kroz client_* funkcije, koje proveravaju pravila (zauzetost, pauza, kasno otkazivanje).

create extension if not exists pgcrypto;

create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null check (role in ('trainer', 'client')),
  name text not null default ''
);

create table if not exists clients (
  id text primary key,
  trainer_id uuid not null references auth.users on delete cascade,
  user_id uuid references auth.users on delete set null, -- nalog klijenta, povezuje se preko mejla
  data jsonb not null,
  email text generated always as (lower(nullif(data->>'email', ''))) stored
);

create table if not exists plans (
  id text primary key,
  trainer_id uuid not null references auth.users on delete cascade,
  data jsonb not null
);

create table if not exists sessions (
  id text primary key,
  trainer_id uuid not null references auth.users on delete cascade,
  data jsonb not null,
  client_id text generated always as (nullif(data->>'clientId', '')) stored,
  date text generated always as (data->>'date') stored,
  time text generated always as (data->>'time') stored,
  duration int generated always as ((data->>'duration')::int) stored,
  status text generated always as (data->>'status') stored,
  is_group boolean generated always as (data ? 'capacity') stored
);
create index if not exists sessions_trainer_date on sessions (trainer_id, date);

create table if not exists waitlist (
  id text primary key,
  trainer_id uuid not null references auth.users on delete cascade,
  data jsonb not null,
  client_id text generated always as (data->>'clientId') stored,
  date text generated always as (data->>'date') stored,
  time text generated always as (data->>'time') stored,
  created_at timestamptz not null default now()
);

create table if not exists settings (
  trainer_id uuid primary key references auth.users on delete cascade,
  data jsonb not null
);

-- ---------- pomoćne funkcije ----------

create or replace function my_client_id() returns text
language sql stable security definer set search_path = public as $$
  select id from clients where user_id = auth.uid() limit 1
$$;

create or replace function my_trainer_id() returns uuid
language sql stable security definer set search_path = public as $$
  select trainer_id from clients where user_id = auth.uid() limit 1
$$;

create or replace function trainer_settings(tid uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select data from settings where trainer_id = tid), '{}'::jsonb)
$$;

create or replace function local_now(tid uuid) returns timestamp
language sql stable security definer set search_path = public as $$
  select now() at time zone coalesce(trainer_settings(tid)->>'timezone', 'Europe/Belgrade')
$$;

create or replace function has_conflict(tid uuid, p_date text, p_time text, p_dur int) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from sessions s
    where s.trainer_id = tid and s.date = p_date and s.status <> 'cancelled'
      and s.time::time < p_time::time + make_interval(mins => p_dur)
      and p_time::time < s.time::time + make_interval(mins => s.duration)
  )
$$;

create or replace function is_paused(cid text, d date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from clients c, jsonb_array_elements(coalesce(c.data->'membership'->'pauses', '[]')) p
    where c.id = cid and (p->>'from')::date <= d and d <= (p->>'to')::date
  )
$$;

-- ---------- povezivanje naloga ----------

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, role, name)
  values (new.id,
          case when new.raw_user_meta_data->>'role' = 'trainer' then 'trainer' else 'client' end,
          coalesce(new.raw_user_meta_data->>'name', ''))
  on conflict (id) do nothing;
  update clients set user_id = new.id where email = lower(new.email) and user_id is null;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

create or replace function link_client_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or (new.data->>'email') is distinct from (old.data->>'email') then
    new.user_id := (select id from auth.users
                    where lower(email) = lower(nullif(new.data->>'email', '')) limit 1);
  end if;
  return new;
end $$;

drop trigger if exists clients_link_user on clients;
create trigger clients_link_user before insert or update on clients
  for each row execute function link_client_user();

-- ---------- pravila pristupa (RLS) ----------

alter table profiles enable row level security;
alter table clients enable row level security;
alter table plans enable row level security;
alter table sessions enable row level security;
alter table waitlist enable row level security;
alter table settings enable row level security;

drop policy if exists own_profile on profiles;
create policy own_profile on profiles for select using (id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['clients', 'plans', 'sessions', 'waitlist', 'settings'] loop
    execute format('drop policy if exists trainer_all on %I', t);
    execute format('create policy trainer_all on %I for all using (trainer_id = auth.uid()) with check (trainer_id = auth.uid())', t);
  end loop;
end $$;

drop policy if exists client_read on clients;
create policy client_read on clients for select using (user_id = auth.uid());
drop policy if exists client_read on plans;
create policy client_read on plans for select using (trainer_id = my_trainer_id());
drop policy if exists client_read on settings;
create policy client_read on settings for select using (trainer_id = my_trainer_id());
drop policy if exists client_read on sessions;
create policy client_read on sessions for select
  using (client_id = my_client_id() or (is_group and trainer_id = my_trainer_id()));
drop policy if exists client_read on waitlist;
create policy client_read on waitlist for select using (client_id = my_client_id());

grant select, insert, update, delete on clients, plans, sessions, waitlist, settings to authenticated;
grant select on profiles to authenticated;

-- ---------- akcije klijenta ----------

-- Zauzeti termini drugih klijenata, samo vreme (bez imena i beleški).
create or replace function busy_slots()
returns table (id text, date text, "time" text, duration int)
language sql stable security definer set search_path = public as $$
  select s.id, s.date, s.time, s.duration from sessions s
  where s.trainer_id = my_trainer_id() and s.client_id is distinct from my_client_id()
    and not s.is_group and s.status <> 'cancelled'
    and s.date >= (local_now(s.trainer_id)::date - 1)::text
$$;

create or replace function require_client() returns text
language plpgsql stable security definer set search_path = public as $$
declare cid text := my_client_id();
begin
  if cid is null then raise exception 'Nalog nije povezan sa klijentom'; end if;
  return cid;
end $$;

create or replace function new_status(tid uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when coalesce((trainer_settings(tid)->>'autoConfirm')::boolean, false) then 'planned' else 'requested' end
$$;

-- Oslobođen termin dobija prvi sa liste čekanja.
create or replace function promote_waitlist(tid uuid, p_date text, p_time text) returns void
language plpgsql security definer set search_path = public as $$
declare w waitlist; slot int := coalesce((trainer_settings(tid)->>'slot')::int, 60); nid text;
begin
  select * into w from waitlist where trainer_id = tid and date = p_date and time = p_time
    order by created_at limit 1;
  if not found or has_conflict(tid, p_date, p_time, slot) then return; end if;
  nid := replace(gen_random_uuid()::text, '-', '');
  insert into sessions (id, trainer_id, data) values (nid, tid, jsonb_build_object(
    'id', nid, 'clientId', w.client_id, 'date', p_date, 'time', p_time, 'duration', slot,
    'note', 'Sa liste čekanja', 'status', new_status(tid), 'by', 'client'));
  delete from waitlist where id = w.id;
end $$;

create or replace function client_book(p_id text, p_date text, p_time text) returns text
language plpgsql security definer set search_path = public as $$
declare
  cid text := require_client(); tid uuid := my_trainer_id(); st jsonb := trainer_settings(tid);
  slot int := coalesce((st->>'slot')::int, 60); stat text := new_status(tid);
begin
  perform pg_advisory_xact_lock(hashtext(tid::text));
  if (p_date || ' ' || p_time)::timestamp <= local_now(tid) then raise exception 'To vreme je već prošlo'; end if;
  if coalesce(st->'blocked', '[]') ? p_date
     or not coalesce(st->'workDays', '[1,2,3,4,5]') @> to_jsonb(extract(dow from p_date::date)::int) then
    raise exception 'Trener tog dana ne radi';
  end if;
  if p_time::time < coalesce(st->>'start', '08:00')::time
     or p_time::time + make_interval(mins => slot) > coalesce(st->>'end', '20:00')::time then
    raise exception 'To vreme je van radnog vremena';
  end if;
  if is_paused(cid, local_now(tid)::date) then raise exception 'Članarina je pauzirana'; end if;
  if has_conflict(tid, p_date, p_time, slot) then raise exception 'To vreme je upravo zauzeto. Izaberi drugo.'; end if;
  insert into sessions (id, trainer_id, data) values (p_id, tid, jsonb_build_object(
    'id', p_id, 'clientId', cid, 'date', p_date, 'time', p_time, 'duration', slot,
    'note', '', 'status', stat, 'by', 'client'));
  return stat;
end $$;

create or replace function client_cancel(p_id text) returns boolean
language plpgsql security definer set search_path = public as $$
declare cid text := require_client(); tid uuid := my_trainer_id(); s sessions; late boolean;
begin
  perform pg_advisory_xact_lock(hashtext(tid::text));
  select * into s from sessions where id = p_id and client_id = cid and not is_group;
  if not found then raise exception 'Trening ne postoji'; end if;
  if s.status in ('cancelled', 'done') then return false; end if;
  late := s.status = 'planned' and (s.date || ' ' || s.time)::timestamp - local_now(tid)
          < make_interval(hours => coalesce((trainer_settings(tid)->>'lateHours')::int, 24));
  update sessions set data = data || jsonb_build_object('status', 'cancelled', 'late', late, 'cancelledBy', 'client') where id = p_id;
  perform promote_waitlist(tid, s.date, s.time);
  return late;
end $$;

-- Pomeranje: stari trening se otkazuje i novi zakazuje u istoj transakciji.
-- Ako novo vreme nije slobodno, greška vraća sve nazad i stari trening ostaje.
create or replace function client_reschedule(p_old text, p_id text, p_date text, p_time text) returns text
language plpgsql security definer set search_path = public as $$
declare cid text := require_client(); tid uuid := my_trainer_id(); s sessions; stat text;
begin
  perform pg_advisory_xact_lock(hashtext(tid::text));
  select * into s from sessions where id = p_old and client_id = cid and not is_group;
  if not found then raise exception 'Trening ne postoji'; end if;
  if s.status not in ('planned', 'requested') then raise exception 'Ovaj trening više ne može da se pomeri'; end if;
  perform client_cancel(p_old);
  stat := client_book(p_id, p_date, p_time);
  if s.data ? 'planId' then
    update sessions set data = data || jsonb_build_object('planId', s.data->'planId') where id = p_id;
  end if;
  return stat;
end $$;

create or replace function client_join_group(p_id text) returns text
language plpgsql security definer set search_path = public as $$
declare cid text := require_client(); tid uuid := my_trainer_id(); d jsonb; p jsonb; w jsonb;
begin
  perform pg_advisory_xact_lock(hashtext(tid::text));
  if is_paused(cid, local_now(tid)::date) then raise exception 'Članarina je pauzirana'; end if;
  select data into d from sessions where id = p_id and trainer_id = tid and is_group and status = 'planned';
  if not found then raise exception 'Grupni trening ne postoji'; end if;
  p := coalesce(d->'participants', '[]'); w := coalesce(d->'waitlist', '[]');
  if p ? cid then return 'joined'; end if;
  if w ? cid then return 'waiting'; end if;
  if jsonb_array_length(p) < (d->>'capacity')::int then
    update sessions set data = data || jsonb_build_object('participants', p || to_jsonb(cid)) where id = p_id;
    return 'joined';
  end if;
  update sessions set data = data || jsonb_build_object('waitlist', w || to_jsonb(cid)) where id = p_id;
  return 'waiting';
end $$;

create or replace function client_leave_group(p_id text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  cid text := require_client(); tid uuid := my_trainer_id(); s sessions;
  p jsonb; w jsonb; l jsonb; was_in boolean; late boolean;
begin
  perform pg_advisory_xact_lock(hashtext(tid::text));
  select * into s from sessions where id = p_id and trainer_id = tid and is_group;
  if not found then raise exception 'Grupni trening ne postoji'; end if;
  p := coalesce(s.data->'participants', '[]'); w := coalesce(s.data->'waitlist', '[]') - cid;
  l := coalesce(s.data->'lateIds', '[]');
  was_in := p ? cid;
  p := p - cid;
  late := was_in and (s.date || ' ' || s.time)::timestamp - local_now(tid)
          < make_interval(hours => coalesce((trainer_settings(tid)->>'lateHours')::int, 24));
  if was_in and jsonb_array_length(w) > 0 then p := p || (w->0); w := w - 0; end if;
  if late then l := l || to_jsonb(cid); end if;
  update sessions set data = data || jsonb_build_object('participants', p, 'waitlist', w, 'lateIds', l) where id = p_id;
  return late;
end $$;

create or replace function client_wait(p_id text, p_date text, p_time text) returns void
language plpgsql security definer set search_path = public as $$
declare cid text := require_client(); tid uuid := my_trainer_id();
begin
  if exists (select 1 from waitlist where client_id = cid and date = p_date and time = p_time) then return; end if;
  insert into waitlist (id, trainer_id, data)
  values (p_id, tid, jsonb_build_object('id', p_id, 'clientId', cid, 'date', p_date, 'time', p_time));
end $$;

create or replace function client_unwait(p_id text) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from waitlist where id = p_id and client_id = require_client();
end $$;

create or replace function client_add_weight(p_weight numeric) returns void
language plpgsql security definer set search_path = public as $$
declare cid text := require_client();
begin
  if p_weight <= 0 or p_weight > 500 then raise exception 'Neispravna težina'; end if;
  update clients set data = jsonb_set(data, '{measurements}', coalesce(data->'measurements', '[]') ||
    jsonb_build_object('date', local_now(trainer_id)::date::text, 'weightKg', p_weight))
  where id = cid;
end $$;

-- Pomoćne funkcije nisu za direktno pozivanje iz aplikacije.
revoke execute on function promote_waitlist(uuid, text, text), has_conflict(uuid, text, text, int),
  is_paused(text, date), trainer_settings(uuid) from public, anon, authenticated;

-- Promene u realnom vremenu (trener vidi nove zahteve odmah).
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['clients', 'plans', 'sessions', 'waitlist', 'settings'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
        execute format('alter publication supabase_realtime add table %I', t);
      end if;
    end loop;
  end if;
end $$;
