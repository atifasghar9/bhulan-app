-- Bhulan ERP: Shop module (mobile money agent + digital services shop).
-- Wallets (Easypaisa, JazzCash, cash drawer, bank), agent transactions with
-- fees and commission, daily sales, shop/home expenses and the end-of-day cash check.
-- Run after 0005_payroll_loans.sql (0007 is not needed for this file).
--
-- Balances are never stored. A wallet's balance is its opening balance plus
-- every movement recorded against it, so the phone and the PC can't drift apart.

create table if not exists public.shop_wallets (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references public.companies (id) on delete cascade,
  name             text not null,
  type             text not null check (type in ('easypaisa', 'jazzcash', 'cash', 'bank', 'other')),
  opening_balance  numeric(14, 2) not null default 0,
  low_alert        numeric(14, 2) not null default 0 check (low_alert >= 0),
  target_float     numeric(14, 2) check (target_float is null or target_float >= 0),
  active           boolean not null default true,
  sort_order       integer not null default 0,
  created_at       timestamptz not null default now(),
  unique (company_id, name),
  unique (id, company_id)
);

-- One row per agent transaction, transfer or correction. It can move money in
-- two wallets at once: the e-wallet (wallet_id) and usually the cash drawer
-- (other_wallet_id). The deltas are signed: + into the wallet, - out of it.
create table if not exists public.shop_txns (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references public.companies (id) on delete cascade,
  date             date not null default current_date,
  kind             text not null check (kind in ('cash_in', 'cash_out', 'send', 'receive', 'load', 'bill',
                                                  'commission_payout', 'transfer', 'adjust')),
  wallet_id        uuid not null,
  wallet_delta     numeric(14, 2) not null,
  other_wallet_id  uuid,
  other_delta      numeric(14, 2) not null default 0,
  amount           numeric(14, 2) not null check (amount >= 0),
  fee              numeric(12, 2) not null default 0 check (fee >= 0),         -- charged to the customer
  commission       numeric(12, 2) not null default 0 check (commission >= 0),  -- paid by Easypaisa/JazzCash
  tid              text,                                                         -- transaction ID from the SMS/receipt
  customer         text,
  note             text,
  source           text not null default 'manual' check (source in ('manual', 'sms')),
  created_at       timestamptz not null default now(),
  foreign key (wallet_id, company_id) references public.shop_wallets (id, company_id),
  foreign key (other_wallet_id, company_id) references public.shop_wallets (id, company_id)
);
create index if not exists shop_txns_idx on public.shop_txns (company_id, date);
-- The same transaction ID can't be recorded twice (stops SMS duplicates).
create unique index if not exists shop_txns_tid_uniq on public.shop_txns (company_id, tid) where tid is not null;

create table if not exists public.shop_sales (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  date        date not null default current_date,
  category    text not null,
  item        text,
  qty         numeric(10, 2) not null default 1 check (qty > 0),
  amount      numeric(14, 2) not null check (amount >= 0),   -- what the customer paid
  cost        numeric(14, 2) not null default 0 check (cost >= 0),  -- what it cost the shop
  wallet_id   uuid not null,                                 -- where the money went
  note        text,
  created_at  timestamptz not null default now(),
  foreign key (wallet_id, company_id) references public.shop_wallets (id, company_id)
);
create index if not exists shop_sales_idx on public.shop_sales (company_id, date);

-- Expenses reuse the shared expenses table, with two extra columns:
-- shop or home, and which wallet paid.
alter table public.expenses add column if not exists scope text;
alter table public.expenses add column if not exists wallet_id uuid;
do $$ begin
  alter table public.expenses add constraint expenses_scope_check check (scope is null or scope in ('shop', 'home'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.expenses add constraint expenses_wallet_fkey
    foreign key (wallet_id, company_id) references public.shop_wallets (id, company_id);
exception when duplicate_object then null; end $$;

-- End-of-day cash check, one per wallet per day.
create table if not exists public.shop_day_close (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  wallet_id   uuid not null,
  date        date not null,
  expected    numeric(14, 2) not null,
  counted     numeric(14, 2) not null,
  note        text,
  created_at  timestamptz not null default now(),
  unique (company_id, wallet_id, date),
  foreign key (wallet_id, company_id) references public.shop_wallets (id, company_id) on delete cascade
);

-- Security: same rules as the other modules. Staff (owner, admin, hr, manager)
-- can record and correct entries; only owner/admin can delete wallets.
do $$
declare t text;
begin
  foreach t in array array['shop_wallets', 'shop_txns', 'shop_sales', 'shop_day_close']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_staff(company_id))', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_staff(company_id))', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_staff(company_id)) with check (public.is_staff(company_id))', t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    if t = 'shop_wallets' then
      execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin(company_id))', t || '_delete', t);
    else
      execute format('create policy %I on public.%I for delete to authenticated using (public.is_staff(company_id))', t || '_delete', t);
    end if;
  end loop;
end $$;
