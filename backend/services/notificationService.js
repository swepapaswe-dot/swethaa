const { supabase } = require('../config/supabase');

async function createNotification({ recipient, type = 'system', title, message, relatedModel = null, relatedId = null, uniqueKey }) {
  if (uniqueKey) {
    const { data: existing } = await supabase
      .from('notifications')
      .select('id')
      .eq('unique_key', uniqueKey)
      .maybeSingle();
    if (existing) return existing;
  }

  const payload = {
    recipient_id: recipient,
    type,
    title,
    message,
    related_model: relatedModel,
    related_id: relatedId,
    is_read: false
  };
  if (uniqueKey) payload.unique_key = uniqueKey;

  const { data, error } = await supabase.from('notifications').insert(payload).select().maybeSingle();
  if (error && error.code !== '23505') {
    throw error;
  }
  return data;
}

async function notifyTaskAssigned(task, assignedByName = 'Admin') {
  const deadlineLabel = new Date(task.deadline).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
  return createNotification({
    recipient: task.assigned_to || task.assignedTo,
    type: 'task_assigned',
    title: 'New Task Assigned',
    message: `${assignedByName} assigned "${task.title}" (${task.priority} priority) due on ${deadlineLabel}.`,
    relatedModel: 'Task',
    relatedId: task.id || task._id
  });
}

async function notifyTaskCompleted(task, employeeName) {
  const { data: admins } = await supabase
    .from('users')
    .select('id')
    .eq('role', 'admin')
    .eq('status', 'Active');

  await Promise.all(
    (admins || []).map((admin) =>
      createNotification({
        recipient: admin.id,
        type: 'task_completed',
        title: 'Task Completed',
        message: `${employeeName} marked "${task.title}" as Completed.`,
        relatedModel: 'Task',
        relatedId: task.id || task._id
      })
    )
  );
}

async function notifyLeaveRequested(leave, employeeName) {
  const { data: admins } = await supabase
    .from('users')
    .select('id')
    .eq('role', 'admin')
    .eq('status', 'Active');

  const start = leave.start_date || leave.startDate;
  const end = leave.end_date || leave.endDate;
  const range = `${new Date(start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${new Date(end).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;

  await Promise.all(
    (admins || []).map((admin) =>
      createNotification({
        recipient: admin.id,
        type: 'leave_requested',
        title: 'New Leave Request',
        message: `${employeeName} requested ${leave.days} day(s) of ${leave.type} leave (${range}).`,
        relatedModel: 'Leave',
        relatedId: leave.id || leave._id
      })
    )
  );
}

async function notifyLeaveDecision(leave, status, adminNote = '') {
  const approved = status === 'Approved';
  const noteText = adminNote ? ` Note: ${adminNote}` : '';
  return createNotification({
    recipient: leave.employee_id || leave.employee,
    type: approved ? 'leave_approved' : 'leave_rejected',
    title: `Leave Request ${status}`,
    message: `Your ${leave.type} leave request for ${leave.days} day(s) has been ${status.toLowerCase()}.${noteText}`,
    relatedModel: 'Leave',
    relatedId: leave.id || leave._id
  });
}

async function checkUpcomingDeadlines(recipientId = null) {
  const now = new Date();
  const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  let query = supabase
    .from('tasks')
    .select('id, title, assigned_to, deadline, priority')
    .neq('status', 'Completed')
    .gte('deadline', now.toISOString())
    .lte('deadline', in24Hours.toISOString());

  if (recipientId) {
    query = query.eq('assigned_to', recipientId);
  }

  const { data: urgentTasks, error } = await query;
  if (error || !urgentTasks) return 0;

  let createdCount = 0;
  for (const task of urgentTasks) {
    const deadlineKey = new Date(task.deadline).toISOString().slice(0, 13);
    const uniqueKey = `deadline24_${task.id}_${task.assigned_to}_${deadlineKey}`;
    const hoursLeft = Math.max(1, Math.round((new Date(task.deadline).getTime() - now.getTime()) / (1000 * 60 * 60)));

    const { data: existing } = await supabase
      .from('notifications')
      .select('id')
      .eq('unique_key', uniqueKey)
      .maybeSingle();

    if (!existing) {
      await createNotification({
        recipient: task.assigned_to,
        type: 'deadline_reminder',
        title: 'Deadline Within 24 Hours',
        message: `Reminder: Task "${task.title}" (${task.priority} priority) is due in about ${hoursLeft} hour(s).`,
        relatedModel: 'Task',
        relatedId: task.id,
        uniqueKey
      });
      createdCount += 1;
    }
  }

  return createdCount;
}

module.exports = {
  createNotification,
  notifyTaskAssigned,
  notifyTaskCompleted,
  notifyLeaveRequested,
  notifyLeaveDecision,
  checkUpcomingDeadlines
};
