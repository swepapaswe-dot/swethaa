const { supabase } = require('../config/supabase');
const { verifyToken, COOKIE_NAME } = require('../services/authService');
const { mapUser } = require('../services/supabaseMapper');

async function authenticate(req, res, next) {
  try {
    const token = req.cookies && req.cookies[COOKIE_NAME];
    if (!token) {
      return res.status(401).json({ success: false, message: 'Authentication required. Please log in.' });
    }

    const decoded = verifyToken(token);
    const { data: userRow, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', decoded.sub)
      .maybeSingle();

    if (error || !userRow) {
      return res.status(401).json({ success: false, message: 'Session is invalid. Please log in again.' });
    }

    if (userRow.status === 'Inactive') {
      return res.status(403).json({ success: false, message: 'Your account has been deactivated. Contact Admin.' });
    }

    req.user = mapUser(userRow);
    return next();
  } catch (_err) {
    return res.status(401).json({ success: false, message: 'Session expired or invalid. Please log in again.' });
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You do not have permission to perform this action.'
      });
    }
    return next();
  };
}

module.exports = { authenticate, authorize };
