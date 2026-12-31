const express = require('express');
const { supabase } = require('../config/supabase');
const { authenticate, authorize } = require('../middleware/auth');
const {
  validateObjectIdParam,
  isValidObjectId,
  isValidEmail,
  isNonEmptyString,
  isValidDateString,
  sanitizeString
} = require('../middleware/validate');
const { logActivity } = require('../services/activityService');
const { mapClient } = require('../services/supabaseMapper');

const router = express.Router();
const ALLOWED_STATUSES = ['Lead', 'Negotiation', 'Active', 'Completed', 'Inactive'];
const CLIENT_SELECT = '*, assigned_user:users!clients_assigned_to_fkey(id, name, email, employee_id, department)';

router.use(authenticate);

// GET /api/clients
router.get('/', async (req, res, next) => {
  try {
    const { search, status, assignedTo } = req.query;
    let query = supabase.from('clients').select(CLIENT_SELECT).order('created_at', { ascending: false });

    if (req.user.role === 'employee') {
      query = query.eq('assigned_to', req.user.id);
    } else if (assignedTo && isValidObjectId(assignedTo)) {
      query = query.eq('assigned_to', assignedTo);
    }

    if (status && ALLOWED_STATUSES.includes(status)) {
      query = query.eq('status', status);
    }

    if (search && search.trim()) {
      const term = search.trim().replace(/[,%]/g, '');
      query = query.or(`name.ilike.%${term}%,email.ilike.%${term}%,company.ilike.%${term}%,phone.ilike.%${term}%,project_details.ilike.%${term}%`);
    }

    const { data, error } = await query;
    if (error) return next(error);

    return res.json({ success: true, data: (data || []).map(mapClient) });
  } catch (err) {
    return next(err);
  }
});

// GET /api/clients/:id
router.get('/:id', validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { data: row, error } = await supabase
      .from('clients')
      .select(CLIENT_SELECT)
      .eq('id', req.params.id)
      .maybeSingle();

    if (error) return next(error);
    if (!row) {
      return res.status(404).json({ success: false, message: 'Client not found.' });
    }

    if (req.user.role === 'employee' && String(row.assigned_to || '') !== String(req.user.id)) {
      return res.status(403).json({ success: false, message: 'Forbidden: You can only view clients assigned to you.' });
    }

    const { data: projects } = await supabase
      .from('projects')
      .select('id, code, name, status, progress, end_date')
      .eq('client_id', row.id);

    return res.json({ success: true, data: { ...mapClient(row), projects: projects || [] } });
  } catch (err) {
    return next(err);
  }
});

// POST /api/clients (Admin only)
router.post('/', authorize('admin'), async (req, res, next) => {
  try {
    const { name, email, phone, company, projectDetails, status, followUpDate, assignedTo } = req.body || {};

    if (!isNonEmptyString(name, 100)) return res.status(400).json({ success: false, message: 'Client name is required.' });
    if (!isValidEmail(email)) return res.status(400).json({ success: false, message: 'A valid client email is required.' });
    if (!isNonEmptyString(phone, 30)) return res.status(400).json({ success: false, message: 'Client phone number is required.' });
    if (!isNonEmptyString(company, 120)) return res.status(400).json({ success: false, message: 'Company name is required.' });
    if (status && !ALLOWED_STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Invalid client status.' });

    let validAssignee = null;
    if (assignedTo) {
      if (!isValidObjectId(assignedTo)) return res.status(400).json({ success: false, message: 'Invalid assigned employee ID.' });
      validAssignee = assignedTo;
    }

    const { data: created, error } = await supabase
      .from('clients')
      .insert({
        name: sanitizeString(name, 100),
        email: sanitizeString(email, 120).toLowerCase(),
        phone: sanitizeString(phone, 30),
        company: sanitizeString(company, 120),
        project_details: sanitizeString(projectDetails, 2000),
        status: status || 'Lead',
        follow_up_date: followUpDate && isValidDateString(followUpDate) ? new Date(followUpDate).toISOString().slice(0, 10) : null,
        assigned_to: validAssignee,
        created_by: req.user.id
      })
      .select(CLIENT_SELECT)
      .single();

    if (error) return next(error);

    await logActivity({
      actor: req.user,
      action: 'Client Created',
      module: 'CRM',
      details: `Added client ${created.name} (${created.company})`,
      targetId: created.id
    });

    return res.status(201).json({ success: true, message: 'Client created successfully.', data: mapClient(created) });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/clients/:id (Admin only)
router.put('/:id', authorize('admin'), validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { name, email, phone, company, projectDetails, status, followUpDate, assignedTo } = req.body || {};
    const updates = {};

    if (name !== undefined) {
      if (!isNonEmptyString(name, 100)) return res.status(400).json({ success: false, message: 'Client name is required.' });
      updates.name = sanitizeString(name, 100);
    }
    if (email !== undefined) {
      if (!isValidEmail(email)) return res.status(400).json({ success: false, message: 'Valid client email is required.' });
      updates.email = sanitizeString(email, 120).toLowerCase();
    }
    if (phone !== undefined) {
      if (!isNonEmptyString(phone, 30)) return res.status(400).json({ success: false, message: 'Client phone is required.' });
      updates.phone = sanitizeString(phone, 30);
    }
    if (company !== undefined) {
      if (!isNonEmptyString(company, 120)) return res.status(400).json({ success: false, message: 'Company name is required.' });
      updates.company = sanitizeString(company, 120);
    }
    if (projectDetails !== undefined) updates.project_details = sanitizeString(projectDetails, 2000);
    if (status !== undefined) {
      if (!ALLOWED_STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Invalid client status.' });
      updates.status = status;
    }
    if (followUpDate !== undefined) {
      updates.follow_up_date = followUpDate && isValidDateString(followUpDate) ? new Date(followUpDate).toISOString().slice(0, 10) : null;
    }
    if (assignedTo !== undefined) {
      if (!assignedTo) {
        updates.assigned_to = null;
      } else {
        if (!isValidObjectId(assignedTo)) return res.status(400).json({ success: false, message: 'Invalid employee ID.' });
        updates.assigned_to = assignedTo;
      }
    }

    const { data: updated, error } = await supabase
      .from('clients')
      .update(updates)
      .eq('id', req.params.id)
      .select(CLIENT_SELECT)
      .maybeSingle();

    if (error) return next(error);
    if (!updated) return res.status(404).json({ success: false, message: 'Client not found.' });

    await logActivity({
      actor: req.user,
      action: 'Client Updated',
      module: 'CRM',
      details: `Updated client ${updated.name} (${updated.status})`,
      targetId: updated.id
    });

    return res.json({ success: true, message: 'Client updated successfully.', data: mapClient(updated) });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/clients/:id (Admin only)
router.delete('/:id', authorize('admin'), validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { count } = await supabase
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .eq('client_id', req.params.id);

    if (count > 0) {
      return res.status(409).json({
        success: false,
        message: `Cannot delete client with ${count} linked project(s). Remove or reassign those projects first.`
      });
    }

    const { data: deleted, error } = await supabase
      .from('clients')
      .delete()
      .eq('id', req.params.id)
      .select('id, name, company')
      .maybeSingle();

    if (error) return next(error);
    if (!deleted) return res.status(404).json({ success: false, message: 'Client not found.' });

    await logActivity({
      actor: req.user,
      action: 'Client Deleted',
      module: 'CRM',
      details: `Deleted client ${deleted.name} (${deleted.company})`,
      targetId: deleted.id
    });

    return res.json({ success: true, message: 'Client deleted successfully.' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
