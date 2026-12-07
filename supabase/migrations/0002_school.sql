-- Bhulan ERP: school management module.
-- Classes, subjects, students, student attendance, fees (monthly challans and
-- payments), expenses, exams and marks. Run after 0001_foundation.sql.

-- Who can work with school records: owner, admin, hr and manager.
-- Deleting is limited to owner and admin.
create or replace function public.is_staff(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_role(cid, '{owner,admin,hr,manager}');
$$;
create or replace function public.is_admin(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_role(cid, '{owner,admin}');
$$;
grant execute on function public.is_staff(uuid) to authenticated;
grant execute on function public.is_admin(uuid) to authenticated;

create table if not exists public.school_classes (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies (id) on delete cascade,
  name           text not null,
  section        text,
  class_teacher  text,
  monthly_fee    numeric(12, 2) not null default 0 check (monthly_fee >= 0),
  sort_order     int not null default 0,
  created_at     timestamptz not null default now(),
  unique (company_id, name, section),
  unique (id, company_id)
);

create table if not exists public.class_subjects (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  class_id    uuid not null,
  name        text not null,
  max_marks   numeric(6, 2) not null default 100 check (max_marks > 0),
  sort_order  int not null default 0,
  unique (class_id, name),
  unique (id, company_id),
  foreign key (class_id, company_id) references public.school_classes (id, company_id) on delete cascade
);

create table if not exists public.students (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies (id) on delete cascade,
  class_id        uuid,
  admission_no    text,
  roll_no         text,
  full_name       text not null check (length(trim(full_name)) >= 2),
  father_name     text,
  father_cnic     text check (father_cnic is null or father_cnic ~ '^[0-9]{5}-[0-9]{7}-[0-9]$'),
  b_form          text check (b_form is null or b_form ~ '^[0-9]{5}-[0-9]{7}-[0-9]$'),
  gender          text check (gender is null or gender in ('male', 'female')),
  date_of_birth   date,
  admission_date  date,
  guardian_phone  text,
  address         text,
  monthly_fee     numeric(12, 2) check (monthly_fee is null or monthly_fee >= 0),
  discount_pct    numeric(5, 2) not null default 0 check (discount_pct between 0 and 100),
  status          text not null default 'active' check (status in ('active', 'left', 'graduated')),
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (company_id, admission_no),
  unique (id, company_id),
  foreign key (class_id, company_id) references public.school_classes (id, company_id) on delete set null (class_id)
);
create index if not exists students_company_idx on public.students (company_id, class_id);
drop trigger if exists students_touch on public.students;
create trigger students_touch before update on public.students
  for each row execute function public.touch_updated_at();

create table if not exists public.student_attendance (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  student_id  uuid not null,
  date        date not null,
  status      text not null check (status in ('present', 'absent', 'late', 'leave')),
  unique (student_id, date),
  foreign key (student_id, company_id) references public.students (id, company_id) on delete cascade
);
create index if not exists student_attendance_idx on public.student_attendance (company_id, date);

-- A fee challan: what a student owes for a month (or a one-off charge).
create table if not exists public.fee_invoices (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies (id) on delete cascade,
  student_id   uuid not null,
  month        date not null,                -- first day of the month
  title        text not null default 'Tuition fee',
  amount       numeric(12, 2) not null check (amount >= 0),
  due_date     date,
  created_at   timestamptz not null default now(),
  unique (student_id, month, title),
  foreign key (student_id, company_id) references public.students (id, company_id) on delete cascade
);
create index if not exists fee_invoices_idx on public.fee_invoices (company_id, month);

create table if not exists public.fee_payments (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  student_id  uuid not null,
  amount      numeric(12, 2) not null check (amount > 0),
  paid_on     date not null default current_date,
  method      text not null default 'cash' check (method in ('cash', 'bank', 'easypaisa', 'jazzcash', 'cheque')),
  receipt_no  text,
  note        text,
  created_at  timestamptz not null default now(),
  foreign key (student_id, company_id) references public.students (id, company_id) on delete cascade
);
create index if not exists fee_payments_idx on public.fee_payments (company_id, paid_on);

-- Expenses are shared by every industry, not only schools.
create table if not exists public.expenses (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  date        date not null default current_date,
  category    text not null,
  description text,
  paid_to     text,
  amount      numeric(12, 2) not null check (amount > 0),
  method      text not null default 'cash',
  created_at  timestamptz not null default now()
);
create index if not exists expenses_idx on public.expenses (company_id, date);

create table if not exists public.exams (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  name        text not null,
  start_date  date,
  pass_pct    numeric(5, 2) not null default 33 check (pass_pct between 0 and 100),
  created_at  timestamptz not null default now(),
  unique (id, company_id)
);

create table if not exists public.exam_marks (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  exam_id     uuid not null,
  student_id  uuid not null,
  subject_id  uuid not null,
  marks       numeric(6, 2) check (marks is null or marks >= 0),
  absent      boolean not null default false,
  unique (exam_id, student_id, subject_id),
  foreign key (exam_id, company_id) references public.exams (id, company_id) on delete cascade,
  foreign key (student_id, company_id) references public.students (id, company_id) on delete cascade,
  foreign key (subject_id, company_id) references public.class_subjects (id, company_id) on delete cascade
);
create index if not exists exam_marks_idx on public.exam_marks (company_id, exam_id);

-- Security: same rule set on every school table.
do $$
declare t text;
begin
  foreach t in array array['school_classes', 'class_subjects', 'students', 'student_attendance',
                           'fee_invoices', 'fee_payments', 'expenses', 'exams', 'exam_marks']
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
    -- Staff may correct attendance and marks; other deletes need owner/admin.
    if t in ('student_attendance', 'exam_marks') then
      execute format('create policy %I on public.%I for delete to authenticated using (public.is_staff(company_id))', t || '_delete', t);
    else
      execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin(company_id))', t || '_delete', t);
    end if;
  end loop;
end $$;
