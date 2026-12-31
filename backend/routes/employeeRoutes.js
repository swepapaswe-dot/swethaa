const express = require('express');
const { supabase } = require('../config/supabase');
const { authenticate, authorize } = require('../middleware/auth');
const {
  validateObjectIdParam,
  isValidEmail,
  isNonEmptyString,
  isNonNegativeNumber,
  isValidDateString,
  sanitizeString
} = require('../middleware/validate');
const { hashPassword } = require('../services/authService');
const { logActivity } = require('../services/activityService');
const { mapUser } = require('../services/supabaseMapper');

const router = express.Router();
const ALLOWED_STATUSES = ['Active', 'On Leave', 'Inactive'];

router.use(authenticate);

async function generateEmployeeId() {
  const { count } = await supabase.from('users').select('id', { count: 'exact', head: true }).eq('role', 'employee');
  let seq = (count || 0) + 1;
  while (true) {
    const candidate = `EMP-${String(seq).padStart(3, '0')}`;
    const { data } = await supabase.from('users').select('id').eq('employee_id', candidate).maybeSingle();
    if (!data) return candidate;
    seq += 1;
  }
}

// GET /api/employees
router.get('/', async (req, res, next) => {
  try {
    if (req.user.role === 'employee') {
      return res.json({ success: true, data: [req.user] });
    }

    const { search, department, status, role } = req.query;
    let query = supabase
      .from('users')
      .select('*')
      .eq('role', role && ['admin', 'employee'].includes(role) ? role : 'employee')
      .order('created_at', { ascending: false });

    if (department && department.trim()) query = query.eq('department', department.trim());
    if (status && ALLOWED_STATUSES.includes(status)) query = query.eq('status', status);

    if (search && search.trim()) {
      const term = search.trim().replace(/[,%]/g, '');
      query = query.or(`name.ilike.%${term}%,email.ilike.%${term}%,employee_id.ilike.%${term}%,department.ilike.%${term}%,designation.ilike.%${term}%`);
    }

    const { data, error } = await query;
    if (error) return next(error);

    return res.json({ success: true, data: (data || []).map(mapUser) });
  } catch (err) {
    return next(err);
  }
});

// GET /api/employees/departments
router.get('/departments', authorize('admin'), async (_req, res, next) => {
  try {
    const { data, error } = await supabase.from('users').select('department').eq('role', 'employee');
    if (error) return next(error);
    const depts = [...new Set((data || []).map((r) => r.department).filter(Boolean))].sort();
    return res.json({ success: true, data: depts });
  } catch (err) {
    return next(err);
  }
});

