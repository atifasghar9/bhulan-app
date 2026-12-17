-- Bhulan ERP 0013: client logo from the owner panel, receipt photos, and loans (lena/dena).
-- Run after 0012. Safe to run more than once.

-- 1) The platform owner can set a client's logo (p_logo: a small image; '' removes it).
drop function if exists public.admin_update_company(uuid, text, text, integer, text);
create or replace function public.admin_update_company(p_id uuid, p_status text default null, p_plan text default null,
  p_max_users integer default null, p_name text default null, p_logo text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Only Bhulan can change companies.'; end if;
  if p_name is not null and char_length(trim(p_name)) < 2 then raise exception 'Enter the company name.'; end if;
  if p_logo is not null and char_length(p_logo) > 400000 then raise exception 'The logo is too big.'; end if;
  update public.companies set
    name = coalesce(nullif(trim(p_name), ''), name),
    status = coalesce(p_status, status),
    plan = coalesce(p_plan, plan),
    max_users = coalesce(p_max_users, max_users),
    logo = case when p_logo is null then logo when p_logo = '' then null else p_logo end
  where id = p_id;
end $$;
revoke all on function public.admin_update_company(uuid, text, text, integer, text, text) from public, anon;
grant execute on function public.admin_update_company(uuid, text, text, integer, text, text) to authenticated;

-- 2) Receipt photos. Kept in their own table so lists stay fast; an entry points to one by receipt_id.
create table if not exists public.shop_receipts (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  data        text not null check (char_length(data) <= 700000),   -- small JPEG (data URL)
  created_at  timestamptz not null default now(),
  unique (id, company_id)
);
alter table public.expenses   add column if not exists receipt_id uuid;
alter table public.shop_txns  add column if not exists receipt_id uuid;
alter table public.shop_sales add column if not exists receipt_id uuid;

-- 3) Loans given and taken (lena/dena), per person.
create table if not exists public.shop_parties (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 120),
  phone       text,
  note        text,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (company_id, name),
  unique (id, company_id)
);
-- direction: 'gave' = money left the shop (you lent, or you paid back what you borrowed)
--            'got'  = money came in (they paid you back, or you borrowed)
-- A person's balance = gave - got: above 0 they owe you (lena), below 0 you owe them (dena).
create table if not exists public.shop_loans (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  party_id    uuid not null,
  date        date not null default current_date,
  direction   text not null check (direction in ('gave', 'got')),
  amount      numeric(14, 2) not null check (amount > 0),
  wallet_id   uuid,                  -- which wallet the money moved through (empty = no cash moved, e.g. goods on credit)
  due_date    date,
  note        text,
  receipt_id  uuid,
  created_at  timestamptz not null default now(),
  foreign key (party_id, company_id) references public.shop_parties (id, company_id) on delete cascade,
  foreign key (wallet_id, company_id) references public.shop_wallets (id, company_id)
);
create index if not exists shop_loans_idx on public.shop_loans (company_id, date);

do $$
declare t text;
begin
  foreach t in array array['shop_receipts', 'shop_parties', 'shop_loans']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_staff(company_id))', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_staff(company_id))', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_staff(company_id)) with check (public.is_staff(company_id))', t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    if t = 'shop_parties' then
      execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin(company_id))', t || '_delete', t);
    else
      execute format('create policy %I on public.%I for delete to authenticated using (public.is_staff(company_id))', t || '_delete', t);
    end if;
  end loop;
end $$;
