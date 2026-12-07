-- Bhulan ERP: monthly salaries and staff loans / advances (all industries).
-- Loan requests, approval, instalment plan, automatic payroll deduction,
-- early or partial repayment, and a ledger per employee.
-- Run after 0004_poultry.sql.

-- Staff records that belong to the signed-in user (linked by login or email).
create or replace function public.is_my_employee(eid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.employees e
    where e.id = eid
      and (e.user_id = auth.uid() or (e.user_id is null and lower(e.email) = lower(auth.jwt() ->> 'email')))
      and public.is_member(e.company_id)
  );
$$;
grant execute on function public.is_my_employee(uuid) to authenticated;

-- The signed-in user's own staff record (id and name only), for self-service screens.
create or replace function public.my_employee(p_company uuid) returns table (id uuid, full_name text, basic_salary numeric)
language sql stable security definer set search_path = '' as $$
  select e.id, e.full_name, e.basic_salary from public.employees e
  where e.company_id = p_company and public.is_member(p_company)
    and (e.user_id = auth.uid() or (e.user_id is null and lower(e.email) = lower(auth.jwt() ->> 'email')))
  order by (e.user_id = auth.uid()) desc nulls last
  limit 1;
$$;
grant execute on function public.my_employee(uuid) to authenticated;

-- Who may approve loans: owner, admin or HR.
create or replace function public.is_approver(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_role(cid, '{owner,admin,hr}');
$$;
grant execute on function public.is_approver(uuid) to authenticated;

create table if not exists public.salary_payments (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null references public.companies (id) on delete cascade,
  employee_id        uuid not null,
  month              date not null,                      -- first day of the month
  days_worked        numeric(4, 1),
  basic              numeric(12, 2) not null default 0,
  overtime_bonus     numeric(12, 2) not null default 0,
  loan_deduction     numeric(12, 2) not null default 0,
  other_deduction    numeric(12, 2) not null default 0,
  net                numeric(12, 2) not null,
  paid_on            date not null default current_date,
  method             text not null default 'cash',
  flock_id           uuid,                               -- poultry: charge to one flock, or empty to share
  note               text,
  created_at         timestamptz not null default now(),
  unique (employee_id, month),
  unique (id, company_id),
  foreign key (employee_id, company_id) references public.employees (id, company_id) on delete cascade,
  foreign key (flock_id, company_id) references public.poultry_flocks (id, company_id) on delete set null (flock_id)
);
create index if not exists salary_payments_idx on public.salary_payments (company_id, month);

create table if not exists public.staff_loans (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies (id) on delete cascade,
  employee_id     uuid not null,
  kind            text not null default 'loan' check (kind in ('loan', 'advance')),
  amount          numeric(12, 2) not null check (amount > 0),
  installment     numeric(12, 2) not null check (installment > 0),  -- deducted each month
  start_month     date not null,                                    -- first payroll month to deduct
  reason          text,
  status          text not null default 'requested' check (status in ('requested', 'approved', 'rejected', 'closed')),
  requested_on    date not null default current_date,
  requested_by    uuid default auth.uid() references auth.users (id) on delete set null,
  decided_on      date,
  decided_by      uuid references auth.users (id) on delete set null,
  decision_note   text,
  paid_out_on     date,                                             -- when the money was given
  paid_out_method text,
  created_at      timestamptz not null default now(),
  unique (id, company_id),
  foreign key (employee_id, company_id) references public.employees (id, company_id) on delete cascade
);
create index if not exists staff_loans_idx on public.staff_loans (company_id, employee_id);

create table if not exists public.loan_repayments (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null references public.companies (id) on delete cascade,
  loan_id            uuid not null,
  date               date not null default current_date,
  amount             numeric(12, 2) not null check (amount > 0),
  method             text not null default 'payroll',   -- payroll, cash, bank, ...
  salary_payment_id  uuid,                               -- set when deducted from a salary
  note               text,
  created_at         timestamptz not null default now(),
  foreign key (loan_id, company_id) references public.staff_loans (id, company_id) on delete cascade,
  foreign key (salary_payment_id, company_id) references public.salary_payments (id, company_id) on delete cascade
);
create index if not exists loan_repayments_idx on public.loan_repayments (company_id, loan_id);

-- Only approvers may set a loan to approved/rejected/closed, and the decision is stamped.
create or replace function public.loan_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'requested' and not public.is_approver(new.company_id) then
      raise exception 'Only owner, admin or HR can approve loans.';
    end if;
  elsif new.status is distinct from old.status or new.amount is distinct from old.amount then
    if not public.is_approver(new.company_id) then
      raise exception 'Only owner, admin or HR can approve or change loans.';
    end if;
  end if;
  if new.status in ('approved', 'rejected') and (tg_op = 'INSERT' or old.status = 'requested') then
    new.decided_on := coalesce(new.decided_on, current_date);
    new.decided_by := auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists staff_loans_guard on public.staff_loans;
create trigger staff_loans_guard before insert or update on public.staff_loans
  for each row execute function public.loan_guard();

alter table public.salary_payments enable row level security;
alter table public.staff_loans     enable row level security;
alter table public.loan_repayments enable row level security;
revoke all on public.salary_payments, public.staff_loans, public.loan_repayments from anon, authenticated;
grant select, insert, update, delete on public.salary_payments, public.staff_loans, public.loan_repayments to authenticated;

-- Salaries: managers and HR run payroll; staff can see their own payslips.
drop policy if exists salary_payments_select on public.salary_payments;
create policy salary_payments_select on public.salary_payments for select to authenticated
  using (public.is_staff(company_id) or public.is_my_employee(employee_id));
drop policy if exists salary_payments_insert on public.salary_payments;
create policy salary_payments_insert on public.salary_payments for insert to authenticated with check (public.is_staff(company_id));
drop policy if exists salary_payments_update on public.salary_payments;
create policy salary_payments_update on public.salary_payments for update to authenticated
  using (public.is_staff(company_id)) with check (public.is_staff(company_id));
drop policy if exists salary_payments_delete on public.salary_payments;
create policy salary_payments_delete on public.salary_payments for delete to authenticated using (public.is_approver(company_id));

-- Loans: anyone may request for themselves; staff may request for any employee; approvers decide.
drop policy if exists staff_loans_select on public.staff_loans;
create policy staff_loans_select on public.staff_loans for select to authenticated
  using (public.is_staff(company_id) or public.is_my_employee(employee_id));
drop policy if exists staff_loans_insert on public.staff_loans;
create policy staff_loans_insert on public.staff_loans for insert to authenticated
  with check (public.is_staff(company_id) or (public.is_my_employee(employee_id) and status = 'requested'));
drop policy if exists staff_loans_update on public.staff_loans;
create policy staff_loans_update on public.staff_loans for update to authenticated
  using (public.is_staff(company_id)) with check (public.is_staff(company_id));
drop policy if exists staff_loans_delete on public.staff_loans;
create policy staff_loans_delete on public.staff_loans for delete to authenticated
  using (public.is_approver(company_id) or (public.is_my_employee(employee_id) and status = 'requested'));

-- Repayments: staff record them; employees see their own.
drop policy if exists loan_repayments_select on public.loan_repayments;
create policy loan_repayments_select on public.loan_repayments for select to authenticated
  using (public.is_staff(company_id) or exists (select 1 from public.staff_loans l where l.id = loan_id and public.is_my_employee(l.employee_id)));
drop policy if exists loan_repayments_insert on public.loan_repayments;
create policy loan_repayments_insert on public.loan_repayments for insert to authenticated with check (public.is_staff(company_id));
drop policy if exists loan_repayments_update on public.loan_repayments;
create policy loan_repayments_update on public.loan_repayments for update to authenticated
  using (public.is_approver(company_id)) with check (public.is_approver(company_id));
drop policy if exists loan_repayments_delete on public.loan_repayments;
create policy loan_repayments_delete on public.loan_repayments for delete to authenticated using (public.is_approver(company_id));
