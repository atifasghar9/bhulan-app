-- Bhulan ERP 0014: Travel agency module.
-- Customers (passengers), suppliers (airlines, consolidators, hotels, visa agents),
-- bookings (tickets, Umrah/Hajj, visas, hotels, tours), payments received and refunds,
-- payments to suppliers, and visa tracking. Run after 0013. Safe to run more than once.
--
-- Balances are never stored: what a customer owes is their bookings minus their
-- payments, and what you owe a supplier is the opening balance plus booking costs
-- minus payments made.

create table if not exists public.trv_customers (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references public.companies (id) on delete cascade,
  name             text not null,
  phone            text,
  cnic             text,
  passport_no      text,
  passport_expiry  date,
  date_of_birth    date,
  city             text,
  type             text,
  notes            text,
  created_at       timestamptz not null default now(),
  unique (id, company_id)
);
create index if not exists trv_customers_idx on public.trv_customers (company_id, name);

create table if not exists public.trv_suppliers (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references public.companies (id) on delete cascade,
  name             text not null,
  type             text,
  phone            text,
  account          text,
  opening_balance  numeric(14, 2) not null default 0,
  notes            text,
  created_at       timestamptz not null default now(),
  unique (company_id, name),
  unique (id, company_id)
);

create table if not exists public.trv_bookings (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies (id) on delete cascade,
  ref_no         text not null,
  date           date not null default current_date,
  customer_id    uuid not null,
  service        text not null,
  supplier_id    uuid,
  airline        text,
  sector         text,
  pnr            text,
  ticket_no      text,
  travel_date    date,
  return_date    date,
  pax            integer not null default 1 check (pax > 0),
  cost           numeric(14, 2) not null default 0 check (cost >= 0),
  price          numeric(14, 2) not null default 0 check (price >= 0),
  status         text not null default 'confirmed' check (status in ('enquiry', 'confirmed', 'issued', 'travelled', 'cancelled')),
  cancel_charge  numeric(14, 2) not null default 0 check (cancel_charge >= 0),
  notes          text,
  created_at     timestamptz not null default now(),
  unique (company_id, ref_no),
  unique (id, company_id),
  foreign key (customer_id, company_id) references public.trv_customers (id, company_id),
  foreign key (supplier_id, company_id) references public.trv_suppliers (id, company_id) on delete set null (supplier_id)
);
create index if not exists trv_bookings_idx on public.trv_bookings (company_id, date);
create index if not exists trv_bookings_travel_idx on public.trv_bookings (company_id, travel_date);

create table if not exists public.trv_payments (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies (id) on delete cascade,
  receipt_no   text not null,
  date         date not null default current_date,
  customer_id  uuid not null,
  booking_id   uuid,
  kind         text not null default 'received' check (kind in ('received', 'refund')),
  amount       numeric(14, 2) not null check (amount > 0),
  method       text,
  note         text,
  created_at   timestamptz not null default now(),
  unique (company_id, receipt_no),
  foreign key (customer_id, company_id) references public.trv_customers (id, company_id),
  foreign key (booking_id, company_id) references public.trv_bookings (id, company_id) on delete set null (booking_id)
);
create index if not exists trv_payments_idx on public.trv_payments (company_id, date);

create table if not exists public.trv_supplier_payments (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies (id) on delete cascade,
  date         date not null default current_date,
  supplier_id  uuid not null,
  amount       numeric(14, 2) not null check (amount > 0),
  method       text,
  note         text,
  created_at   timestamptz not null default now(),
  foreign key (supplier_id, company_id) references public.trv_suppliers (id, company_id)
);
create index if not exists trv_supplier_payments_idx on public.trv_supplier_payments (company_id, date);

create table if not exists public.trv_visas (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies (id) on delete cascade,
  country      text not null,
  customer_id  uuid not null,
  visa_type    text,
  applied_on   date default current_date,
  expected_on  date,
  status       text not null default 'documents' check (status in ('documents', 'submitted', 'approved', 'rejected', 'collected')),
  notes        text,
  created_at   timestamptz not null default now(),
  foreign key (customer_id, company_id) references public.trv_customers (id, company_id)
);
create index if not exists trv_visas_idx on public.trv_visas (company_id, status);

-- Staff (owner, admin, HR, manager) can read and record everything.
-- Only owner/admin can delete customers and suppliers.
do $$
declare t text;
begin
  foreach t in array array['trv_customers', 'trv_suppliers', 'trv_bookings', 'trv_payments', 'trv_supplier_payments', 'trv_visas']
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
    if t in ('trv_customers', 'trv_suppliers') then
      execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin(company_id))', t || '_delete', t);
    else
      execute format('create policy %I on public.%I for delete to authenticated using (public.is_staff(company_id))', t || '_delete', t);
    end if;
  end loop;
end $$;
