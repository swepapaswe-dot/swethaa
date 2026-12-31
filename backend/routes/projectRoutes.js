const express = require('express');
const { supabase } = require('../config/supabase');
const { authenticate, authorize } = require('../middleware/auth');
const {
  validateObjectIdParam,
  isValidObjectId,
  isNonEmptyString,
  isNonNegativeNumber,
  isValidDateString,
  sanitizeString
} = require('../middleware/validate');
const { logActivity } = require('../services/activityService');
const { mapProject } = require('../services/supabaseMapper');

const router = express.Router();
const ALLOWED_STATUSES = ['Planning', 'In Progress', 'On Hold', 'Completed', 'Cancelled'];
const ALLOWED_PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
const PROJECT_SELECT = '*, client:clients(id, name, company, status, assigned_to), project_employees(employee:users(id, name, employee_id, department))';

router.use(authenticate);

async function generateProjectCode() {
  const { count } = await supabase.from('projects').select('id', { count: 'exact', head: true });
  let seq = (count || 0) + 1;
  while (true) {
    const candidate = `PRJ-${String(seq).padStart(3, '0')}`;
    const { data } = await supabase.from('projects').select('id').eq('code', candidate).maybeSingle();
    if (!data) return candidate;
    seq += 1;
  }
}

// GET /api/projects
router.get('/', async (req, res, next) => {
  try {
    const { search, status, client, priority } = req.query;
    let query = supabase.from('projects').select(PROJECT_SELECT).order('created_at', { ascending: false });

    if (status && ALLOWED_STATUSES.includes(status)) query = query.eq('status', status);
    if (priority && ALLOWED_PRIORITIES.includes(priority)) query = query.eq('priority', priority);
    if (client && isValidObjectId(client)) query = query.eq('client_id', client);

    if (search && search.trim()) {
      const term = search.trim().replace(/[,%]/g, '');
      query = query.or(`name.ilike.%${term}%,code.ilike.%${term}%,description.ilike.%${term}%`);
    }

    const { data: rows, error } = await query;
    if (error) return next(error);

    let filtered = rows || [];
    if (req.user.role === 'employee') {
      filtered = filtered.filter((p) => {
        const isAssigned = (p.project_employees || []).some((pe) => pe.employee?.id === req.user.id);
        const isClientOwner = p.client?.assigned_to === req.user.id;
        return isAssigned || isClientOwner;
      });
    }

    const { data: taskRows } = await supabase.from('tasks').select('project_id, status').not('project_id', 'is', null);
    const taskMap = {};
    for (const t of taskRows || []) {
      if (!taskMap[t.project_id]) taskMap[t.project_id] = { total: 0, completed: 0 };
      taskMap[t.project_id].total += 1;
      if (t.status === 'Completed') taskMap[t.project_id].completed += 1;
    }

    const data = filtered.map((p) =>
      mapProject(
        p,
        (p.project_employees || []).map((pe) => pe.employee).filter(Boolean),
        taskMap[p.id] || { total: 0, completed: 0 }
      )
    );

    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
});

// GET /api/projects/:id
router.get('/:id', validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { data: row, error } = await supabase
      .from('projects')
      .select(PROJECT_SELECT)
      .eq('id', req.params.id)
      .maybeSingle();

    if (error) return next(error);
    if (!row) return res.status(404).json({ success: false, message: 'Project not found.' });

    const emps = (row.project_employees || []).map((pe) => pe.employee).filter(Boolean);
    if (req.user.role === 'employee') {
      const assigned = emps.some((e) => e.id === req.user.id);
      const clientOwner = row.client?.assigned_to === req.user.id;
      if (!assigned && !clientOwner) {
        return res.status(403).json({ success: false, message: 'Forbidden: You do not have access to this project.' });
      }
    }

    return res.json({ success: true, data: mapProject(row, emps) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/projects (Admin only)
router.post('/', authorize('admin'), async (req, res, next) => {
  try {
    const { name, code, client, description, status, priority, startDate, endDate, budget, progress, assignedEmployees } = req.body || {};

    if (!isNonEmptyString(name, 140)) return res.status(400).json({ success: false, message: 'Project name is required.' });
    if (!isValidObjectId(client)) return res.status(400).json({ success: false, message: 'A valid linked client is required.' });
    if (!isValidDateString(startDate)) return res.status(400).json({ success: false, message: 'A valid start date is required.' });
    if (endDate && (!isValidDateString(endDate) || new Date(endDate) < new Date(startDate))) {
      return res.status(400).json({ success: false, message: 'End date cannot be before start date.' });
    }
    if (status && !ALLOWED_STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Invalid project status.' });
    if (priority && !ALLOWED_PRIORITIES.includes(priority)) return res.status(400).json({ success: false, message: 'Invalid priority.' });
    if (budget !== undefined && budget !== '' && !isNonNegativeNumber(budget)) {
      return res.status(400).json({ success: false, message: 'Budget must be a non-negative number.' });
    }

    const projectCode = code && isNonEmptyString(code, 30) ? sanitizeString(code, 30).toUpperCase() : await generateProjectCode();
    const numericProgress = progress !== undefined && progress !== '' ? Math.min(100, Math.max(0, Number(progress))) : 0;

    const { data: created, error } = await supabase
      .from('projects')
      .insert({
        code: projectCode,
        name: sanitizeString(name, 140),
        client_id: client,
        description: sanitizeString(description, 2000),
        status: status || 'Planning',
        priority: priority || 'Medium',
        start_date: new Date(startDate).toISOString().slice(0, 10),
        end_date: endDate ? new Date(endDate).toISOString().slice(0, 10) : null,
        budget: Number(budget) || 0,
        progress: status === 'Completed' ? 100 : numericProgress,
        created_by: req.user.id
      })
      .select()
      .single();

    if (error) return next(error);

    const validEmployees = Array.isArray(assignedEmployees) ? assignedEmployees.filter((id) => isValidObjectId(id)) : [];
    if (validEmployees.length) {
      await supabase
        .from('project_employees')
        .insert(validEmployees.map((empId) => ({ project_id: created.id, employee_id: empId })));
    }

    const { data: full } = await supabase.from('projects').select(PROJECT_SELECT).eq('id', created.id).single();

    await logActivity({
      actor: req.user,
      action: 'Project Created',
      module: 'Projects',
      details: `Created project ${created.code}: ${created.name}`,
      targetId: created.id
    });

    const emps = (full.project_employees || []).map((pe) => pe.employee).filter(Boolean);
    return res.status(201).json({ success: true, message: 'Project created successfully.', data: mapProject(full, emps) });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/projects/:id (Admin only)
router.put('/:id', authorize('admin'), validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { name, client, description, status, priority, startDate, endDate, budget, progress, assignedEmployees } = req.body || {};
    const updates = {};

    if (name !== undefined) {
      if (!isNonEmptyString(name, 140)) return res.status(400).json({ success: false, message: 'Project name is required.' });
      updates.name = sanitizeString(name, 140);
    }
    if (client !== undefined) {
      if (!isValidObjectId(client)) return res.status(400).json({ success: false, message: 'Invalid client ID.' });
      updates.client_id = client;
    }
    if (description !== undefined) updates.description = sanitizeString(description, 2000);
    if (status !== undefined) {
      if (!ALLOWED_STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Invalid project status.' });
      updates.status = status;
    }
    if (priority !== undefined) {
      if (!ALLOWED_PRIORITIES.includes(priority)) return res.status(400).json({ success: false, message: 'Invalid priority.' });
      updates.priority = priority;
    }
    if (startDate !== undefined) {
      if (!isValidDateString(startDate)) return res.status(400).json({ success: false, message: 'Invalid start date.' });
      updates.start_date = new Date(startDate).toISOString().slice(0, 10);
    }
    if (endDate !== undefined) {
      updates.end_date = endDate ? new Date(endDate).toISOString().slice(0, 10) : null;
    }
    if (budget !== undefined && budget !== '') {
      if (!isNonNegativeNumber(budget)) return res.status(400).json({ success: false, message: 'Budget must be non-negative.' });
      updates.budget = Number(budget);
    }
    if (progress !== undefined && progress !== '') {
      const p = Number(progress);
      if (!Number.isFinite(p) || p < 0 || p > 100) return res.status(400).json({ success: false, message: 'Progress must be between 0 and 100.' });
      updates.progress = p;
    }
    if (updates.status === 'Completed') updates.progress = 100;

    if (Object.keys(updates).length) {
      const { error } = await supabase.from('projects').update(updates).eq('id', req.params.id);
      if (error) return next(error);
    }

    if (Array.isArray(assignedEmployees)) {
      await supabase.from('project_employees').delete().eq('project_id', req.params.id);
      const valid = assignedEmployees.filter((id) => isValidObjectId(id));
      if (valid.length) {
        await supabase.from('project_employees').insert(valid.map((empId) => ({ project_id: req.params.id, employee_id: empId })));
      }
    }

    const { data: full, error: fetchErr } = await supabase.from('projects').select(PROJECT_SELECT).eq('id', req.params.id).maybeSingle();
    if (fetchErr) return next(fetchErr);
    if (!full) return res.status(404).json({ success: false, message: 'Project not found.' });

    await logActivity({
      actor: req.user,
      action: 'Project Updated',
      module: 'Projects',
      details: `Updated ${full.code}: ${full.name} (${full.status})`,
      targetId: full.id
    });

    const emps = (full.project_employees || []).map((pe) => pe.employee).filter(Boolean);
    return res.json({ success: true, message: 'Project updated successfully.', data: mapProject(full, emps) });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/projects/:id (Admin only)
router.delete('/:id', authorize('admin'), validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { data: deleted, error } = await supabase
      .from('projects')
      .delete()
      .eq('id', req.params.id)
      .select('id, code, name')
      .maybeSingle();

    if (error) return next(error);
    if (!deleted) return res.status(404).json({ success: false, message: 'Project not found.' });

    await logActivity({
      actor: req.user,
      action: 'Project Deleted',
      module: 'Projects',
      details: `Deleted project ${deleted.code}: ${deleted.name}`,
      targetId: deleted.id
    });

    return res.json({ success: true, message: 'Project deleted successfully.' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
