const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const { getAdminDashboardData, getEmployeeDashboardData } = require('../services/dashboardService');

const router = express.Router();

// GET /api/dashboard/admin
router.get('/admin', authenticate, authorize('admin'), async (req, res, next) => {
  try {
    const data = await getAdminDashboardData(req.user.id);
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
});

// GET /api/dashboard/employee
router.get('/employee', authenticate, async (req, res, next) => {
  try {
    const data = await getEmployeeDashboardData(req.user.id);
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
