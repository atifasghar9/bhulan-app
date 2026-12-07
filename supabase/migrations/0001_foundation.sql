-- Bhulan ERP, phase 1: companies, team members, roles, invites, employees.
-- Every business table carries company_id, and Row Level Security (RLS) makes
-- sure a signed-in user only ever sees rows of companies they belong to.
-- Safe to run once in Supabase > SQL Editor on an empty project.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Roles
-- owner    : created the company, full control, billing later
-- admin    : full control except removing owners
-- hr       : manages employees and HR records
-- manager  : can view employees (team view later)
-- employee : sees only their own record (self-service later)
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.app_role as enum ('owner', 'admin', 'hr', 'manager', 'employee');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.companies (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) between 2 and 120),
  industry    text,
  city        text,
  phone       text,
  ntn         text,
  address     text,
  currency    text not null default 'PKR',
  created_by  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

create table if not exists public.company_members (
  company_id  uuid not null references public.companies (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        public.app_role not null default 'employee',
  full_name   text,
  email       text,
  created_at  timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index if not exists company_members_user_idx on public.company_members (user_id);

create table if not exists public.company_invites (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies (id) on delete cascade,
  email        text not null check (email = lower(trim(email)) and position('@' in email) > 1),
  role         public.app_role not null default 'employee' check (role <> 'owner'),
  invited_by   uuid references auth.users (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz,
  unique (company_id, email)
);

create table if not exists public.employees (
  id                      uuid primary key default gen_random_uuid(),
  company_id              uuid not null references public.companies (id) on delete cascade,
  employee_code           text,
  full_name               text not null check (length(trim(full_name)) >= 2),
  father_name             text,
  cnic                    text check (cnic is null or cnic ~ '^[0-9]{5}-[0-9]{7}-[0-9]$'),
  cnic_expiry             date,
  date_of_birth           date,
  gender                  text check (gender is null or gender in ('male', 'female', 'other')),
  marital_status          text,
  phone                   text,
  email                   text,
  address                 text,
  city                    text,
  department              text,
  designation             text,
  site                    text,
  joining_date            date,
  employment_type         text check (employment_type is null or employment_type in ('permanent', 'contract', 'daily_wage', 'probation', 'intern')),
  status                  text not null default 'active' check (status in ('active', 'on_leave', 'resigned', 'terminated')),
  basic_salary            numeric(12, 2) check (basic_salary is null or basic_salary >= 0),
  bank_name               text,
  bank_account            text,
  eobi_number             text,
  social_security_number  text,
  emergency_contact       text,
  notes                   text,
  user_id                 uuid references auth.users (id) on delete set null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique (company_id, employee_code),
  unique (company_id, cnic)
);
create index if not exists employees_company_idx on public.employees (company_id);
create index if not exists employees_cnic_expiry_idx on public.employees (company_id, cnic_expiry);

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists employees_touch on public.employees;
create trigger employees_touch before update on public.employees
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Helper checks used by the security rules (security definer so they can read
-- company_members without recursing into its own RLS policies)
-- ---------------------------------------------------------------------------
create or replace function public.is_member(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.company_members m
    where m.company_id = cid and m.user_id = auth.uid()
  );
$$;

create or replace function public.has_role(cid uuid, roles public.app_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.company_members m
    where m.company_id = cid and m.user_id = auth.uid() and m.role = any (roles)
  );
$$;

-- ---------------------------------------------------------------------------
-- Actions the app calls
-- ---------------------------------------------------------------------------

-- Create a company and make the caller its owner.
create or replace function public.create_company(
  p_name text, p_industry text default null, p_city text default null, p_full_name text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;
  if (select count(*) from public.company_members where user_id = uid and role = 'owner') >= 5 then
    raise exception 'You already own 5 companies';
  end if;
  insert into public.companies (name, industry, city, created_by)
  values (trim(p_name), p_industry, p_city, uid)
  returning id into cid;
  insert into public.company_members (company_id, user_id, role, full_name, email)
  values (cid, uid, 'owner', nullif(trim(p_full_name), ''), lower(auth.jwt() ->> 'email'));
  return cid;
end $$;

-- Join every company that invited the caller's email address.
create or replace function public.accept_invites(p_full_name text default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  my_email text := lower(auth.jwt() ->> 'email');
  n integer := 0;
  inv record;
begin
  if uid is null or my_email is null then
    return 0;
  end if;
  for inv in
    select * from public.company_invites where email = my_email and accepted_at is null
  loop
    insert into public.company_members (company_id, user_id, role, full_name, email)
    values (inv.company_id, uid, inv.role, nullif(trim(p_full_name), ''), my_email)
    on conflict (company_id, user_id) do nothing;
    update public.company_invites set accepted_at = now() where id = inv.id;
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.create_company(text, text, text, text) from public, anon;
revoke all on function public.accept_invites(text) from public, anon;
grant execute on function public.create_company(text, text, text, text) to authenticated;
grant execute on function public.accept_invites(text) to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.has_role(uuid, public.app_role[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.companies       enable row level security;
alter table public.company_members enable row level security;
alter table public.company_invites enable row level security;
alter table public.employees       enable row level security;

-- companies: members can read; owner/admin can edit. Created only via create_company().
drop policy if exists companies_select on public.companies;
create policy companies_select on public.companies for select to authenticated
  using (public.is_member(id));
drop policy if exists companies_update on public.companies;
create policy companies_update on public.companies for update to authenticated
  using (public.has_role(id, '{owner,admin}'))
  with check (public.has_role(id, '{owner,admin}'));

-- company_members: members see their team; owner manages everyone,
-- admin manages everyone except owners and cannot make new owners.
drop policy if exists members_select on public.company_members;
create policy members_select on public.company_members for select to authenticated
  using (public.is_member(company_id));
drop policy if exists members_update on public.company_members;
create policy members_update on public.company_members for update to authenticated
  using (
    public.has_role(company_id, '{owner}') and user_id <> auth.uid()
    or public.has_role(company_id, '{admin}') and role <> 'owner'
  )
  with check (
    public.has_role(company_id, '{owner}')
    or public.has_role(company_id, '{admin}') and role <> 'owner'
  );
drop policy if exists members_delete on public.company_members;
create policy members_delete on public.company_members for delete to authenticated
  using (
    user_id <> auth.uid() and (
      public.has_role(company_id, '{owner}')
      or public.has_role(company_id, '{admin}') and role <> 'owner'
    )
  );

-- invites: owner/admin only.
drop policy if exists invites_all on public.company_invites;
create policy invites_all on public.company_invites for all to authenticated
  using (public.has_role(company_id, '{owner,admin}'))
  with check (public.has_role(company_id, '{owner,admin}'));

-- employees: owner/admin/hr manage; manager reads; an employee reads own record.
drop policy if exists employees_select on public.employees;
create policy employees_select on public.employees for select to authenticated
  using (
    public.has_role(company_id, '{owner,admin,hr,manager}')
    or (user_id = auth.uid() and public.is_member(company_id))
  );
drop policy if exists employees_insert on public.employees;
create policy employees_insert on public.employees for insert to authenticated
  with check (public.has_role(company_id, '{owner,admin,hr}'));
drop policy if exists employees_update on public.employees;
create policy employees_update on public.employees for update to authenticated
  using (public.has_role(company_id, '{owner,admin,hr}'))
  with check (public.has_role(company_id, '{owner,admin,hr}'));
drop policy if exists employees_delete on public.employees;
create policy employees_delete on public.employees for delete to authenticated
  using (public.has_role(company_id, '{owner,admin}'));

-- Table privileges (RLS above still decides which rows).
revoke all on public.companies, public.company_members, public.company_invites, public.employees from anon, authenticated;
grant select, update on public.companies to authenticated;
grant select, update, delete on public.company_members to authenticated;
grant select, insert, update, delete on public.company_invites to authenticated;
grant select, insert, update, delete on public.employees to authenticated;
