const express = require('express');
const { supabase } = require('../config/supabase');
const { authenticate, authorize } = require('../middleware/auth');
const {
  validateObjectIdParam,
  isValidObjectId,
  isNonEmptyString,
  isValidDateString,
  sanitizeString
} = require('../middleware/validate');
const {
  notifyTaskAssigned,
  notifyTaskCompleted,
  checkUpcomingDeadlines
} = require('../services/notificationService');
const { logActivity } = require('../services/activityService');
const { mapTask } = require('../services/supabaseMapper');

const router = express.Router();
const ALLOWED_STATUSES = ['Pending', 'In Progress', 'Completed'];
const ALLOWED_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
const TASK_SELECT = '*, assignee:users!tasks_assigned_to_fkey(id, name, employee_id, email, department), project:projects(id, name, code), creator:users!tasks_created_by_fkey(id, name)';

router.use(authenticate);

// GET /api/tasks
router.get('/', async (req, res, next) => {
  try {
    const { search, status, priority, assignedTo, project } = req.query;
    let query = supabase
      .from('tasks')
      .select(TASK_SELECT)
      .order('deadline', { ascending: true })
      .order('created_at', { ascending: false });

    if (req.user.role === 'employee') {
      query = query.eq('assigned_to', req.user.id);
    } else if (assignedTo && isValidObjectId(assignedTo)) {
      query = query.eq('assigned_to', assignedTo);
    }

    if (status && ALLOWED_STATUSES.includes(status)) query = query.eq('status', status);
    if (priority && ALLOWED_PRIORITIES.includes(priority)) query = query.eq('priority', priority);
    if (project && isValidObjectId(project)) query = query.eq('project_id', project);

    if (search && search.trim()) {
      const term = search.trim().replace(/[,%]/g, '');
      query = query.or(`title.ilike.%${term}%,description.ilike.%${term}%`);
    }

    const { data, error } = await query;
    if (error) return next(error);

    return res.json({ success: true, data: (data || []).map(mapTask) });
  } catch (err) {
    return next(err);
  }
});

