-- =============================================================================
-- CorpFlow – Smart Company Management System
-- Supabase (PostgreSQL) Schema + Storage Buckets
-- Run this entire script in: Supabase Dashboard -> SQL Editor -> New Query
-- =============================================================================

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. USERS (Admins & Employees)
-- -----------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  employee_id text not null unique,
  name text not null,
  email text not null unique,
  password_hash text not null,
  role text not null default 'employee' check (role in ('admin', 'employee')),
  department text not null default 'General',
  designation text not null default 'Staff',
  phone text default '',
  avatar_url text default '',
  joining_date date not null default current_date,
  basic_salary numeric(12,2) not null default 0 check (basic_salary >= 0),
  allowances numeric(12,2) not null default 0 check (allowances >= 0),
  deductions numeric(12,2) not null default 0 check (deductions >= 0),
  net_salary numeric(12,2) generated always as (greatest(0, basic_salary + allowances - deductions)) stored,
  status text not null default 'Active' check (status in ('Active', 'On Leave', 'Inactive')),
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_users_role_status on public.users (role, status);
create index if not exists idx_users_department on public.users (department);

-- -----------------------------------------------------------------------------
-- 2. CRM CLIENTS
-- -----------------------------------------------------------------------------
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text not null,
  company text not null,
  project_details text default '',
  status text not null default 'Lead' check (status in ('Lead', 'Negotiation', 'Active', 'Completed', 'Inactive')),
  follow_up_date date,
  assigned_to uuid references public.users(id) on delete set null,
  created_by uuid not null references public.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_clients_status on public.clients (status);
create index if not exists idx_clients_assigned_to on public.clients (assigned_to);
create index if not exists idx_clients_follow_up_date on public.clients (follow_up_date);

-- -----------------------------------------------------------------------------
-- 3. PROJECTS (Linked to Clients)
-- -----------------------------------------------------------------------------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  client_id uuid not null references public.clients(id) on delete restrict,
  description text default '',
  status text not null default 'Planning' check (status in ('Planning', 'In Progress', 'On Hold', 'Completed', 'Cancelled')),
  priority text not null default 'Medium' check (priority in ('Low', 'Medium', 'High', 'Urgent')),
  start_date date not null default current_date,
  end_date date,
  budget numeric(12,2) not null default 0 check (budget >= 0),
  progress integer not null default 0 check (progress between 0 and 100),
  created_by uuid not null references public.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_projects_client on public.projects (client_id);
create index if not exists idx_projects_status on public.projects (status);

-- Many-to-many: Project <-> Assigned Employees
create table if not exists public.project_employees (
  project_id uuid not null references public.projects(id) on delete cascade,
  employee_id uuid not null references public.users(id) on delete cascade,
  primary key (project_id, employee_id)
);

-- -----------------------------------------------------------------------------
-- 4. ATTENDANCE
-- -----------------------------------------------------------------------------
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.users(id) on delete cascade,
  date date not null,
  check_in text default '',
  check_out text default '',
  status text not null default 'Present' check (status in ('Present', 'Late', 'Half Day', 'Absent', 'On Leave')),
  work_hours numeric(5,2) not null default 0 check (work_hours between 0 and 24),
  notes text default '',
  marked_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, date)
);

create index if not exists idx_attendance_date on public.attendance (date desc);

