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
const { notifyLeaveDecision, notifyLeaveRequested } = require('../services/notificationService');
const { logActivity } = require('../services/activityService');
const { mapLeave } = require('../services/supabaseMapper');

const router = express.Router();
const ALLOWED_TYPES = ['Annual', 'Sick', 'Casual', 'Unpaid'];
const ALLOWED_STATUSES = ['Pending', 'Approved', 'Rejected'];
const LEAVE_SELECT = '*, employee:users!leaves_employee_id_fkey(id, name, employee_id, department, designation), reviewer:users!leaves_reviewed_by_fkey(id, name)';

router.use(authenticate);

// GET /api/leaves
router.get('/', async (req, res, next) => {
  try {
    const { status, type, employee } = req.query;
    let query = supabase.from('leaves').select(LEAVE_SELECT).order('created_at', { ascending: false });

    if (req.user.role === 'employee') {
      query = query.eq('employee_id', req.user.id);
    } else if (employee && isValidObjectId(employee)) {
      query = query.eq('employee_id', employee);
    }

    if (status && ALLOWED_STATUSES.includes(status)) query = query.eq('status', status);
    if (type && ALLOWED_TYPES.includes(type)) query = query.eq('type', type);

    const { data, error } = await query;
    if (error) return next(error);

    return res.json({ success: true, data: (data || []).map(mapLeave) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/leaves
router.post('/', async (req, res, next) => {
  try {
    const { type, startDate, endDate, reason } = req.body || {};

    if (!ALLOWED_TYPES.includes(type)) return res.status(400).json({ success: false, message: 'Invalid leave type.' });
    if (!isValidDateString(startDate) || !isValidDateString(endDate)) {
      return res.status(400).json({ success: false, message: 'Valid start and end dates are required.' });
    }
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (end < start) return res.status(400).json({ success: false, message: 'End date cannot be earlier than start date.' });
    if (!isNonEmptyString(reason, 1000)) {
      return res.status(400).json({ success: false, message: 'Please provide a reason for your leave request.' });
    }

    const days = Math.max(1, Math.round((end - start) / (24 * 60 * 60 * 1000)) + 1);

    const { data: created, error } = await supabase
      .from('leaves')
      .insert({
        employee_id: req.user.id,
        type,
        start_date: start.toISOString().slice(0, 10),
        end_date: end.toISOString().slice(0, 10),
        days,
        reason: sanitizeString(reason, 1000),
        status: 'Pending'
      })
      .select(LEAVE_SELECT)
      .single();

    if (error) return next(error);

    await notifyLeaveRequested(created, req.user.name);
    await logActivity({
      actor: req.user,
      action: 'Leave Requested',
      module: 'Leave',
      details: `${req.user.name} requested ${days} day(s) of ${type} leave`,
      targetId: created.id
    });

    return res.status(201).json({ success: true, message: 'Leave request submitted successfully.', data: mapLeave(created) });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/leaves/:id/decision (Admin only)
router.patch('/:id/decision', authorize('admin'), validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { status, adminNote } = req.body || {};
    if (!['Approved', 'Rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Decision status must be Approved or Rejected.' });
    }

    const { data: updated, error } = await supabase
      .from('leaves')
      .update({
        status,
        reviewed_by: req.user.id,
        reviewed_at: new Date().toISOString(),
        admin_note: sanitizeString(adminNote, 500)
      })
      .eq('id', req.params.id)
      .select(LEAVE_SELECT)
      .maybeSingle();

    if (error) return next(error);
    if (!updated) return res.status(404).json({ success: false, message: 'Leave request not found.' });

    await notifyLeaveDecision(updated, status, updated.admin_note);
    await logActivity({
      actor: req.user,
      action: `Leave ${status}`,
      module: 'Leave',
      details: `${status} ${updated.type} leave (${updated.days}d) for ${updated.employee?.name || 'Employee'}`,
      targetId: updated.id
    });

    return res.json({ success: true, message: `Leave request ${status.toLowerCase()}.`, data: mapLeave(updated) });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/leaves/:id
router.delete('/:id', validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { data: leave, error: findErr } = await supabase.from('leaves').select('*').eq('id', req.params.id).maybeSingle();
    if (findErr) return next(findErr);
    if (!leave) return res.status(404).json({ success: false, message: 'Leave request not found.' });

    if (req.user.role === 'employee') {
      if (String(leave.employee_id) !== String(req.user.id)) {
        return res.status(403).json({ success: false, message: 'Forbidden: You can only cancel your own leave requests.' });
      }
      if (leave.status !== 'Pending') {
        return res.status(400).json({ success: false, message: 'Only pending leave requests can be cancelled.' });
      }
    }

    const { error: delErr } = await supabase.from('leaves').delete().eq('id', req.params.id);
    if (delErr) return next(delErr);

    return res.json({ success: true, message: 'Leave request deleted.' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
