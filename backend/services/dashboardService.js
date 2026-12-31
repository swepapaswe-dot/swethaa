const { supabase } = require('../config/supabase');
const { getRecentActivity } = require('./activityService');
const { checkUpcomingDeadlines } = require('./notificationService');
const { mapTask, mapNotification, mapAttendance, mapSalary } = require('./supabaseMapper');

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function countBy(rows, key) {
  return (rows || []).reduce((acc, row) => {
    const k = row[key] || 'Other';
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});
}

async function getAdminDashboardData(userId) {
  await checkUpcomingDeadlines().catch(() => {});

  const today = getTodayDateString();
  const [
    empRes,
    cliRes,
    projRes,
    taskRes,
    leaveRes,
    notifUnreadRes,
    attRes,
    recentActivity,
    upcomingTasksRes,
    recentNotifsRes,
    salaryRes
  ] = await Promise.all([
    supabase.from('users').select('id, department, basic_salary, allowances, deductions').eq('role', 'employee'),
    supabase.from('clients').select('id, status'),
    supabase.from('projects').select('id, status'),
    supabase.from('tasks').select('id, status'),
    supabase.from('leaves').select('id', { count: 'exact', head: true }).eq('status', 'Pending'),
    supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('recipient_id', userId).eq('is_read', false),
    supabase.from('attendance').select('id', { count: 'exact', head: true }).eq('date', today).in('status', ['Present', 'Late', 'Half Day']),
    getRecentActivity(10),
    supabase
      .from('tasks')
      .select('*, assignee:users!tasks_assigned_to_fkey(id, name, employee_id), project:projects(id, name, code)')
      .neq('status', 'Completed')
      .order('deadline', { ascending: true })
      .limit(6),
    supabase
      .from('notifications')
      .select('*')
      .eq('recipient_id', userId)
      .order('created_at', { ascending: false })
      .limit(5),
    supabase.from('salaries').select('year, month, net_salary').order('year', { ascending: false }).order('month', { ascending: false })
  ]);

  const employees = empRes.data || [];
  const clients = cliRes.data || [];
  const projects = projRes.data || [];
  const tasks = taskRes.data || [];

  // Department headcount
  const deptMap = {};
  for (const e of employees) {
    const dept = e.department || 'General';
    if (!deptMap[dept]) deptMap[dept] = { department: dept, count: 0, payroll: 0 };
    deptMap[dept].count += 1;
    deptMap[dept].payroll += Math.max(0, Number(e.basic_salary || 0) + Number(e.allowances || 0) - Number(e.deductions || 0));
  }
  const departments = Object.values(deptMap).sort((a, b) => b.count - a.count);

  // Monthly payroll trend (last 6 months)
  const monthBuckets = new Map();
  for (const s of salaryRes.data || []) {
    const key = `${s.year}-${String(s.month).padStart(2, '0')}`;
    if (!monthBuckets.has(key)) {
      monthBuckets.set(key, {
        year: s.year,
        month: s.month,
        totalNet: 0,
        count: 0
      });
    }
    const b = monthBuckets.get(key);
    b.totalNet += Number(s.net_salary || 0);
    b.count += 1;
  }
  const monthlyPayroll = Array.from(monthBuckets.values())
    .slice(0, 6)
    .reverse()
    .map((m) => ({
      label: `${new Date(m.year, m.month - 1, 1).toLocaleString('en-US', { month: 'short' })} ${m.year}`,
      totalNet: m.totalNet,
      count: m.count
    }));

  return {
    totals: {
      employees: employees.length,
      clients: clients.length,
      projects: projects.length,
      tasks: tasks.length,
      pendingLeaves: leaveRes.count || 0,
      unreadNotifications: notifUnreadRes.count || 0,
      todayPresent: attRes.count || 0
    },
    charts: {
      projectsByStatus: countBy(projects, 'status'),
      tasksByStatus: countBy(tasks, 'status'),
      clientsByStatus: countBy(clients, 'status'),
      departments,
      monthlyPayroll
    },
    recentActivity,
    upcomingTasks: (upcomingTasksRes.data || []).map(mapTask),
    recentNotifications: (recentNotifsRes.data || []).map(mapNotification)
  };
}

async function getEmployeeDashboardData(userId) {
  await checkUpcomingDeadlines(userId).catch(() => {});

  const today = getTodayDateString();
  const [
    myTasksRes,
    allMyTasksRes,
    myClientsRes,
    myLeavesPendingRes,
    todayAttRes,
    latestSalaryRes,
    unreadNotifsRes,
    recentNotifsRes
  ] = await Promise.all([
    supabase
      .from('tasks')
      .select('*, project:projects(id, name, code)')
      .eq('assigned_to', userId)
      .order('deadline', { ascending: true })
      .limit(8),
    supabase.from('tasks').select('id, status').eq('assigned_to', userId),
    supabase.from('clients').select('id', { count: 'exact', head: true }).eq('assigned_to', userId),
    supabase.from('leaves').select('id', { count: 'exact', head: true }).eq('employee_id', userId).eq('status', 'Pending'),
    supabase.from('attendance').select('*').eq('employee_id', userId).eq('date', today).maybeSingle(),
    supabase.from('salaries').select('*').eq('employee_id', userId).order('year', { ascending: false }).order('month', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('recipient_id', userId).eq('is_read', false),
    supabase.from('notifications').select('*').eq('recipient_id', userId).order('created_at', { ascending: false }).limit(5)
  ]);

  const tasksByStatus = countBy(allMyTasksRes.data || [], 'status');
  const totalTasks = (allMyTasksRes.data || []).length;

  return {
    totals: {
      totalTasks,
      pendingTasks: tasksByStatus.Pending || 0,
      inProgressTasks: tasksByStatus['In Progress'] || 0,
      completedTasks: tasksByStatus.Completed || 0,
      assignedClients: myClientsRes.count || 0,
      pendingLeaves: myLeavesPendingRes.count || 0,
      unreadNotifications: unreadNotifsRes.count || 0
    },
    todayAttendance: mapAttendance(todayAttRes.data),
    latestSalary: mapSalary(latestSalaryRes.data),
    charts: {
      tasksByStatus
    },
    myTasks: (myTasksRes.data || []).map(mapTask),
    recentNotifications: (recentNotifsRes.data || []).map(mapNotification)
  };
}

module.exports = {
  getTodayDateString,
  getAdminDashboardData,
  getEmployeeDashboardData
};
