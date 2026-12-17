-- Bhulan ERP: only the platform owner (Bhulan) can create companies.
-- Clients get a login from Bhulan and join their company through an invite;
-- they can no longer create companies of their own.
-- Safe to run more than once, and before or after 0007_activity.sql.
--
-- After running, make yourself the platform owner (once, in the SQL Editor),
-- if you have not already done it for 0007:
--   insert into public.platform_admins (user_id, email)
--   select id, email from auth.users where email = 'YOUR-LOGIN-EMAIL'
--   on conflict do nothing;
--
-- Also switch off public sign-up in Supabase:
--   Authentication > Sign In / Providers > "Allow new users to sign up" = off.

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

-- Create a company and make the caller (the platform owner) its owner.
-- The platform owner then invites the client's email from Users & roles.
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
  if not public.is_platform_admin() then
    raise exception 'Only Bhulan can create companies. Please contact Bhulan.';
  end if;
  insert into public.companies (name, industry, city, created_by)
  values (trim(p_name), p_industry, p_city, uid)
  returning id into cid;
  insert into public.company_members (company_id, user_id, role, full_name, email)
  values (cid, uid, 'owner', nullif(trim(p_full_name), ''), lower(auth.jwt() ->> 'email'));
  return cid;
end $$;
revoke all on function public.create_company(text, text, text, text) from public, anon;
grant execute on function public.create_company(text, text, text, text) to authenticated;
