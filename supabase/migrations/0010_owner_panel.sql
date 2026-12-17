-- Bhulan ERP: live owner panel for the platform owner (Bhulan).
-- Plan, user limit and suspend for each client company, and admin-only
-- functions the owner panel calls. Client logins are created by the
-- "admin-users" Edge Function (supabase/functions/admin-users).
-- Run after 0009_lock_signup.sql. Safe to run more than once.

create table if not exists public.platform_admins (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  email       text,
  created_at  timestamptz not null default now()
);
create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;
grant execute on function public.is_platform_admin() to authenticated;

alter table public.companies add column if not exists status text not null default 'active';
do $$ begin
  alter table public.companies add constraint companies_status_check check (status in ('active', 'suspended'));
exception when duplicate_object then null; end $$;
alter table public.companies add column if not exists plan text;
alter table public.companies add column if not exists max_users integer check (max_users is null or max_users > 0);

-- Members of a suspended company lose access to its data until Bhulan switches it back on.
-- They can still see the company itself, so the app can tell them it is suspended.
create or replace function public.is_member(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.company_members m join public.companies c on c.id = m.company_id
    where m.company_id = cid and m.user_id = auth.uid() and c.status = 'active'
  );
$$;
create or replace function public.has_role(cid uuid, roles public.app_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.company_members m join public.companies c on c.id = m.company_id
    where m.company_id = cid and m.user_id = auth.uid() and m.role = any (roles) and c.status = 'active'
  );
$$;
create or replace function public.belongs_to(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.company_members m where m.company_id = cid and m.user_id = auth.uid());
$$;
grant execute on function public.belongs_to(uuid) to authenticated;
drop policy if exists companies_select on public.companies;
create policy companies_select on public.companies for select to authenticated using (public.belongs_to(id));
drop policy if exists members_select on public.company_members;
create policy members_select on public.company_members for select to authenticated
  using (user_id = auth.uid() or public.is_member(company_id));

-- Clients can edit their profile, but not the industry, plan, limit or status.
create or replace function public.company_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not public.is_platform_admin() and (
    new.status is distinct from old.status or new.plan is distinct from old.plan
    or new.max_users is distinct from old.max_users or new.industry is distinct from old.industry
  ) then
    raise exception 'Only Bhulan can change the industry, plan, user limit or status. Please contact Bhulan.';
  end if;
  return new;
end $$;
drop trigger if exists companies_guard on public.companies;
create trigger companies_guard before update on public.companies for each row execute function public.company_guard();

-- User limit: members plus pending invites may not go over max_users.
create or replace function public.enforce_user_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  lim integer;
  used integer;
begin
  select max_users into lim from public.companies where id = new.company_id;
  if lim is null then return new; end if;
  select (select count(*) from public.company_members where company_id = new.company_id)
       + (select count(*) from public.company_invites i where i.company_id = new.company_id and i.accepted_at is null
            and i.email not in (select lower(m.email) from public.company_members m where m.company_id = new.company_id and m.email is not null))
    into used;
  if tg_table_name = 'company_members' and new.email is not null
     and exists (select 1 from public.company_invites i where i.company_id = new.company_id and i.email = lower(new.email) and i.accepted_at is null) then
    return new;  -- joining from an invite that was already counted
  end if;
  if used >= lim then
    raise exception 'This company can have % user logins and all are in use. Contact Bhulan to add more.', lim;
  end if;
  return new;
end $$;
drop trigger if exists invites_limit on public.company_invites;
create trigger invites_limit before insert on public.company_invites for each row execute function public.enforce_user_limit();
drop trigger if exists members_limit on public.company_members;
create trigger members_limit before insert on public.company_members for each row execute function public.enforce_user_limit();

-- Owner panel: every client company with its user and staff counts.
create or replace function public.admin_companies() returns table (company jsonb, users integer, invited integer, employees integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Only Bhulan can open the owner panel.'; end if;
  return query
    select to_jsonb(c) - 'logo',
      (select count(*)::int from public.company_members m where m.company_id = c.id),
      (select count(*)::int from public.company_invites i where i.company_id = c.id and i.accepted_at is null),
      (select count(*)::int from public.employees e where e.company_id = c.id)
    from public.companies c
    order by c.created_at desc;
end $$;
revoke all on function public.admin_companies() from public, anon;
grant execute on function public.admin_companies() to authenticated;

-- Owner panel: change a company's status, plan or user limit.
create or replace function public.admin_update_company(p_id uuid, p_status text default null, p_plan text default null, p_max_users integer default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Only Bhulan can change companies.'; end if;
  update public.companies set
    status = coalesce(p_status, status),
    plan = coalesce(p_plan, plan),
    max_users = coalesce(p_max_users, max_users)
  where id = p_id;
end $$;
revoke all on function public.admin_update_company(uuid, text, text, integer) from public, anon;
grant execute on function public.admin_update_company(uuid, text, text, integer) to authenticated;

-- Owner panel: the logins of one company (name, email, role).
create or replace function public.admin_company_users(p_id uuid) returns table (user_id uuid, full_name text, email text, role text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Only Bhulan can see this.'; end if;
  return query select m.user_id, m.full_name, coalesce(m.email, u.email::text), m.role::text
    from public.company_members m left join auth.users u on u.id = m.user_id
    where m.company_id = p_id order by m.created_at;
end $$;
revoke all on function public.admin_company_users(uuid) from public, anon;
grant execute on function public.admin_company_users(uuid) to authenticated;
