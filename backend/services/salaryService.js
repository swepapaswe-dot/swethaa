const { supabase } = require('../config/supabase');

function calculateNetSalary(basicSalary, allowances = 0, deductions = 0) {
  const basic = Number(basicSalary) || 0;
  const allow = Number(allowances) || 0;
  const ded = Number(deductions) || 0;
  return Math.max(0, Math.round((basic + allow - ded) * 100) / 100);
}

function buildPayslipNumber(employeeId, year, month) {
  const mm = String(month).padStart(2, '0');
  return `PS-${year}${mm}-${String(employeeId).replace(/[^A-Z0-9]/gi, '').toUpperCase()}`;
}

async function generateMonthlyPayroll({ month, year, status = 'Processed', notes = '', actorId }) {
  const { data: employees, error } = await supabase
    .from('users')
    .select('id, employee_id, basic_salary, allowances, deductions')
    .eq('role', 'employee')
    .neq('status', 'Inactive');

  if (error) throw error;

  const created = [];
  const skipped = [];

  for (const emp of employees || []) {
    const { data: exists } = await supabase
      .from('salaries')
      .select('id')
      .eq('employee_id', emp.id)
      .eq('month', month)
      .eq('year', year)
      .maybeSingle();

    if (exists) {
      skipped.push(emp.employee_id);
      continue;
    }

    const { data: record, error: insErr } = await supabase
      .from('salaries')
      .insert({
        employee_id: emp.id,
        month,
        year,
        basic_salary: Number(emp.basic_salary || 0),
        allowances: Number(emp.allowances || 0),
        deductions: Number(emp.deductions || 0),
        status,
        payment_date: status === 'Paid' ? new Date().toISOString().slice(0, 10) : null,
        notes,
        payslip_number: buildPayslipNumber(emp.employee_id, year, month),
        generated_by: actorId
      })
      .select()
      .single();

    if (insErr) throw insErr;
    created.push(record);
  }

  return { created, skipped };
}

module.exports = {
  calculateNetSalary,
  buildPayslipNumber,
  generateMonthlyPayroll
};
