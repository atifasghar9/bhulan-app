-- Bhulan ERP: photos, company logo, workplace location and staff check-in by phone GPS.
-- Run after 0002_school.sql.

-- Small photos are stored as compressed images inside the row (about 20-40 KB each).
alter table public.companies add column if not exists logo text;
alter table public.companies add column if not exists geo_lat double precision;
alter table public.companies add column if not exists geo_lng double precision;
alter table public.companies add column if not exists geo_radius_m integer not null default 150
  check (geo_radius_m between 20 and 5000);
alter table public.students add column if not exists photo text;
alter table public.employees add column if not exists photo text;

do $$ begin
  alter table public.employees add constraint employees_id_company_key unique (id, company_id);
exception when duplicate_table or duplicate_object then null; end $$;

create table if not exists public.staff_attendance (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies (id) on delete cascade,
  employee_id     uuid not null,
  date            date not null,
  status          text not null default 'present' check (status in ('present', 'absent', 'late', 'leave', 'half_day')),
  check_in        timestamptz,
  check_out       timestamptz,
  in_distance_m   integer,
  out_distance_m  integer,
  method          text not null default 'gps' check (method in ('gps', 'manual', 'qr')),
  note            text,
  unique (employee_id, date),
  foreign key (employee_id, company_id) references public.employees (id, company_id) on delete cascade
);
create index if not exists staff_attendance_idx on public.staff_attendance (company_id, date);

alter table public.staff_attendance enable row level security;
revoke all on public.staff_attendance from anon, authenticated;
grant select, insert, update, delete on public.staff_attendance to authenticated;
drop policy if exists staff_attendance_select on public.staff_attendance;
create policy staff_attendance_select on public.staff_attendance for select to authenticated
  using (
    public.is_staff(company_id)
    or exists (select 1 from public.employees e where e.id = employee_id and e.user_id = auth.uid())
  );
drop policy if exists staff_attendance_write on public.staff_attendance;
create policy staff_attendance_write on public.staff_attendance for all to authenticated
  using (public.is_staff(company_id)) with check (public.is_staff(company_id));

-- Distance in metres between two points (haversine).
create or replace function public.distance_m(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable set search_path = '' as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ));
$$;

-- Check in or out from a phone. The distance is checked here, on the server,
-- so a check-in outside the allowed radius is refused even if the app is tampered with.
create or replace function public.staff_check(p_company uuid, p_lat double precision, p_lng double precision, p_action text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  my_email text := lower(auth.jwt() ->> 'email');
  c public.companies;
  emp public.employees;
  dist integer;
  today date;
  rec public.staff_attendance;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if not public.is_member(p_company) then raise exception 'You are not part of this company'; end if;
  if p_action not in ('in', 'out') then raise exception 'Unknown action'; end if;
  select * into c from public.companies where id = p_company;
  if c.geo_lat is null then raise exception 'Your admin has not set the workplace location yet'; end if;

  select * into emp from public.employees
   where company_id = p_company and status in ('active', 'on_leave')
     and (user_id = uid or (user_id is null and lower(email) = my_email))
   order by (user_id = uid) desc nulls last limit 1;
  if emp.id is null then raise exception 'No staff record is linked to your login. Ask HR to put your email on your staff record.'; end if;
  if emp.user_id is null then update public.employees set user_id = uid where id = emp.id; end if;

  dist := round(public.distance_m(c.geo_lat, c.geo_lng, p_lat, p_lng));
  if dist > c.geo_radius_m then
    raise exception 'You are % m away from the workplace. Check-in works within % m.', dist, c.geo_radius_m;
  end if;

  today := (now() at time zone 'Asia/Karachi')::date;
  if p_action = 'in' then
    insert into public.staff_attendance (company_id, employee_id, date, status, check_in, in_distance_m, method)
    values (p_company, emp.id, today, 'present', now(), dist, 'gps')
    on conflict (employee_id, date) do update set check_in = coalesce(public.staff_attendance.check_in, excluded.check_in),
      in_distance_m = coalesce(public.staff_attendance.in_distance_m, excluded.in_distance_m)
    returning * into rec;
  else
    update public.staff_attendance set check_out = now(), out_distance_m = dist
     where employee_id = emp.id and date = today returning * into rec;
    if rec.id is null then raise exception 'Check in first'; end if;
  end if;
  return jsonb_build_object('name', emp.full_name, 'distance', dist, 'check_in', rec.check_in, 'check_out', rec.check_out);
end $$;
revoke all on function public.staff_check(uuid, double precision, double precision, text) from public, anon;
grant execute on function public.staff_check(uuid, double precision, double precision, text) to authenticated;
