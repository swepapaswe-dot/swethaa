require('dotenv').config();

const mongoose = require('mongoose');
const { connectDB } = require('../backend/config/db');
const { hashPassword } = require('../backend/services/authService');
const { calculateNetSalary, buildPayslipNumber } = require('../backend/services/salaryService');
const { checkUpcomingDeadlines } = require('../backend/services/notificationService');

const User = require('../backend/models/User');
const Client = require('../backend/models/Client');
const Project = require('../backend/models/Project');
const Attendance = require('../backend/models/Attendance');
const Leave = require('../backend/models/Leave');
const Salary = require('../backend/models/Salary');
const Task = require('../backend/models/Task');
const Notification = require('../backend/models/Notification');
const ActivityLog = require('../backend/models/ActivityLog');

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

async function seedDatabase({ reset = false, closeConnection = true } = {}) {
  if (mongoose.connection.readyState === 0) {
    await connectDB();
  }

  if (reset) {
    await Promise.all([
      User.deleteMany({}),
      Client.deleteMany({}),
      Project.deleteMany({}),
      Attendance.deleteMany({}),
      Leave.deleteMany({}),
      Salary.deleteMany({}),
      Task.deleteMany({}),
      Notification.deleteMany({}),
      ActivityLog.deleteMany({})
    ]);
    console.log('[Seed] Cleared existing collections.');
  }

  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@corpflow.com').toLowerCase();
  const existingAdmin = await User.findOne({ email: adminEmail });
  if (existingAdmin && !reset) {
    console.log('[Seed] Demo data already exists. Use "npm run seed:reset" to rebuild from scratch.');
    if (closeConnection) await mongoose.disconnect();
    return;
  }

  const adminPwd = process.env.SEED_ADMIN_PASSWORD || 'Admin@123';
  const emp1Pwd = process.env.SEED_EMP1_PASSWORD || 'Employee@123';
  const emp2Pwd = process.env.SEED_EMP2_PASSWORD || 'Employee@123';

  const now = new Date();

  // 1. Users (1 Admin + 2 Employees)
  const [admin, priya, rohan] = await User.create([
    {
      employeeId: 'ADM-001',
      name: process.env.SEED_ADMIN_NAME || 'Arjun Mehta',
      email: adminEmail,
      passwordHash: await hashPassword(adminPwd),
      role: 'admin',
      department: 'Executive Management',
      designation: 'Managing Director',
      phone: '+1 555-0101',
      joiningDate: new Date('2022-01-15'),
      basicSalary: 11000,
      allowances: 2500,
      deductions: 1400,
      status: 'Active'
    },
    {
      employeeId: 'EMP-001',
      name: 'Priya Sharma',
      email: (process.env.SEED_EMP1_EMAIL || 'priya.sharma@corpflow.com').toLowerCase(),
      passwordHash: await hashPassword(emp1Pwd),
      role: 'employee',
      department: 'Engineering',
      designation: 'Senior Full-Stack Developer',
      phone: '+1 555-0142',
      joiningDate: new Date('2023-03-10'),
      basicSalary: 6800,
      allowances: 1200,
      deductions: 650,
      status: 'Active'
    },
    {
      employeeId: 'EMP-002',
      name: 'Rohan Verma',
      email: (process.env.SEED_EMP2_EMAIL || 'rohan.verma@corpflow.com').toLowerCase(),
      passwordHash: await hashPassword(emp2Pwd),
      role: 'employee',
      department: 'Client Delivery',
      designation: 'Product Analyst & CRM Lead',
      phone: '+1 555-0178',
      joiningDate: new Date('2023-08-22'),
      basicSalary: 5600,
      allowances: 950,
      deductions: 520,
      status: 'Active'
    }
  ]);

  // 2. CRM Clients
  const [apex, nova, horizon, zenith] = await Client.create([
    {
      name: 'Sarah Jenkins',
      email: 'sarah.jenkins@apexretail.com',
      phone: '+1 555-2041',
      company: 'Apex Retail Group',
      projectDetails: 'Omni-channel inventory portal with real-time supplier analytics and automated restocking alerts.',
      status: 'Active',
      followUpDate: addDays(now, 4),
      assignedTo: priya._id,
      createdBy: admin._id
    },
    {
      name: 'Daniel Brooks',
      email: 'd.brooks@novahealth.io',
      phone: '+1 555-3189',
      company: 'Nova Health Systems',
      projectDetails: 'Patient scheduling dashboard overhaul with HIPAA-friendly audit trails and SMS reminders.',
      status: 'Active',
      followUpDate: addDays(now, 7),
      assignedTo: rohan._id,
      createdBy: admin._id
    },
    {
      name: 'Elena Morales',
      email: 'elena@horizonlogistics.com',
      phone: '+1 555-4410',
      company: 'Horizon Logistics',
      projectDetails: 'Fleet dispatch tracking MVP and route optimization cost dashboard.',
      status: 'Negotiation',
      followUpDate: addDays(now, 2),
      assignedTo: rohan._id,
      createdBy: admin._id
    },
    {
      name: 'Marcus Chen',
      email: 'mchen@zenithfintech.com',
      phone: '+1 555-5820',
      company: 'Zenith FinTech',
      projectDetails: 'Executive billing automation and quarterly compliance report generator.',
      status: 'Lead',
      followUpDate: addDays(now, 10),
      assignedTo: priya._id,
      createdBy: admin._id
    }
  ]);

  // 3. Projects (linked to clients)
  const [projApex, projNova, projHorizon, projZenith] = await Project.create([
    {
      code: 'PRJ-001',
      name: 'Apex Inventory Portal',
      client: apex._id,
      description: 'Web portal for warehouse stock syncing, vendor PO workflows, and KPI reporting.',
      status: 'In Progress',
      priority: 'High',
      startDate: addDays(now, -35),
      endDate: addDays(now, 28),
      budget: 48000,
      progress: 65,
      assignedEmployees: [priya._id],
      createdBy: admin._id
    },
    {
      code: 'PRJ-002',
      name: 'Nova Patient Scheduler',
      client: nova._id,
      description: 'Modernized booking interface and clinic queue tracker.',
      status: 'In Progress',
      priority: 'Medium',
      startDate: addDays(now, -20),
      endDate: addDays(now, 45),
      budget: 34000,
      progress: 40,
      assignedEmployees: [rohan._id, priya._id],
      createdBy: admin._id
    },
    {
      code: 'PRJ-003',
      name: 'Horizon Dispatch Discovery',
      client: horizon._id,
      description: 'Technical blueprint and interactive prototype for fleet routing.',
      status: 'Planning',
      priority: 'Medium',
      startDate: addDays(now, -5),
      endDate: addDays(now, 25),
      budget: 18500,
      progress: 15,
      assignedEmployees: [rohan._id],
      createdBy: admin._id
    },
    {
      code: 'PRJ-004',
      name: 'Zenith Audit Phase 1',
      client: zenith._id,
      description: 'Completed security & data architecture discovery workshop.',
      status: 'Completed',
      priority: 'Low',
      startDate: addDays(now, -60),
      endDate: addDays(now, -12),
      budget: 12000,
      progress: 100,
      assignedEmployees: [priya._id],
      createdBy: admin._id
    }
  ]);

  // 4. Attendance (last 5 days)
  const attendanceDocs = [];
  for (let offset = 1; offset <= 5; offset += 1) {
    const dayStr = formatYMD(addDays(now, -offset));
    attendanceDocs.push(
      {
        employee: priya._id,
        date: dayStr,
        checkIn: offset === 3 ? '09:42' : '09:05',
        checkOut: '17:45',
        status: offset === 3 ? 'Late' : 'Present',
        workHours: offset === 3 ? 8.05 : 8.67,
        notes: offset === 3 ? 'Traffic delay' : 'On time',
        markedBy: admin._id
      },
      {
        employee: rohan._id,
        date: dayStr,
        checkIn: '08:58',
        checkOut: '17:30',
        status: 'Present',
        workHours: 8.53,
        notes: 'On time',
        markedBy: admin._id
      }
    );
  }
  await Attendance.create(attendanceDocs);

  // 5. Leave Requests
  const [lv1, lv2] = await Leave.create([
    {
      employee: priya._id,
      type: 'Casual',
      startDate: addDays(now, -10),
      endDate: addDays(now, -9),
      days: 2,
      reason: 'Family function out of town.',
      status: 'Approved',
      reviewedBy: admin._id,
      reviewedAt: addDays(now, -12),
      adminNote: 'Approved. Please hand over Apex staging credentials.'
    },
    {
      employee: rohan._id,
      type: 'Annual',
      startDate: addDays(now, 14),
      endDate: addDays(now, 16),
      days: 3,
      reason: 'Planned annual vacation with family.',
      status: 'Pending'
    }
  ]);

  // 6. Salary History (3 months so payroll trend chart looks sharp)
  const salaryDocs = [];
  for (let mOffset = 2; mOffset >= 0; mOffset -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - mOffset, 1);
    const month = d.getMonth() + 1;
    const year = d.getFullYear();
    for (const emp of [priya, rohan]) {
      const bonus = mOffset === 1 ? 300 : 0;
      const allowances = emp.allowances + bonus;
      salaryDocs.push({
        employee: emp._id,
        month,
        year,
        basicSalary: emp.basicSalary,
        allowances,
        deductions: emp.deductions,
        netSalary: calculateNetSalary(emp.basicSalary, allowances, emp.deductions),
        status: mOffset === 0 ? 'Processed' : 'Paid',
        paymentDate: new Date(year, month - 1, 28),
        notes: bonus ? 'Includes Q4 performance bonus' : 'Regular monthly payroll',
        payslipNumber: buildPayslipNumber(emp.employeeId, year, month),
        generatedBy: admin._id
      });
    }
  }
  await Salary.create(salaryDocs);

  // 7. Tasks (including one due within 24 hours for Priya & one for Rohan)
  const in14Hours = new Date(now.getTime() + 14 * 60 * 60 * 1000);
  const in18Hours = new Date(now.getTime() + 18 * 60 * 60 * 1000);

  const [t1, t2, t3, t4, t5] = await Task.create([
    {
      title: 'Deploy Apex inventory webhook hotfix',
      description: 'Verify retry queue handling and confirm staging smoke tests pass.',
      assignedTo: priya._id,
      project: projApex._id,
      priority: 'Urgent',
      deadline: in14Hours,
      status: 'In Progress',
      createdBy: admin._id
    },
    {
      title: 'Prepare warehouse API documentation',
      description: 'Document authentication headers and rate limits for Apex engineering.',
      assignedTo: priya._id,
      project: projApex._id,
      priority: 'Medium',
      deadline: addDays(now, 5),
      status: 'Pending',
      createdBy: admin._id
    },
    {
      title: 'Finalize Zenith architecture summary',
      description: 'Export clean PDF summary for executive handoff.',
      assignedTo: priya._id,
      project: projZenith._id,
      priority: 'Low',
      deadline: addDays(now, -5),
      status: 'Completed',
      completedAt: addDays(now, -6),
      createdBy: admin._id
    },
    {
      title: 'Confirm Horizon follow-up proposal deck',
      description: 'Update timeline slides and pricing tiers before client call.',
      assignedTo: rohan._id,
      project: projHorizon._id,
      priority: 'High',
      deadline: in18Hours,
      status: 'Pending',
      createdBy: admin._id
    },
    {
      title: 'Review Nova clinic scheduling flow',
      description: 'Gather feedback from two pilot clinics and list UX polish items.',
      assignedTo: rohan._id,
      project: projNova._id,
      priority: 'Medium',
      deadline: addDays(now, 6),
      status: 'In Progress',
      createdBy: admin._id
    }
  ]);

  // 8. Notifications (task assigned, leave approved, pending leave alert, plus auto 24h deadlines)
  await Notification.create([
    {
      recipient: priya._id,
      type: 'leave_approved',
      title: 'Leave Request Approved',
      message: 'Your Casual leave request for 2 day(s) has been approved. Note: Approved. Please hand over Apex staging credentials.',
      relatedModel: 'Leave',
      relatedId: lv1._id,
      isRead: false
    },
    {
      recipient: priya._id,
      type: 'task_assigned',
      title: 'New Task Assigned',
      message: `${admin.name} assigned "${t1.title}" (Urgent priority).`,
      relatedModel: 'Task',
      relatedId: t1._id,
      isRead: false
    },
    {
      recipient: rohan._id,
      type: 'task_assigned',
      title: 'New Task Assigned',
      message: `${admin.name} assigned "${t4.title}" (High priority).`,
      relatedModel: 'Task',
      relatedId: t4._id,
      isRead: false
    },
    {
      recipient: admin._id,
      type: 'leave_requested',
      title: 'New Leave Request',
      message: 'Rohan Verma requested 3 day(s) of Annual leave.',
      relatedModel: 'Leave',
      relatedId: lv2._id,
      isRead: false
    },
    {
      recipient: admin._id,
      type: 'task_completed',
      title: 'Task Completed',
      message: `Priya Sharma marked "${t3.title}" as Completed.`,
      relatedModel: 'Task',
      relatedId: t3._id,
      isRead: true,
      readAt: addDays(now, -5)
    }
  ]);

  await checkUpcomingDeadlines();

  // 9. Activity Log
  await ActivityLog.create([
    { actor: admin._id, actorName: admin.name, action: 'Client Created', module: 'CRM', details: 'Added Apex Retail Group & Nova Health Systems' },
    { actor: admin._id, actorName: admin.name, action: 'Project Created', module: 'Projects', details: `Launched ${projApex.code}: ${projApex.name}` },
    { actor: admin._id, actorName: admin.name, action: 'Monthly Payroll Run', module: 'Payroll', details: 'Processed 3 months of payroll records' },
    { actor: admin._id, actorName: admin.name, action: 'Leave Approved', module: 'Leave', details: 'Approved 2 day(s) Casual leave for Priya Sharma' },
    { actor: priya._id, actorName: priya.name, action: 'Task Status Changed', module: 'Tasks', details: `Marked "${t3.title}" as Completed` },
    { actor: rohan._id, actorName: rohan.name, action: 'Leave Requested', module: 'Leave', details: 'Requested 3 day(s) Annual leave' }
  ]);

  console.log('[Seed] CorpFlow demo data seeded successfully!');
  console.log('--------------------------------------------------');
  console.log(`Admin      : ${admin.email} / ${adminPwd}`);
  console.log(`Employee 1 : ${priya.email} / ${emp1Pwd}`);
  console.log(`Employee 2 : ${rohan.email} / ${emp2Pwd}`);
  console.log('--------------------------------------------------');

  if (closeConnection) {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  const reset = process.argv.includes('--reset');
  seedDatabase({ reset }).catch((err) => {
    console.error('[Seed Error]', err.message);
    process.exit(1);
  });
}

module.exports = { seedDatabase };
