function notFound(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`
  });
}

function errorHandler(err, _req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';

  // PostgreSQL / Supabase error codes
  if (err.code === '23505') {
    statusCode = 409;
    message = 'A record with that unique value already exists.';
  } else if (err.code === '23503') {
    statusCode = 400;
    message = 'Referenced record does not exist or is in use.';
  } else if (err.code === '22P02') {
    statusCode = 400;
    message = 'Invalid input format.';
  } else if (err.code === '42501') {
    statusCode = 403;
    message = 'Database permission denied (RLS). Add SUPABASE_SERVICE_ROLE_KEY to .env or adjust RLS policies.';
  }

  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Invalid or expired authentication token.';
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Invalid JSON request payload.';
  }

  if (statusCode >= 500 && process.env.NODE_ENV !== 'test') {
    console.error('[ERROR]', err);
  }

  res.status(statusCode).json({
    success: false,
    message
  });
}

module.exports = { notFound, errorHandler };
