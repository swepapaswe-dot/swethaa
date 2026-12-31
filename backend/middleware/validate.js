const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidObjectId(id) {
  return typeof id === 'string' && UUID_RE.test(id.trim());
}

function validateObjectIdParam(paramName = 'id') {
  return (req, res, next) => {
    if (!isValidObjectId(req.params[paramName])) {
      return res.status(400).json({ success: false, message: `Invalid ${paramName} identifier.` });
    }
    return next();
  };
}

function isValidEmail(email) {
  return typeof email === 'string' && EMAIL_RE.test(email.trim());
}

function isNonEmptyString(val, max = 500) {
  return typeof val === 'string' && val.trim().length > 0 && val.trim().length <= max;
}

function isNonNegativeNumber(val) {
  if (val === undefined || val === null || val === '') return false;
  const num = Number(val);
  return Number.isFinite(num) && num >= 0;
}

function isValidDateString(val) {
  if (!val) return false;
  const d = new Date(val);
  return !Number.isNaN(d.getTime());
}

function isDateOnly(val) {
  return typeof val === 'string' && DATE_ONLY_RE.test(val);
}

function sanitizeString(val, max = 500) {
  if (val === undefined || val === null) return '';
  return String(val).trim().slice(0, max);
}

class AppError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

module.exports = {
  isValidObjectId,
  validateObjectIdParam,
  isValidEmail,
  isNonEmptyString,
  isNonNegativeNumber,
  isValidDateString,
  isDateOnly,
  sanitizeString,
  AppError
};
