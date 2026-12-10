-- Bhulan ERP: user activity for the platform owner.
-- Records sign-ins and which module each user opens, plus "last seen" (a ping
-- every minute while the app is open). Only the platform owner can read it.
-- Safe to run before or after 0006_platform_admin.sql: the platform_admins
-- table and is_platform_admin() below are the same as in 0006.
--
-- After running, make yourself the platform owner (once, in the SQL Editor):
--   insert into public.platform_admins (user_id, email)
--   select id, email from auth.users where email = 'YOUR-LOGIN-EMAIL'
--   on conflict do nothing;

create table if not exists public.platform_admins (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  email       text,
  created_at  timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;
grant select on public.platform_admins to authenticated;
drop policy if exists platform_admins_self on public.platform_admins;
create policy platform_admins_self on public.platform_admins for select to authenticated using (user_id = auth.uid());

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;
grant execute on function public.is_platform_admin() to authenticated;

-- One row per sign-in and per module opened.
create table if not exists public.activity_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  user_name   text check (char_length(user_name) <= 120),
  module      text not null check (char_length(module) <= 60),
  kind        text not null check (kind in ('login', 'view'))
);
create index if not exists activity_log_at_idx on public.activity_log (at);
alter table public.activity_log enable row level security;
revoke all on public.activity_log from anon, authenticated;
grant insert on public.activity_log to authenticated;
-- Users can only add their own rows, for a company they belong to. Nobody reads the table directly.
drop policy if exists activity_log_insert on public.activity_log;
create policy activity_log_insert on public.activity_log for insert to authenticated
  with check (user_id = auth.uid() and public.is_member(company_id));

-- Keep the free database small: about 1 in 100 inserts clears rows older than 180 days.
create or replace function public.activity_prune() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if random() < 0.01 then delete from public.activity_log where at < now() - interval '180 days'; end if;
  return null;
end $$;
drop trigger if exists activity_log_prune on public.activity_log;
create trigger activity_log_prune after insert on public.activity_log for each statement execute function public.activity_prune();

-- Last seen: one row per user per company, updated every minute while the app is open.
create table if not exists public.user_presence (
  user_id     uuid not null references auth.users (id) on delete cascade,
  company_id  uuid not null references public.companies (id) on delete cascade,
  user_name   text,
  module      text,
  last_seen   timestamptz not null default now(),
  primary key (user_id, company_id)
);
alter table public.user_presence enable row level security;
revoke all on public.user_presence from anon, authenticated;

create or replace function public.activity_ping(p_company uuid, p_user_name text, p_module text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_member(p_company) then return; end if;
  insert into public.user_presence (user_id, company_id, user_name, module, last_seen)
  values (auth.uid(), p_company, left(p_user_name, 120), left(p_module, 60), now())
  on conflict (user_id, company_id) do update
    set user_name = excluded.user_name, module = excluded.module, last_seen = now();
end $$;
revoke all on function public.activity_ping(uuid, text, text) from public, anon;
grant execute on function public.activity_ping(uuid, text, text) to authenticated;

-- Reports for the owner panel (platform owner only).
create or replace function public.activity_report(p_days integer default 30)
returns table (at timestamptz, company_id uuid, company_name text, user_id uuid, user_name text, module text, kind text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Only the Bhulan ERP owner can see activity.'; end if;
  return query
    select a.at, a.company_id, c.name, a.user_id, coalesce(a.user_name, u.email::text), a.module, a.kind
    from public.activity_log a
    join public.companies c on c.id = a.company_id
    left join auth.users u on u.id = a.user_id
    where a.at >= now() - make_interval(days => least(greatest(p_days, 1), 90))
    order by a.at desc
    limit 20000;
end $$;
revoke all on function public.activity_report(integer) from public, anon;
grant execute on function public.activity_report(integer) to authenticated;

create or replace function public.activity_presence()
returns table (user_id uuid, company_id uuid, company_name text, user_name text, module text, last_seen timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Only the Bhulan ERP owner can see activity.'; end if;
  return query
    select p.user_id, p.company_id, c.name, coalesce(p.user_name, u.email::text), p.module, p.last_seen
    from public.user_presence p
    join public.companies c on c.id = p.company_id
    left join auth.users u on u.id = p.user_id
    order by p.last_seen desc;
end $$;
revoke all on function public.activity_presence() from public, anon;
grant execute on function public.activity_presence() to authenticated;
