-- =============================================================================
-- CorpFlow â€“ Smart Company Management System
-- Supabase (PostgreSQL) Seed Data Script (Pure SQL - no PL/pgSQL block)
-- Prerequisite: Run supabase/schema.sql FIRST in Supabase SQL Editor.
--
-- Login Credentials:
--   Admin      : admin@corpflow.com        / Admin@123
--   Employee 1 : priya.sharma@corpflow.com / Employee@123
--   Employee 2 : rohan.verma@corpflow.com  / Employee@123
-- =============================================================================

-- 1. Users (bcrypt hashes for Admin@123 and Employee@123)
insert into public.users (
  employee_id, name, email, password_hash, role, department, designation,
  phone, joining_date, basic_salary, allowances, deductions, status
) values
  (
    'ADM-001', 'Arjun Mehta', 'admin@corpflow.com',
    '$2a$10$Qf9GVKtwUw2Axlqwcate0uIjKaiWCaGjx40UyWqPP/5VEDNJAZ4gG',
    'admin', 'Executive Management', 'Managing Director',
    '+1 555-0101', '2022-01-15', 11000, 2500, 1400, 'Active'
  ),
  (
    'EMP-001', 'Priya Sharma', 'priya.sharma@corpflow.com',
    '$2a$10$kGn2vml.FgpWJ7cwnGBUjeapm6RswRSYyPsdl6jvsTZOo4AD1B59G',
    'employee', 'Engineering', 'Senior Full-Stack Developer',
    '+1 555-0142', '2023-03-10', 6800, 1200, 650, 'Active'
  ),
  (
    'EMP-002', 'Rohan Verma', 'rohan.verma@corpflow.com',
    '$2a$10$kGn2vml.FgpWJ7cwnGBUjeapm6RswRSYyPsdl6jvsTZOo4AD1B59G',
    'employee', 'Client Delivery', 'Product Analyst & CRM Lead',
    '+1 555-0178', '2023-08-22', 5600, 950, 520, 'Active'
  )
on conflict (email) do nothing;

-- 2. CRM Clients
insert into public.clients (
  name, email, phone, company, project_details, status, follow_up_date, assigned_to, created_by
)
select
  'Sarah Jenkins', 'sarah.jenkins@apexretail.com', '+1 555-2041', 'Apex Retail Group',
  'Omni-channel inventory portal with real-time supplier analytics.',
  'Active', current_date + 4,
  (select id from public.users where email = 'priya.sharma@corpflow.com'),
  (select id from public.users where email = 'admin@corpflow.com')
where not exists (select 1 from public.clients where email = 'sarah.jenkins@apexretail.com');

insert into public.clients (
  name, email, phone, company, project_details, status, follow_up_date, assigned_to, created_by
)
select
  'Daniel Brooks', 'd.brooks@novahealth.io', '+1 555-3189', 'Nova Health Systems',
  'Patient scheduling dashboard overhaul with audit trails.',
  'Active', current_date + 7,
  (select id from public.users where email = 'rohan.verma@corpflow.com'),
  (select id from public.users where email = 'admin@corpflow.com')
where not exists (select 1 from public.clients where email = 'd.brooks@novahealth.io');

insert into public.clients (
  name, email, phone, company, project_details, status, follow_up_date, assigned_to, created_by
)
select
  'Elena Morales', 'elena@horizonlogistics.com', '+1 555-4410', 'Horizon Logistics',
  'Fleet dispatch tracking MVP and route optimization dashboard.',
  'Negotiation', current_date + 2,
  (select id from public.users where email = 'rohan.verma@corpflow.com'),
  (select id from public.users where email = 'admin@corpflow.com')
where not exists (select 1 from public.clients where email = 'elena@horizonlogistics.com');

-- 3. Projects
insert into public.projects (
  code, name, client_id, description, status, priority, start_date, end_date, budget, progress, created_by
)
select
  'PRJ-001', 'Apex Inventory Portal',
  (select id from public.clients where email = 'sarah.jenkins@apexretail.com' limit 1),
  'Web portal for warehouse stock syncing and KPI reporting.',
  'In Progress', 'High', current_date - 35, current_date + 28, 48000, 65,
  (select id from public.users where email = 'admin@corpflow.com')
on conflict (code) do nothing;

insert into public.projects (
  code, name, client_id, description, status, priority, start_date, end_date, budget, progress, created_by
)
select
  'PRJ-002', 'Nova Patient Scheduler',
  (select id from public.clients where email = 'd.brooks@novahealth.io' limit 1),
  'Modernized booking interface and clinic queue tracker.',
  'In Progress', 'Medium', current_date - 20, current_date + 45, 34000, 40,
  (select id from public.users where email = 'admin@corpflow.com')
on conflict (code) do nothing;

insert into public.project_employees (project_id, employee_id)
select p.id, u.id
from public.projects p
join public.users u on (
  (p.code = 'PRJ-001' and u.email = 'priya.sharma@corpflow.com') or
  (p.code = 'PRJ-002' and u.email in ('rohan.verma@corpflow.com', 'priya.sharma@corpflow.com'))
)
on conflict do nothing;