-- -----------------------------------------------------------------------------
-- 5. LEAVE REQUESTS
-- -----------------------------------------------------------------------------
create table if not exists public.leaves (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.users(id) on delete cascade,
  type text not null check (type in ('Annual', 'Sick', 'Casual', 'Unpaid')),
  start_date date not null,
  end_date date not null,
  days integer not null check (days >= 1),
  reason text not null,
  status text not null default 'Pending' check (status in ('Pending', 'Approved', 'Rejected')),
  reviewed_by uuid references public.users(id) on delete set null,
  reviewed_at timestamptz,
  admin_note text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_leaves_employee on public.leaves (employee_id, created_at desc);
create index if not exists idx_leaves_status on public.leaves (status);

-- -----------------------------------------------------------------------------
-- 6. SALARIES & PAYSLIPS
-- -----------------------------------------------------------------------------
create table if not exists public.salaries (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.users(id) on delete cascade,
  month integer not null check (month between 1 and 12),
  year integer not null check (year between 2020 and 2100),
  basic_salary numeric(12,2) not null check (basic_salary >= 0),
  allowances numeric(12,2) not null default 0 check (allowances >= 0),
  deductions numeric(12,2) not null default 0 check (deductions >= 0),
  net_salary numeric(12,2) generated always as (greatest(0, basic_salary + allowances - deductions)) stored,
  status text not null default 'Paid' check (status in ('Pending', 'Processed', 'Paid')),
  payment_date date default current_date,
  notes text default '',
  payslip_number text not null unique,
  payslip_file_url text default '',
  generated_by uuid not null references public.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, year, month)
);

create index if not exists idx_salaries_employee_period on public.salaries (employee_id, year desc, month desc);

-- -----------------------------------------------------------------------------
-- 7. TASKS
-- -----------------------------------------------------------------------------
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text default '',
  assigned_to uuid not null references public.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  priority text not null default 'Medium' check (priority in ('Low', 'Medium', 'High', 'Urgent')),
  deadline timestamptz not null,
  status text not null default 'Pending' check (status in ('Pending', 'In Progress', 'Completed')),
  completed_at timestamptz,
  created_by uuid not null references public.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tasks_assigned_status on public.tasks (assigned_to, status);
create index if not exists idx_tasks_deadline_status on public.tasks (deadline, status);
create index if not exists idx_tasks_project on public.tasks (project_id);

-- -----------------------------------------------------------------------------
-- 8. NOTIFICATIONS
-- -----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.users(id) on delete cascade,
  type text not null default 'system' check (
    type in ('task_assigned', 'deadline_reminder', 'leave_approved', 'leave_rejected', 'leave_requested', 'task_completed', 'system')
  ),
  title text not null,
  message text not null,
  related_model text check (related_model in ('Task', 'Leave', 'Project', 'Client', 'Salary', 'User')),
  related_id uuid,
  is_read boolean not null default false,
  read_at timestamptz,
  unique_key text unique,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_recipient_unread on public.notifications (recipient_id, is_read, created_at desc);

-- -----------------------------------------------------------------------------
-- 9. ACTIVITY LOGS
-- -----------------------------------------------------------------------------
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.users(id) on delete set null,
  actor_name text not null,
  action text not null,
  module text not null check (
    module in ('Auth', 'CRM', 'Projects', 'Employees', 'Attendance', 'Leave', 'Payroll', 'Tasks', 'Notifications')
  ),
  details text default '',
  target_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_logs_created_at on public.activity_logs (created_at desc);

-- -----------------------------------------------------------------------------
-- 10. AUTO-UPDATE updated_at TRIGGER
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  tbl text;
begin
  foreach tbl in array array['users', 'clients', 'projects', 'attendance', 'leaves', 'salaries', 'tasks'] loop
    execute format('drop trigger if exists trg_%I_updated_at on public.%I;', tbl, tbl);
    execute format('create trigger trg_%I_updated_at before update on public.%I for each row execute function public.set_updated_at();', tbl, tbl);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- 11. STORAGE BUCKETS
-- -----------------------------------------------------------------------------
-- Creates buckets for:
--   1. avatars        (public)  - employee profile photos
--   2. payslips       (private) - generated monthly payslip PDFs
--   3. project-files  (private) - client & project attachments
insert into storage.buckets (id, name, public)
values
  ('avatars', 'avatars', true),
  ('payslips', 'payslips', false),
  ('project-files', 'project-files', false)
on conflict (id) do nothing;

-- Public read policy for avatars bucket
drop policy if exists "Public read avatars" on storage.objects;
create policy "Public read avatars"
  on storage.objects for select
  using (bucket_id = 'avatars');
