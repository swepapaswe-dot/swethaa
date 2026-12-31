-- =============================================================================
-- CorpFlow – Grant SQL Permissions & Configure RLS for Express Backend
-- Run in: Supabase Dashboard -> SQL Editor -> + New Query
-- =============================================================================

grant usage on schema public to anon, authenticated, service_role;
grant all privileges on all tables in schema public to anon, authenticated, service_role;
grant all privileges on all sequences in schema public to anon, authenticated, service_role;

alter default privileges in schema public
  grant all on tables to anon, authenticated, service_role;

alter default privileges in schema public
  grant all on sequences to anon, authenticated, service_role;

-- Disable RLS on app tables (Express.js enforces JWT + role authorization server-side)
alter table if exists public.users disable row level security;
alter table if exists public.clients disable row level security;
alter table if exists public.projects disable row level security;
alter table if exists public.project_employees disable row level security;
alter table if exists public.attendance disable row level security;
alter table if exists public.leaves disable row level security;
alter table if exists public.salaries disable row level security;
alter table if exists public.tasks disable row level security;
alter table if exists public.notifications disable row level security;
alter table if exists public.activity_logs disable row level security;
