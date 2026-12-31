const express = require('express');
const { supabase } = require('../config/supabase');
const { authenticate, authorize } = require('../middleware/auth');
const { validateObjectIdParam, isValidObjectId, isDateOnly, sanitizeString } = require('../middleware/validate');
const { logActivity } = require('../services/activityService');
const { getTodayDateString } = require('../services/dashboardService');
const { mapAttendance } = require('../services/supabaseMapper');

const router = express.Router();
const ALLOWED_STATUSES = ['Present', 'Late', 'Half Day', 'Absent', 'On Leave'];
const ATT_SELECT = '*, employee:users!attendance_employee_id_fkey(id, name, employee_id, department, designation)';

function formatTimeHHMM(date = new Date()) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function calcWorkHours(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;
  const [h1, m1] = checkIn.split(':').map(Number);
  const [h2, m2] = checkOut.split(':').map(Number);
  if ([h1, m1, h2, m2].some((n) => Number.isNaN(n))) return 0;
  const diff = h2 * 60 + m2 - (h1 * 60 + m1);
  if (diff <= 0) return 0;
  return Math.round((diff / 60) * 100) / 100;
}

router.use(authenticate);

// GET /api/attendance
router.get('/', async (req, res, next) => {
  try {
    const { employee, date, month, status } = req.query;
    let query = supabase
      .from('attendance')
      .select(ATT_SELECT)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(300);

    if (req.user.role === 'employee') {
      query = query.eq('employee_id', req.user.id);
    } else if (employee && isValidObjectId(employee)) {
      query = query.eq('employee_id', employee);
    }

    if (date && isDateOnly(date)) {
      query = query.eq('date', date);
    } else if (month && /^\d{4}-\d{2}$/.test(month)) {
      const [y, m] = month.split('-').map(Number);
      const start = `${month}-01`;
      const end = new Date(y, m, 0).toISOString().slice(0, 10);
      query = query.gte('date', start).lte('date', end);
    }

    if (status && ALLOWED_STATUSES.includes(status)) {
      query = query.eq('status', status);
    }

    const { data, error } = await query;
    if (error) return next(error);

    return res.json({ success: true, data: (data || []).map(mapAttendance) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/attendance/check-in
router.post('/check-in', async (req, res, next) => {
  try {
    const today = getTodayDateString();
    const { data: existing } = await supabase
      .from('attendance')
      .select('*')
      .eq('employee_id', req.user.id)
      .eq('date', today)
      .maybeSingle();

    if (existing && existing.check_in) {
      return res.status(409).json({ success: false, message: 'You have already checked in today.' });
    }

    const now = new Date();
    const checkIn = formatTimeHHMM(now);
    const isLate = now.getHours() > 9 || (now.getHours() === 9 && now.getMinutes() > 30);

    const { data: record, error } = await supabase
      .from('attendance')
      .upsert(
        {
          employee_id: req.user.id,
          date: today,
          check_in: checkIn,
          status: isLate ? 'Late' : 'Present',
          notes: sanitizeString(req.body?.notes, 400),
          marked_by: req.user.id
        },
        { onConflict: 'employee_id,date' }
      )
      .select(ATT_SELECT)
      .single();

    if (error) return next(error);

    await logActivity({
      actor: req.user,
      action: 'Attendance Check-In',
      module: 'Attendance',
      details: `${req.user.name} checked in at ${checkIn} (${record.status})`,
      targetId: record.id
    });

    return res.status(201).json({ success: true, message: `Checked in at ${checkIn}.`, data: mapAttendance(record) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/attendance/check-out
router.post('/check-out', async (req, res, next) => {
  try {
    const today = getTodayDateString();
    const { data: record, error: findErr } = await supabase
      .from('attendance')
      .select('*')
      .eq('employee_id', req.user.id)
      .eq('date', today)
      .maybeSingle();

    if (findErr) return next(findErr);
    if (!record || !record.check_in) {
      return res.status(400).json({ success: false, message: 'Please check in first before checking out.' });
    }
    if (record.check_out) {
      return res.status(409).json({ success: false, message: 'You have already checked out today.' });
    }

    const checkOut = formatTimeHHMM(new Date());
    const workHours = calcWorkHours(record.check_in, checkOut);

    const { data: updated, error } = await supabase
      .from('attendance')
      .update({ check_out: checkOut, work_hours: workHours })
      .eq('id', record.id)
      .select(ATT_SELECT)
      .single();

    if (error) return next(error);

    await logActivity({
      actor: req.user,
      action: 'Attendance Check-Out',
      module: 'Attendance',
      details: `${req.user.name} checked out at ${checkOut} (${workHours} hrs)`,
      targetId: updated.id
    });

    return res.json({ success: true, message: `Checked out at ${checkOut}. Total: ${workHours} hrs.`, data: mapAttendance(updated) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/attendance (Admin only)
router.post('/', authorize('admin'), async (req, res, next) => {
  try {
    const { employee, date, checkIn, checkOut, status, notes } = req.body || {};

    if (!isValidObjectId(employee)) return res.status(400).json({ success: false, message: 'Valid employee is required.' });
    if (!isDateOnly(date)) return res.status(400).json({ success: false, message: 'Date must be in YYYY-MM-DD format.' });
    if (!ALLOWED_STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Invalid attendance status.' });

    const cleanIn = sanitizeString(checkIn, 10);
    const cleanOut = sanitizeString(checkOut, 10);
    const workHours = calcWorkHours(cleanIn, cleanOut);

    const { data: record, error } = await supabase
      .from('attendance')
      .upsert(
        {
          employee_id: employee,
          date,
          check_in: cleanIn,
          check_out: cleanOut,
          status,
          work_hours: workHours,
          notes: sanitizeString(notes, 400),
          marked_by: req.user.id
        },
        { onConflict: 'employee_id,date' }
      )
      .select(ATT_SELECT)
      .single();

    if (error) return next(error);

    await logActivity({
      actor: req.user,
      action: 'Attendance Marked',
      module: 'Attendance',
      details: `Marked ${record.employee?.name || 'Employee'} as ${status} for ${date}`,
      targetId: record.id
    });

    return res.status(201).json({ success: true, message: 'Attendance saved successfully.', data: mapAttendance(record) });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/attendance/:id (Admin only)
router.delete('/:id', authorize('admin'), validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { data: deleted, error } = await supabase
      .from('attendance')
      .delete()
      .eq('id', req.params.id)
      .select('id')
      .maybeSingle();

    if (error) return next(error);
    if (!deleted) return res.status(404).json({ success: false, message: 'Attendance record not found.' });
    return res.json({ success: true, message: 'Attendance record deleted.' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
