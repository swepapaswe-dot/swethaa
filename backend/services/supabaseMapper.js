function mapUser(row) {
  if (!row) return null;
  const basic = Number(row.basic_salary ?? 0);
  const allowances = Number(row.allowances ?? 0);
  const deductions = Number(row.deductions ?? 0);
  const netSalary = row.net_salary !== undefined && row.net_salary !== null
    ? Number(row.net_salary)
    : Math.max(0, basic + allowances - deductions);

  const name = row.name || '';
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => (p[0] || '').toUpperCase())
    .join('') || 'CF';

  return {
    _id: row.id,
    id: row.id,
    employeeId: row.employee_id,
    name,
    email: row.email,
    role: row.role,
    department: row.department,
    designation: row.designation,
    phone: row.phone || '',
    joiningDate: row.joining_date,
    basicSalary: basic,
    allowances,
    deductions,
    netSalary,
    initials,
    status: row.status,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapClient(row) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    company: row.company,
    projectDetails: row.project_details || '',
    status: row.status,
    followUpDate: row.follow_up_date,
    assignedTo: row.assigned_user ? mapUser(row.assigned_user) : row.assigned_to || null,
    createdBy: row.creator ? mapUser(row.creator) : row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapProject(row, assignedEmployees = [], taskStats = null) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    code: row.code,
    name: row.name,
    client: row.client ? mapClient(row.client) : row.client_id,
    description: row.description || '',
    status: row.status,
    priority: row.priority,
    startDate: row.start_date,
    endDate: row.end_date,
    budget: Number(row.budget ?? 0),
    progress: Number(row.progress ?? 0),
    assignedEmployees: assignedEmployees.map(mapUser),
    taskStats: taskStats || { total: 0, completed: 0 },
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapAttendance(row) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    employee: row.employee ? mapUser(row.employee) : row.employee_id,
    date: row.date,
    checkIn: row.check_in || '',
    checkOut: row.check_out || '',
    status: row.status,
    workHours: Number(row.work_hours ?? 0),
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapLeave(row) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    employee: row.employee ? mapUser(row.employee) : row.employee_id,
    type: row.type,
    startDate: row.start_date,
    endDate: row.end_date,
    days: Number(row.days ?? 1),
    reason: row.reason,
    status: row.status,
    reviewedBy: row.reviewer ? mapUser(row.reviewer) : row.reviewed_by,
    reviewedAt: row.reviewed_at,
    adminNote: row.admin_note || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapSalary(row) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    employee: row.employee ? mapUser(row.employee) : row.employee_id,
    month: row.month,
    year: row.year,
    basicSalary: Number(row.basic_salary ?? 0),
    allowances: Number(row.allowances ?? 0),
    deductions: Number(row.deductions ?? 0),
    netSalary: Number(row.net_salary ?? 0),
    status: row.status,
    paymentDate: row.payment_date,
    notes: row.notes || '',
    payslipNumber: row.payslip_number,
    generatedBy: row.generator ? mapUser(row.generator) : row.generated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapTask(row) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    title: row.title,
    description: row.description || '',
    assignedTo: row.assignee ? mapUser(row.assignee) : row.assigned_to,
    project: row.project ? { _id: row.project.id, id: row.project.id, name: row.project.name, code: row.project.code } : null,
    priority: row.priority,
    deadline: row.deadline,
    status: row.status,
    completedAt: row.completed_at,
    createdBy: row.creator ? mapUser(row.creator) : row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapNotification(row) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    recipient: row.recipient_id,
    type: row.type,
    title: row.title,
    message: row.message,
    relatedModel: row.related_model,
    relatedId: row.related_id,
    isRead: Boolean(row.is_read),
    readAt: row.read_at,
    createdAt: row.created_at
  };
}

function mapActivity(row) {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    actor: row.actor_id,
    actorName: row.actor_name,
    action: row.action,
    module: row.module,
    details: row.details || '',
    targetId: row.target_id,
    createdAt: row.created_at
  };
}

module.exports = {
  mapUser,
  mapClient,
  mapProject,
  mapAttendance,
  mapLeave,
  mapSalary,
  mapTask,
  mapNotification,
  mapActivity
};
