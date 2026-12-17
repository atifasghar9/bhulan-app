-- Bhulan ERP 0012: login details in the owner panel, and renaming a client company.
--  * Logins list shows last sign-in, last seen, approximate location (city from the
--    internet connection, via Cloudflare) and device.
--  * admin_update_company can now also change the company name.
-- Safe to run more than once. The app works before and after this is run.

alter table public.user_presence add column if not exists city text;
alter table public.user_presence add column if not exists country text;
alter table public.user_presence add column if not exists device text;

drop function if exists public.activity_ping(uuid, text, text);
create or replace function public.activity_ping(p_company uuid, p_user_name text, p_module text,
  p_city text default null, p_country text default null, p_device text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_member(p_company) then return; end if;
  insert into public.user_presence (user_id, company_id, user_name, module, last_seen, city, country, device)
  values (auth.uid(), p_company, left(p_user_name, 120), left(p_module, 60), now(), left(p_city, 80), left(p_country, 80), left(p_device, 80))
  on conflict (user_id, company_id) do update
    set user_name = excluded.user_name, module = excluded.module, last_seen = now(),
        city = coalesce(excluded.city, public.user_presence.city),
        country = coalesce(excluded.country, public.user_presence.country),
        device = coalesce(excluded.device, public.user_presence.device);
end $$;
revoke all on function public.activity_ping(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.activity_ping(uuid, text, text, text, text, text) to authenticated;

drop function if exists public.admin_company_users(uuid);
create or replace function public.admin_company_users(p_id uuid)
returns table (user_id uuid, full_name text, email text, role text,
  last_login timestamptz, last_seen timestamptz, city text, country text, device text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Only Bhulan can see this.'; end if;
  return query select m.user_id, m.full_name, coalesce(m.email, u.email::text), m.role::text,
      u.last_sign_in_at, p.last_seen, p.city, p.country, p.device
    from public.company_members m
    left join auth.users u on u.id = m.user_id
    left join public.user_presence p on p.user_id = m.user_id and p.company_id = m.company_id
    where m.company_id = p_id order by m.created_at;
end $$;
revoke all on function public.admin_company_users(uuid) from public, anon;
grant execute on function public.admin_company_users(uuid) to authenticated;

drop function if exists public.admin_update_company(uuid, text, text, integer);
create or replace function public.admin_update_company(p_id uuid, p_status text default null, p_plan text default null,
  p_max_users integer default null, p_name text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Only Bhulan can change companies.'; end if;
  if p_name is not null and char_length(trim(p_name)) < 2 then raise exception 'Enter the company name.'; end if;
  update public.companies set
    name = coalesce(nullif(trim(p_name), ''), name),
    status = coalesce(p_status, status),
    plan = coalesce(p_plan, plan),
    max_users = coalesce(p_max_users, max_users)
  where id = p_id;
end $$;
revoke all on function public.admin_update_company(uuid, text, text, integer, text) from public, anon;
grant execute on function public.admin_update_company(uuid, text, text, integer, text) to authenticated;
