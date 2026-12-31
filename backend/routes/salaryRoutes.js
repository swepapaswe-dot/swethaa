const express = require('express');
const { supabase } = require('../config/supabase');
const { authenticate, authorize } = require('../middleware/auth');
const { validateObjectIdParam, isValidObjectId, isNonNegativeNumber, sanitizeString } = require('../middleware/validate');
const { calculateNetSalary, buildPayslipNumber, generateMonthlyPayroll } = require('../services/salaryService');
const { logActivity } = require('../services/activityService');
const { mapSalary } = require('../services/supabaseMapper');

const router = express.Router();
const ALLOWED_STATUSES = ['Pending', 'Processed', 'Paid'];
const SALARY_SELECT = '*, employee:users!salaries_employee_id_fkey(id, name, employee_id, email, department, designation, joining_date, phone), generator:users!salaries_generated_by_fkey(id, name)';

router.use(authenticate);

// GET /api/salaries
router.get('/', async (req, res, next) => {
  try {
    const { employee, month, year, status } = req.query;
    let query = supabase
      .from('salaries')
      .select(SALARY_SELECT)
      .order('year', { ascending: false })
      .order('month', { ascending: false })
      .order('created_at', { ascending: false });

    if (req.user.role === 'employee') {
      query = query.eq('employee_id', req.user.id);
    } else if (employee && isValidObjectId(employee)) {
      query = query.eq('employee_id', employee);
    }

    if (month && Number(month) >= 1 && Number(month) <= 12) query = query.eq('month', Number(month));
    if (year && Number(year) >= 2020 && Number(year) <= 2100) query = query.eq('year', Number(year));
    if (status && ALLOWED_STATUSES.includes(status)) query = query.eq('status', status);

    const { data, error } = await query;
    if (error) return next(error);

    return res.json({ success: true, data: (data || []).map(mapSalary) });
  } catch (err) {
    return next(err);
  }
});

// GET /api/salaries/:id
router.get('/:id', validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { data: row, error } = await supabase
      .from('salaries')
      .select(SALARY_SELECT)
      .eq('id', req.params.id)
      .maybeSingle();

    if (error) return next(error);
    if (!row) return res.status(404).json({ success: false, message: 'Payslip record not found.' });

    if (req.user.role === 'employee' && String(row.employee_id) !== String(req.user.id)) {
      return res.status(403).json({ success: false, message: 'Forbidden: You can only view your own payslips.' });
    }

    return res.json({ success: true, data: mapSalary(row) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/salaries (Admin only)
router.post('/', authorize('admin'), async (req, res, next) => {
  try {
    const { employee, month, year, basicSalary, allowances, deductions, status, paymentDate, notes } = req.body || {};

    if (!isValidObjectId(employee)) return res.status(400).json({ success: false, message: 'Valid employee is required.' });
    const { data: emp, error: empErr } = await supabase.from('users').select('id, employee_id, name, basic_salary, allowances, deductions').eq('id', employee).maybeSingle();
    if (empErr) return next(empErr);
    if (!emp) return res.status(404).json({ success: false, message: 'Employee not found.' });

    const m = Number(month);
    const y = Number(year);
    if (!Number.isInteger(m) || m < 1 || m > 12) return res.status(400).json({ success: false, message: 'Month must be between 1 and 12.' });
    if (!Number.isInteger(y) || y < 2020 || y > 2100) return res.status(400).json({ success: false, message: 'Year must be between 2020 and 2100.' });

    const basic = basicSalary !== undefined && basicSalary !== '' ? Number(basicSalary) : Number(emp.basic_salary);
    const allow = allowances !== undefined && allowances !== '' ? Number(allowances) : Number(emp.allowances);
    const ded = deductions !== undefined && deductions !== '' ? Number(deductions) : Number(emp.deductions);

    if (!isNonNegativeNumber(basic) || !isNonNegativeNumber(allow) || !isNonNegativeNumber(ded)) {
      return res.status(400).json({ success: false, message: 'Salary components must be non-negative numbers.' });
    }
    if (status && !ALLOWED_STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Invalid salary status.' });

    const { data: record, error } = await supabase
      .from('salaries')
      .insert({
        employee_id: emp.id,
        month: m,
        year: y,
        basic_salary: basic,
        allowances: allow,
        deductions: ded,
        status: status || 'Paid',
        payment_date: paymentDate ? new Date(paymentDate).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
        notes: sanitizeString(notes, 500),
        payslip_number: buildPayslipNumber(emp.employee_id, y, m),
        generated_by: req.user.id
      })
      .select(SALARY_SELECT)
      .single();

    if (error) return next(error);

    const netSalary = calculateNetSalary(basic, allow, ded);
    await logActivity({
      actor: req.user,
      action: 'Payslip Generated',
      module: 'Payroll',
      details: `Generated ${record.payslip_number} for ${emp.name} (Net: ${netSalary})`,
      targetId: record.id
    });

    return res.status(201).json({ success: true, message: 'Salary record created.', data: mapSalary(record) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/salaries/generate-bulk (Admin only)
router.post('/generate-bulk', authorize('admin'), async (req, res, next) => {
  try {
    const { month, year, status, notes } = req.body || {};
    const m = Number(month);
    const y = Number(year);

    if (!Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(y) || y < 2020 || y > 2100) {
      return res.status(400).json({ success: false, message: 'Please provide a valid month (1-12) and year.' });
    }

    const result = await generateMonthlyPayroll({
      month: m,
      year: y,
      status: ALLOWED_STATUSES.includes(status) ? status : 'Processed',
      notes: sanitizeString(notes, 500),
      actorId: req.user.id
    });

    await logActivity({
      actor: req.user,
      action: 'Monthly Payroll Run',
      module: 'Payroll',
      details: `Generated ${result.created.length} payslip(s) for ${m}/${y} (${result.skipped.length} skipped)`
    });

    return res.status(201).json({
      success: true,
      message: `Generated ${result.created.length} payslip(s).${result.skipped.length ? ` Skipped ${result.skipped.length} existing.` : ''}`,
      data: result
    });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/salaries/:id (Admin only)
router.put('/:id', authorize('admin'), validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { basicSalary, allowances, deductions, status, paymentDate, notes } = req.body || {};
    const updates = {};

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
    if (paymentDate !== undefined) updates.payment_date = paymentDate ? new Date(paymentDate).toISOString().slice(0, 10) : null;
    if (notes !== undefined) updates.notes = sanitizeString(notes, 500);

    const { data: updated, error } = await supabase
      .from('salaries')
      .update(updates)
      .eq('id', req.params.id)
      .select(SALARY_SELECT)
      .maybeSingle();

    if (error) return next(error);
    if (!updated) return res.status(404).json({ success: false, message: 'Salary record not found.' });

    return res.json({ success: true, message: 'Salary record updated.', data: mapSalary(updated) });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/salaries/:id (Admin only)
router.delete('/:id', authorize('admin'), validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { data: deleted, error } = await supabase.from('salaries').delete().eq('id', req.params.id).select('id').maybeSingle();
    if (error) return next(error);
    if (!deleted) return res.status(404).json({ success: false, message: 'Salary record not found.' });
    return res.json({ success: true, message: 'Salary record deleted.' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