// GET /api/employees/:id
router.get('/:id', validateObjectIdParam('id'), async (req, res, next) => {
  try {
    if (req.user.role === 'employee' && String(req.user.id) !== String(req.params.id)) {
      return res.status(403).json({ success: false, message: 'Forbidden: You can only view your own profile.' });
    }
    const { data: row, error } = await supabase.from('users').select('*').eq('id', req.params.id).maybeSingle();
    if (error) return next(error);
    if (!row) return res.status(404).json({ success: false, message: 'Employee not found.' });
    return res.json({ success: true, data: mapUser(row) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/employees (Admin only)
router.post('/', authorize('admin'), async (req, res, next) => {
  try {
    const { employeeId, name, email, password, department, designation, phone, joiningDate, basicSalary, allowances, deductions, status } = req.body || {};

    if (!isNonEmptyString(name, 100)) return res.status(400).json({ success: false, message: 'Employee name is required.' });
    if (!isValidEmail(email)) return res.status(400).json({ success: false, message: 'A valid email address is required.' });
    if (!isNonEmptyString(password, 128) || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password is required (minimum 6 characters).' });
    }
    if (!isNonEmptyString(department, 80)) return res.status(400).json({ success: false, message: 'Department is required.' });
    if (!isNonEmptyString(designation, 80)) return res.status(400).json({ success: false, message: 'Designation is required.' });
    if (!isNonNegativeNumber(basicSalary)) return res.status(400).json({ success: false, message: 'Basic salary must be a non-negative number.' });
    if (allowances !== undefined && allowances !== '' && !isNonNegativeNumber(allowances)) {
      return res.status(400).json({ success: false, message: 'Allowances must be non-negative.' });
    }
    if (deductions !== undefined && deductions !== '' && !isNonNegativeNumber(deductions)) {
      return res.status(400).json({ success: false, message: 'Deductions must be non-negative.' });
    }
    if (status && !ALLOWED_STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Invalid status value.' });

    const normalizedEmail = email.trim().toLowerCase();
    const { data: existingEmail } = await supabase.from('users').select('id').eq('email', normalizedEmail).maybeSingle();
    if (existingEmail) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }

    const finalEmpId = employeeId && isNonEmptyString(employeeId, 30)
      ? sanitizeString(employeeId, 30).toUpperCase()
      : await generateEmployeeId();

    const { data: created, error } = await supabase
      .from('users')
      .insert({
        employee_id: finalEmpId,
        name: sanitizeString(name, 100),
        email: normalizedEmail,
        password_hash: await hashPassword(password),
        role: 'employee',
        department: sanitizeString(department, 80),
        designation: sanitizeString(designation, 80),
        phone: sanitizeString(phone, 30),
        joining_date: joiningDate && isValidDateString(joiningDate) ? new Date(joiningDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
        basic_salary: Number(basicSalary) || 0,
        allowances: Number(allowances) || 0,
        deductions: Number(deductions) || 0,
        status: status || 'Active'
      })
      .select()
      .single();

    if (error) return next(error);

    await logActivity({
      actor: req.user,
      action: 'Employee Created',
      module: 'Employees',
      details: `Created ${created.employee_id} – ${created.name} (${created.department})`,
      targetId: created.id
    });

    return res.status(201).json({
      success: true,
      message: 'Employee account created successfully.',
      data: mapUser(created)
    });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/employees/:id (Admin only)
router.put('/:id', authorize('admin'), validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { employeeId, name, email, password, department, designation, phone, joiningDate, basicSalary, allowances, deductions, status } = req.body || {};
    const updates = {};

    if (employeeId !== undefined && isNonEmptyString(employeeId, 30)) updates.employee_id = sanitizeString(employeeId, 30).toUpperCase();
    if (name !== undefined) {
      if (!isNonEmptyString(name, 100)) return res.status(400).json({ success: false, message: 'Name is required.' });
      updates.name = sanitizeString(name, 100);
    }
    if (email !== undefined) {
      if (!isValidEmail(email)) return res.status(400).json({ success: false, message: 'Valid email is required.' });
      updates.email = email.trim().toLowerCase();
    }
    if (password && String(password).trim().length > 0) {
      if (String(password).length < 6) return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
      updates.password_hash = await hashPassword(password);
    }
    if (department !== undefined) {
      if (!isNonEmptyString(department, 80)) return res.status(400).json({ success: false, message: 'Department is required.' });
      updates.department = sanitizeString(department, 80);
    }
    if (designation !== undefined) {
      if (!isNonEmptyString(designation, 80)) return res.status(400).json({ success: false, message: 'Designation is required.' });
      updates.designation = sanitizeString(designation, 80);
    }
    if (phone !== undefined) updates.phone = sanitizeString(phone, 30);
    if (joiningDate !== undefined && isValidDateString(joiningDate)) updates.joining_date = new Date(joiningDate).toISOString().slice(0, 10);
    if (basicSalary !== undefined && basicSalary !== '') {
      if (!isNonNegativeNumber(basicSalary)) return res.status(400).json({ success: false, message: 'Basic salary must be non-negative.' });
      updates.basic_salary = Number(basicSalary);
    }
    if (allowances !== undefined && allowances !== '') {
      if (!isNonNegativeNumber(allowances)) return res.status(400).json({ success: false, message: 'Allowances must be non-negative.' });
      updates.allowances = Number(allowances);
    }
    if (deductions !== undefined && deductions !== '') {
      if (!isNonNegativeNumber(deductions)) return res.status(400).json({ success: false, message: 'Deductions must be non-negative.' });
      updates.deductions = Number(deductions);
    }
    if (status !== undefined) {
      if (!ALLOWED_STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Invalid status.' });
      updates.status = status;
    }

    const { data: updated, error } = await supabase.from('users').update(updates).eq('id', req.params.id).select().maybeSingle();
    if (error) return next(error);
    if (!updated) return res.status(404).json({ success: false, message: 'Employee not found.' });

    await logActivity({
      actor: req.user,
      action: 'Employee Updated',
      module: 'Employees',
      details: `Updated ${updated.employee_id} – ${updated.name}`,
      targetId: updated.id
    });

    return res.json({ success: true, message: 'Employee updated successfully.', data: mapUser(updated) });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/employees/:id (Admin only)
router.delete('/:id', authorize('admin'), validateObjectIdParam('id'), async (req, res, next) => {
  try {
    if (String(req.user.id) === String(req.params.id)) {
      return res.status(400).json({ success: false, message: 'You cannot delete your own admin account.' });
    }
    const { data: emp, error: findErr } = await supabase.from('users').select('id, role, employee_id, name').eq('id', req.params.id).maybeSingle();
    if (findErr) return next(findErr);
    if (!emp) return res.status(404).json({ success: false, message: 'Employee not found.' });
    if (emp.role === 'admin') return res.status(400).json({ success: false, message: 'Admin accounts cannot be deleted here.' });

    const { error: delErr } = await supabase.from('users').delete().eq('id', req.params.id);
    if (delErr) return next(delErr);

    await logActivity({
      actor: req.user,
      action: 'Employee Deleted',
      module: 'Employees',
      details: `Removed ${emp.employee_id} – ${emp.name}`,
      targetId: emp.id
    });

    return res.json({ success: true, message: 'Employee deleted successfully.' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
