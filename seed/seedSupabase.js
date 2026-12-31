require('dotenv').config();

const { supabase } = require('../backend/config/supabase');
const { hashPassword } = require('../backend/services/authService');
const { calculateNetSalary, buildPayslipNumber } = require('../backend/services/salaryService');

function formatYMD(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(base, days) {
  const d = new Date(base.getTime());
  d.setDate(d.getDate() + days);
  return d;
}

async function run() {
  if (!supabase) {
    throw new Error('Supabase client is not configured. Check SUPABASE_URL and SUPABASE_ANON_KEY in .env');
  }

  const now = new Date();
  const adminPwd = process.env.SEED_ADMIN_PASSWORD || 'Admin@123';
  const emp1Pwd = process.env.SEED_EMP1_PASSWORD || 'Employee@123';
  const emp2Pwd = process.env.SEED_EMP2_PASSWORD || 'Employee@123';

  // 1. Users
  const { error: usersErr } = await supabase.from('users').upsert(
    [
      {
        employee_id: 'ADM-001',
        name: 'Arjun Mehta',
        email: 'admin@corpflow.com',
        password_hash: await hashPassword(adminPwd),
        role: 'admin',
        department: 'Executive Management',
        designation: 'Managing Director',
        phone: '+1 555-0101',
        joining_date: '2022-01-15',
        basic_salary: 11000,
        allowances: 2500,
        deductions: 1400,
        status: 'Active'
      },
      {
        employee_id: 'EMP-001',
        name: 'Priya Sharma',
        email: 'priya.sharma@corpflow.com',
        password_hash: await hashPassword(emp1Pwd),
        role: 'employee',
        department: 'Engineering',
        designation: 'Senior Full-Stack Developer',
        phone: '+1 555-0142',
        joining_date: '2023-03-10',
        basic_salary: 6800,
        allowances: 1200,
        deductions: 650,
        status: 'Active'
      },
      {
        employee_id: 'EMP-002',
        name: 'Rohan Verma',
        email: 'rohan.verma@corpflow.com',
        password_hash: await hashPassword(emp2Pwd),
        role: 'employee',
        department: 'Client Delivery',
        designation: 'Product Analyst & CRM Lead',
        phone: '+1 555-0178',
        joining_date: '2023-08-22',
        basic_salary: 5600,
        allowances: 950,
        deductions: 520,
        status: 'Active'
      }
    ],
    { onConflict: 'email', ignoreDuplicates: true }
  );
  if (usersErr) throw usersErr;

  const { data: users, error: fetchUsersErr } = await supabase.from('users').select('id, email, employee_id, basic_salary, allowances, deductions');
  if (fetchUsersErr) throw fetchUsersErr;

  const byEmail = Object.fromEntries(users.map((u) => [u.email, u]));
  const admin = byEmail['admin@corpflow.com'];
  const priya = byEmail['priya.sharma@corpflow.com'];
  const rohan = byEmail['rohan.verma@corpflow.com'];

  // 2. Clients
  const { data: existingClients } = await supabase.from('clients').select('id, email');
  if (!existingClients || existingClients.length === 0) {
    const { error: cliErr } = await supabase.from('clients').insert([
      {
        name: 'Sarah Jenkins',
        email: 'sarah.jenkins@apexretail.com',
        phone: '+1 555-2041',
        company: 'Apex Retail Group',
        project_details: 'Omni-channel inventory portal with real-time supplier analytics.',
        status: 'Active',
        follow_up_date: formatYMD(addDays(now, 4)),
        assigned_to: priya.id,
        created_by: admin.id
      },
      {
        name: 'Daniel Brooks',
        email: 'd.brooks@novahealth.io',
        phone: '+1 555-3189',
        company: 'Nova Health Systems',
        project_details: 'Patient scheduling dashboard overhaul with audit trails.',
        status: 'Active',
        follow_up_date: formatYMD(addDays(now, 7)),
        assigned_to: rohan.id,
        created_by: admin.id
      },
      {
        name: 'Elena Morales',
        email: 'elena@horizonlogistics.com',
        phone: '+1 555-4410',
        company: 'Horizon Logistics',
        project_details: 'Fleet dispatch tracking MVP and route optimization dashboard.',
        status: 'Negotiation',
        follow_up_date: formatYMD(addDays(now, 2)),
        assigned_to: rohan.id,
        created_by: admin.id
      }
    ]);
    if (cliErr) throw cliErr;
  }

  const { data: clients } = await supabase.from('clients').select('id, email');
  const clientByEmail = Object.fromEntries((clients || []).map((c) => [c.email, c]));

  // 3. Projects
  const { error: projErr } = await supabase.from('projects').upsert(
    [
      {
        code: 'PRJ-001',
        name: 'Apex Inventory Portal',
        client_id: clientByEmail['sarah.jenkins@apexretail.com'].id,
        description: 'Web portal for warehouse stock syncing and KPI reporting.',
        status: 'In Progress',
        priority: 'High',
        start_date: formatYMD(addDays(now, -35)),
        end_date: formatYMD(addDays(now, 28)),
        budget: 48000,
        progress: 65,
        created_by: admin.id
      },
      {
        code: 'PRJ-002',
        name: 'Nova Patient Scheduler',
        client_id: clientByEmail['d.brooks@novahealth.io'].id,
        description: 'Modernized booking interface and clinic queue tracker.',
        status: 'In Progress',
        priority: 'Medium',
        start_date: formatYMD(addDays(now, -20)),
        end_date: formatYMD(addDays(now, 45)),
        budget: 34000,
        progress: 40,
        created_by: admin.id
      }
    ],
    { onConflict: 'code', ignoreDuplicates: true }
  );
  if (projErr) throw projErr;

  const { data: projects } = await supabase.from('projects').select('id, code');
  const projByCode = Object.fromEntries((projects || []).map((p) => [p.code, p]));

  await supabase.from('project_employees').upsert(
    [
      { project_id: projByCode['PRJ-001'].id, employee_id: priya.id },
      { project_id: projByCode['PRJ-002'].id, employee_id: rohan.id },
      { project_id: projByCode['PRJ-002'].id, employee_id: priya.id }
    ],
    { onConflict: 'project_id,employee_id', ignoreDuplicates: true }
  );

  // 4. Attendance
  await supabase.from('attendance').upsert(
    [
      { employee_id: priya.id, date: formatYMD(addDays(now, -1)), check_in: '09:05', check_out: '17:45', status: 'Present', work_hours: 8.67, notes: 'On time', marked_by: admin.id },
      { employee_id: rohan.id, date: formatYMD(addDays(now, -1)), check_in: '08:58', check_out: '17:30', status: 'Present', work_hours: 8.53, notes: 'On time', marked_by: admin.id },
      { employee_id: priya.id, date: formatYMD(addDays(now, -2)), check_in: '09:42', check_out: '17:45', status: 'Late', work_hours: 8.05, notes: 'Traffic delay', marked_by: admin.id },
      { employee_id: rohan.id, date: formatYMD(addDays(now, -2)), check_in: '09:00', check_out: '17:35', status: 'Present', work_hours: 8.58, notes: 'On time', marked_by: admin.id }
    ],
    { onConflict: 'employee_id,date', ignoreDuplicates: true }
  );

  // 5. Leaves
  const { data: existingLeaves } = await supabase.from('leaves').select('id');
  if (!existingLeaves || existingLeaves.length === 0) {
    await supabase.from('leaves').insert([
      {
        employee_id: priya.id,
        type: 'Casual',
        start_date: formatYMD(addDays(now, -10)),
        end_date: formatYMD(addDays(now, -9)),
        days: 2,
        reason: 'Family function out of town.',
        status: 'Approved',
        reviewed_by: admin.id,
        reviewed_at: addDays(now, -12).toISOString(),
        admin_note: 'Approved.'
      },
      {
        employee_id: rohan.id,
        type: 'Annual',
        start_date: formatYMD(addDays(now, 14)),
        end_date: formatYMD(addDays(now, 16)),
        days: 3,
        reason: 'Planned annual vacation.',
        status: 'Pending'
      }
    ]);
  }

  // 6. Salaries
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  await supabase.from('salaries').upsert(
    [priya, rohan].map((emp) => ({
      employee_id: emp.id,
      month,
      year,
      basic_salary: emp.basic_salary,
      allowances: emp.allowances,
      deductions: emp.deductions,
      status: 'Processed',
      payment_date: formatYMD(now),
      notes: 'Regular monthly payroll',
      payslip_number: buildPayslipNumber(emp.employee_id, year, month),
      generated_by: admin.id
    })),
    { onConflict: 'employee_id,year,month', ignoreDuplicates: true }
  );

  // 7. Tasks
  const { data: existingTasks } = await supabase.from('tasks').select('id');
  if (!existingTasks || existingTasks.length === 0) {
    await supabase.from('tasks').insert([
      {
        title: 'Deploy Apex inventory webhook hotfix',
        description: 'Verify retry queue handling and confirm staging smoke tests pass.',
        assigned_to: priya.id,
        project_id: projByCode['PRJ-001'].id,
        priority: 'Urgent',
        deadline: new Date(now.getTime() + 14 * 60 * 60 * 1000).toISOString(),
        status: 'In Progress',
        created_by: admin.id
      },
      {
        title: 'Prepare warehouse API documentation',
        description: 'Document authentication headers and rate limits for Apex engineering.',
        assigned_to: priya.id,
        project_id: projByCode['PRJ-001'].id,
        priority: 'Medium',
        deadline: addDays(now, 5).toISOString(),
        status: 'Pending',
        created_by: admin.id
      },
      {
        title: 'Review Nova clinic scheduling flow',
        description: 'Gather feedback from two pilot clinics and list UX polish items.',
        assigned_to: rohan.id,
        project_id: projByCode['PRJ-002'].id,
        priority: 'High',
        deadline: new Date(now.getTime() + 18 * 60 * 60 * 1000).toISOString(),
        status: 'In Progress',
        created_by: admin.id
      }
    ]);
  }

  // 8. Notifications & Activity
  const { data: existingNotifs } = await supabase.from('notifications').select('id');
  if (!existingNotifs || existingNotifs.length === 0) {
    await supabase.from('notifications').insert([
      {
        recipient_id: priya.id,
        type: 'task_assigned',
        title: 'New Task Assigned',
        message: 'Arjun Mehta assigned "Deploy Apex inventory webhook hotfix" (Urgent priority).',
        is_read: false
      },
      {
        recipient_id: admin.id,
        type: 'leave_requested',
        title: 'New Leave Request',
        message: 'Rohan Verma requested 3 day(s) of Annual leave.',
        is_read: false
      }
    ]);
  }

  await supabase.from('activity_logs').insert({
    actor_id: admin.id,
    actor_name: 'Arjun Mehta',
    action: 'Seed Initialized',
    module: 'CRM',
    details: 'Seeded initial users, clients, projects, tasks, and payroll into Supabase.'
  });

  console.log('Supabase seeded successfully!');
}

run().catch((err) => {
  console.error('Supabase seed failed:', err);
  process.exit(1);
});