// GET /api/tasks/:id
router.get('/:id', validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { data: row, error } = await supabase.from('tasks').select(TASK_SELECT).eq('id', req.params.id).maybeSingle();
    if (error) return next(error);
    if (!row) return res.status(404).json({ success: false, message: 'Task not found.' });

    if (req.user.role === 'employee' && String(row.assigned_to) !== String(req.user.id)) {
      return res.status(403).json({ success: false, message: 'Forbidden: You can only view your own tasks.' });
    }

    return res.json({ success: true, data: mapTask(row) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/tasks (Admin only)
router.post('/', authorize('admin'), async (req, res, next) => {
  try {
    const { title, description, assignedTo, project, priority, deadline, status } = req.body || {};

    if (!isNonEmptyString(title, 160)) return res.status(400).json({ success: false, message: 'Task title is required.' });
    if (!isValidObjectId(assignedTo)) return res.status(400).json({ success: false, message: 'Please assign this task to a valid employee.' });
    if (!isValidDateString(deadline)) return res.status(400).json({ success: false, message: 'A valid deadline is required.' });
    if (priority && !ALLOWED_PRIORITIES.includes(priority)) return res.status(400).json({ success: false, message: 'Invalid task priority.' });
    if (status && !ALLOWED_STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Invalid task status.' });

    let validProject = null;
    if (project) {
      if (!isValidObjectId(project)) return res.status(400).json({ success: false, message: 'Invalid project ID.' });
      validProject = project;
    }

    const { data: created, error } = await supabase
      .from('tasks')
      .insert({
        title: sanitizeString(title, 160),
        description: sanitizeString(description, 2000),
        assigned_to: assignedTo,
        project_id: validProject,
        priority: priority || 'Medium',
        deadline: new Date(deadline).toISOString(),
        status: status || 'Pending',
        completed_at: status === 'Completed' ? new Date().toISOString() : null,
        created_by: req.user.id
      })
      .select(TASK_SELECT)
      .single();

    if (error) return next(error);

    await notifyTaskAssigned(created, req.user.name);
    await checkUpcomingDeadlines(created.assigned_to);

    await logActivity({
      actor: req.user,
      action: 'Task Assigned',
      module: 'Tasks',
      details: `Assigned "${created.title}" to ${created.assignee?.name || 'Employee'} (${created.priority})`,
      targetId: created.id
    });

    return res.status(201).json({ success: true, message: 'Task created and employee notified.', data: mapTask(created) });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/tasks/:id (Admin only)
router.put('/:id', authorize('admin'), validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { data: existing, error: findErr } = await supabase.from('tasks').select('*').eq('id', req.params.id).maybeSingle();
    if (findErr) return next(findErr);
    if (!existing) return res.status(404).json({ success: false, message: 'Task not found.' });

    const { title, description, assignedTo, project, priority, deadline, status } = req.body || {};
    const updates = {};

    if (title !== undefined) {
      if (!isNonEmptyString(title, 160)) return res.status(400).json({ success: false, message: 'Task title is required.' });
      updates.title = sanitizeString(title, 160);
    }
    if (description !== undefined) updates.description = sanitizeString(description, 2000);
    if (assignedTo !== undefined) {
      if (!isValidObjectId(assignedTo)) return res.status(400).json({ success: false, message: 'Invalid assignee ID.' });
      updates.assigned_to = assignedTo;
    }
    if (project !== undefined) {
      if (!project) {
        updates.project_id = null;
      } else {
        if (!isValidObjectId(project)) return res.status(400).json({ success: false, message: 'Invalid project ID.' });
        updates.project_id = project;
      }
    }
    if (priority !== undefined) {
      if (!ALLOWED_PRIORITIES.includes(priority)) return res.status(400).json({ success: false, message: 'Invalid priority.' });
      updates.priority = priority;
    }
    if (deadline !== undefined) {
      if (!isValidDateString(deadline)) return res.status(400).json({ success: false, message: 'Invalid deadline.' });
      updates.deadline = new Date(deadline).toISOString();
    }
    if (status !== undefined) {
      if (!ALLOWED_STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Invalid status.' });
      updates.status = status;
      updates.completed_at = status === 'Completed' ? new Date().toISOString() : null;
    }

    const { data: updated, error } = await supabase
      .from('tasks')
      .update(updates)
      .eq('id', req.params.id)
      .select(TASK_SELECT)
      .single();

    if (error) return next(error);

    if (String(updated.assigned_to) !== String(existing.assigned_to)) {
      await notifyTaskAssigned(updated, req.user.name);
    }
    await checkUpcomingDeadlines(updated.assigned_to);

    await logActivity({
      actor: req.user,
      action: 'Task Updated',
      module: 'Tasks',
      details: `Updated "${updated.title}" (${updated.status})`,
      targetId: updated.id
    });

    return res.json({ success: true, message: 'Task updated successfully.', data: mapTask(updated) });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/tasks/:id/status
router.patch('/:id/status', validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { status } = req.body || {};
    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Status must be Pending, In Progress, or Completed.' });
    }

    const { data: existing, error: findErr } = await supabase.from('tasks').select('*').eq('id', req.params.id).maybeSingle();
    if (findErr) return next(findErr);
    if (!existing) return res.status(404).json({ success: false, message: 'Task not found.' });

    if (req.user.role === 'employee' && String(existing.assigned_to) !== String(req.user.id)) {
      return res.status(403).json({ success: false, message: 'Forbidden: You can only update status of your own tasks.' });
    }

    const { data: updated, error } = await supabase
      .from('tasks')
      .update({
        status,
        completed_at: status === 'Completed' ? new Date().toISOString() : null
      })
      .eq('id', req.params.id)
      .select(TASK_SELECT)
      .single();

    if (error) return next(error);

    if (status === 'Completed' && existing.status !== 'Completed' && req.user.role === 'employee') {
      await notifyTaskCompleted(updated, req.user.name);
    }

    await logActivity({
      actor: req.user,
      action: 'Task Status Changed',
      module: 'Tasks',
      details: `Changed "${updated.title}" from ${existing.status} to ${status}`,
      targetId: updated.id
    });

    return res.json({ success: true, message: `Task marked as ${status}.`, data: mapTask(updated) });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/tasks/:id (Admin only)
router.delete('/:id', authorize('admin'), validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { data: deleted, error } = await supabase
      .from('tasks')
      .delete()
      .eq('id', req.params.id)
      .select('id, title')
      .maybeSingle();

    if (error) return next(error);
    if (!deleted) return res.status(404).json({ success: false, message: 'Task not found.' });

    await logActivity({
      actor: req.user,
      action: 'Task Deleted',
      module: 'Tasks',
      details: `Deleted task "${deleted.title}"`,
      targetId: deleted.id
    });

    return res.json({ success: true, message: 'Task deleted successfully.' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
