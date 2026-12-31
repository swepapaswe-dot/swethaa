const express = require('express');
const { supabase } = require('../config/supabase');
const { authenticate } = require('../middleware/auth');
const { isValidEmail, isNonEmptyString } = require('../middleware/validate');
const {
  COOKIE_NAME,
  comparePassword,
  hashPassword,
  signToken,
  getCookieOptions,
  clearCookieOptions
} = require('../services/authService');
const { logActivity } = require('../services/activityService');
const { checkUpcomingDeadlines } = require('../services/notificationService');
const { mapUser } = require('../services/supabaseMapper');

const router = express.Router();

// POST /api/auth/login (no public sign-up allowed)
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (!isValidEmail(email) || !isNonEmptyString(password, 200)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address and password.'
      });
    }

    const { data: userRow, error } = await supabase
      .from('users')
      .select('*')
      .eq('email', email.trim().toLowerCase())
      .maybeSingle();

    if (error) return next(error);
    if (!userRow) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    if (userRow.status === 'Inactive') {
      return res.status(403).json({
        success: false,
        message: 'Your account is inactive. Please contact the administrator.'
      });
    }

    const matches = await comparePassword(password, userRow.password_hash);
    if (!matches) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    await supabase
      .from('users')
      .update({ last_login_at: new Date().toISOString() })
      .eq('id', userRow.id);

    const user = mapUser(userRow);
    const token = signToken(user);
    res.cookie(COOKIE_NAME, token, getCookieOptions());

    checkUpcomingDeadlines(user.role === 'employee' ? user.id : null).catch(() => {});

    await logActivity({
      actor: user,
      action: 'User Logged In',
      module: 'Auth',
      details: `${user.email} (${user.role}) signed in`,
      targetId: user.id
    });

    return res.json({
      success: true,
      message: 'Login successful.',
      user
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/logout
router.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, clearCookieOptions());
  return res.json({ success: true, message: 'Logged out successfully.' });
});

// GET /api/auth/me
router.get('/me', authenticate, (req, res) => {
  return res.json({
    success: true,
    user: req.user
  });
});

// POST /api/auth/change-password
router.post('/change-password', authenticate, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!isNonEmptyString(currentPassword, 200) || !isNonEmptyString(newPassword, 200)) {
      return res.status(400).json({ success: false, message: 'Both current and new passwords are required.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
    }

    const { data: userRow, error } = await supabase
      .from('users')
      .select('id, password_hash')
      .eq('id', req.user.id)
      .single();
    if (error) return next(error);

    const ok = await comparePassword(currentPassword, userRow.password_hash);
    if (!ok) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect.' });
    }

    const newHash = await hashPassword(newPassword);
    const { error: updErr } = await supabase
      .from('users')
      .update({ password_hash: newHash })
      .eq('id', req.user.id);
    if (updErr) return next(updErr);

    await logActivity({
      actor: req.user,
      action: 'Password Changed',
      module: 'Auth',
      details: `${req.user.email} updated their account password`,
      targetId: req.user.id
    });

    return res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
