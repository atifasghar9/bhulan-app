-- Bhulan ERP 0011: let the server-side key (service_role) work with every table.
-- Needed by the admin-users Edge Function (create company + login). Some Supabase
-- projects don't give service_role rights on tables made in the SQL editor, which
-- shows as "permission denied for table companies". Safe to run more than once.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