-- 4. Attendance (last 3 days)
insert into public.attendance (employee_id, date, check_in, check_out, status, work_hours, notes, marked_by)
select
  u.id, d.att_date, d.check_in, d.check_out, d.status, d.work_hours, d.notes,
  (select id from public.users where email = 'admin@corpflow.com')
from (
  values
    ('priya.sharma@corpflow.com', current_date - 1, '09:05', '17:45', 'Present', 8.67, 'On time'),
    ('rohan.verma@corpflow.com',  current_date - 1, '08:58', '17:30', 'Present', 8.53, 'On time'),
    ('priya.sharma@corpflow.com', current_date - 2, '09:42', '17:45', 'Late',    8.05, 'Traffic delay'),
    ('rohan.verma@corpflow.com',  current_date - 2, '09:00', '17:35', 'Present', 8.58, 'On time'),
    ('priya.sharma@corpflow.com', current_date - 3, '09:02', '17:40', 'Present', 8.63, 'On time'),
    ('rohan.verma@corpflow.com',  current_date - 3, '08:55', '17:25', 'Present', 8.50, 'On time')
) as d(email, att_date, check_in, check_out, status, work_hours, notes)
join public.users u on u.email = d.email
on conflict (employee_id, date) do nothing;

-- 5. Leaves
insert into public.leaves (employee_id, type, start_date, end_date, days, reason, status, reviewed_by, reviewed_at, admin_note)
select
  (select id from public.users where email = 'priya.sharma@corpflow.com'),
  'Casual', current_date - 10, current_date - 9, 2,
  'Family function out of town.', 'Approved',
  (select id from public.users where email = 'admin@corpflow.com'),
  now() - interval '12 days', 'Approved.';

insert into public.leaves (employee_id, type, start_date, end_date, days, reason, status, reviewed_by, reviewed_at, admin_note)
select
  (select id from public.users where email = 'rohan.verma@corpflow.com'),
  'Annual', current_date + 14, current_date + 16, 3,
  'Planned annual vacation.', 'Pending', null, null, '';

-- 6. Salaries
insert into public.salaries (
  employee_id, month, year, basic_salary, allowances, deductions, status, payment_date, notes, payslip_number, generated_by
)
select
  u.id,
  extract(month from current_date)::int,
  extract(year from current_date)::int,
  u.basic_salary, u.allowances, u.deductions,
  'Processed', current_date, 'Regular monthly payroll',
  'PS-' || to_char(current_date, 'YYYYMM') || '-' || replace(u.employee_id, '-', ''),
  (select id from public.users where email = 'admin@corpflow.com')
from public.users u
where u.role = 'employee'
on conflict (employee_id, year, month) do nothing;

-- 7. Tasks
insert into public.tasks (title, description, assigned_to, project_id, priority, deadline, status, created_by)
select
  'Deploy Apex inventory webhook hotfix',
  'Verify retry queue handling and confirm staging smoke tests pass.',
  (select id from public.users where email = 'priya.sharma@corpflow.com'),
  (select id from public.projects where code = 'PRJ-001'),
  'Urgent', now() + interval '14 hours', 'In Progress',
  (select id from public.users where email = 'admin@corpflow.com');

insert into public.tasks (title, description, assigned_to, project_id, priority, deadline, status, created_by)
select
  'Prepare warehouse API documentation',
  'Document authentication headers and rate limits for Apex engineering.',
  (select id from public.users where email = 'priya.sharma@corpflow.com'),
  (select id from public.projects where code = 'PRJ-001'),
  'Medium', now() + interval '5 days', 'Pending',
  (select id from public.users where email = 'admin@corpflow.com');

insert into public.tasks (title, description, assigned_to, project_id, priority, deadline, status, created_by)
select
  'Review Nova clinic scheduling flow',
  'Gather feedback from two pilot clinics and list UX polish items.',
  (select id from public.users where email = 'rohan.verma@corpflow.com'),
  (select id from public.projects where code = 'PRJ-002'),
  'High', now() + interval '18 hours', 'In Progress',
  (select id from public.users where email = 'admin@corpflow.com');

-- 8. Notifications
insert into public.notifications (recipient_id, type, title, message, related_model, related_id, is_read)
select
  (select id from public.users where email = 'priya.sharma@corpflow.com'),
  'task_assigned', 'New Task Assigned',
  'Arjun Mehta assigned "Deploy Apex inventory webhook hotfix" (Urgent priority).',
  'Task',
  (select id from public.tasks where title = 'Deploy Apex inventory webhook hotfix' limit 1),
  false;

insert into public.notifications (recipient_id, type, title, message, related_model, related_id, is_read)
select
  (select id from public.users where email = 'admin@corpflow.com'),
  'leave_requested', 'New Leave Request',
  'Rohan Verma requested 3 day(s) of Annual leave.',
  'Leave',
  (select id from public.leaves where status = 'Pending' limit 1),
  false;

-- 9. Activity Log
insert into public.activity_logs (actor_id, actor_name, action, module, details)
select
  (select id from public.users where email = 'admin@corpflow.com'),
  'Arjun Mehta', 'Seed Initialized', 'CRM',
  'Loaded initial clients, projects, tasks, and payroll records.';
