-- Bhulan ERP: poultry farm module (broilers and layers).
-- Sheds, flocks, daily records, health schedule, feed and medicine store,
-- sales to traders, payments received, and flock-linked expenses.
-- Run after 0003_photos_cards_checkin.sql.

create table if not exists public.poultry_sheds (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  farm_name   text not null default 'Main farm',
  name        text not null,
  capacity    integer check (capacity is null or capacity >= 0),
  created_at  timestamptz not null default now(),
  unique (company_id, farm_name, name),
  unique (id, company_id)
);

create table if not exists public.poultry_flocks (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies (id) on delete cascade,
  shed_id         uuid,
  code            text not null,
  kind            text not null check (kind in ('broiler', 'layer')),
  breed           text,
  placed_on       date not null,
  birds_placed    integer not null check (birds_placed > 0),
  age_at_placement_days integer not null default 0 check (age_at_placement_days >= 0),
  chick_rate      numeric(12, 2) not null default 0 check (chick_rate >= 0),
  supplier        text,
  status          text not null default 'active' check (status in ('active', 'closed')),
  closed_on       date,
  notes           text,
  created_at      timestamptz not null default now(),
  unique (company_id, code),
  unique (id, company_id),
  foreign key (shed_id, company_id) references public.poultry_sheds (id, company_id) on delete set null (shed_id)
);

create table if not exists public.store_items (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies (id) on delete cascade,
  name           text not null,
  category       text not null default 'feed' check (category in ('feed', 'medicine', 'vaccine', 'bedding', 'other')),
  unit           text not null default 'bag',
  kg_per_unit    numeric(8, 2),          -- e.g. 50 for a 50 kg feed bag
  reorder_level  numeric(12, 2) not null default 0,
  created_at     timestamptz not null default now(),
  unique (company_id, name),
  unique (id, company_id)
);

create table if not exists public.flock_daily (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies (id) on delete cascade,
  flock_id      uuid not null,
  date          date not null,
  mortality     integer not null default 0 check (mortality >= 0),
  culls         integer not null default 0 check (culls >= 0),
  feed_item_id  uuid,
  feed_units    numeric(10, 2) not null default 0 check (feed_units >= 0),
  feed_kg       numeric(12, 2) not null default 0 check (feed_kg >= 0),
  water_l       numeric(12, 2),
  avg_weight_g  numeric(8, 1),
  eggs_a        integer not null default 0 check (eggs_a >= 0),
  eggs_b        integer not null default 0 check (eggs_b >= 0),
  eggs_broken   integer not null default 0 check (eggs_broken >= 0),
  temp_c        numeric(4, 1),
  notes         text,
  created_at    timestamptz not null default now(),
  unique (flock_id, date),
  unique (id, company_id),
  foreign key (flock_id, company_id) references public.poultry_flocks (id, company_id) on delete cascade,
  foreign key (feed_item_id, company_id) references public.store_items (id, company_id) on delete set null (feed_item_id)
);
create index if not exists flock_daily_idx on public.flock_daily (company_id, date);

create table if not exists public.flock_health (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  flock_id    uuid not null,
  due_on      date not null,
  kind        text not null default 'vaccine' check (kind in ('vaccine', 'medicine', 'other')),
  name        text not null,
  method      text,
  done_on     date,
  notes       text,
  foreign key (flock_id, company_id) references public.poultry_flocks (id, company_id) on delete cascade
);
create index if not exists flock_health_idx on public.flock_health (company_id, due_on);

-- Stock movements: purchases are positive, issues to a flock are negative.
create table if not exists public.store_moves (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  item_id     uuid not null,
  date        date not null default current_date,
  qty         numeric(12, 2) not null check (qty <> 0),
  rate        numeric(12, 2) not null default 0 check (rate >= 0),
  flock_id    uuid,
  daily_id    uuid unique,                 -- set when created by a daily feed entry
  party       text,
  note        text,
  created_at  timestamptz not null default now(),
  foreign key (item_id, company_id) references public.store_items (id, company_id) on delete cascade,
  foreign key (flock_id, company_id) references public.poultry_flocks (id, company_id) on delete set null (flock_id),
  foreign key (daily_id, company_id) references public.flock_daily (id, company_id) on delete cascade
);
create index if not exists store_moves_idx on public.store_moves (company_id, item_id);

create table if not exists public.poultry_sales (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  flock_id    uuid,
  date        date not null default current_date,
  kind        text not null check (kind in ('live_birds', 'eggs', 'culls', 'manure', 'other')),
  customer    text not null,
  birds       integer check (birds is null or birds >= 0),
  weight_kg   numeric(12, 2) check (weight_kg is null or weight_kg >= 0),
  trays       numeric(10, 1) check (trays is null or trays >= 0),
  rate        numeric(12, 2) not null default 0,
  amount      numeric(14, 2) not null check (amount >= 0),
  received    numeric(14, 2) not null default 0 check (received >= 0),
  vehicle     text,
  note        text,
  created_at  timestamptz not null default now(),
  foreign key (flock_id, company_id) references public.poultry_flocks (id, company_id) on delete set null (flock_id)
);
create index if not exists poultry_sales_idx on public.poultry_sales (company_id, date);

-- Later payments from traders against their balance.
create table if not exists public.customer_payments (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  customer    text not null,
  date        date not null default current_date,
  amount      numeric(14, 2) not null check (amount > 0),
  method      text not null default 'cash',
  note        text,
  created_at  timestamptz not null default now()
);

-- Expenses can now be charged to a flock (labour, electricity, bedding...).
alter table public.expenses add column if not exists flock_id uuid;
do $$ begin
  alter table public.expenses add constraint expenses_flock_fkey
    foreign key (flock_id, company_id) references public.poultry_flocks (id, company_id) on delete set null (flock_id);
exception when duplicate_object then null; end $$;

-- Security: same rules as the school tables.
do $$
declare t text;
begin
  foreach t in array array['poultry_sheds', 'poultry_flocks', 'store_items', 'flock_daily', 'flock_health',
                           'store_moves', 'poultry_sales', 'customer_payments']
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
    -- Supervisors may correct daily records, health ticks and store entries; other deletes need owner/admin.
    if t in ('flock_daily', 'flock_health', 'store_moves') then
      execute format('create policy %I on public.%I for delete to authenticated using (public.is_staff(company_id))', t || '_delete', t);
    else
      execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin(company_id))', t || '_delete', t);
    end if;
  end loop;
end $$;
