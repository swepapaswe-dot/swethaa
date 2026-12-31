require('dotenv').config();

const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const { checkSupabaseConnection } = require('./config/supabase');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { checkUpcomingDeadlines } = require('./services/notificationService');

const authRoutes = require('./routes/authRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const clientRoutes = require('./routes/clientRoutes');
const projectRoutes = require('./routes/projectRoutes');
const employeeRoutes = require('./routes/employeeRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const leaveRoutes = require('./routes/leaveRoutes');
const salaryRoutes = require('./routes/salaryRoutes');
const taskRoutes = require('./routes/taskRoutes');
const notificationRoutes = require('./routes/notificationRoutes');

function createApp() {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'", 'data:']
        }
      },
      crossOriginEmbedderPolicy: false
    })
  );

  app.use(
    cors({
      origin: true,
      credentials: true
    })
  );

  if (process.env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());

  // Serve Chart.js locally so the app works reliably offline
  app.get('/vendor/chart.umd.min.js', (_req, res) => {
    res.sendFile(path.join(__dirname, '..', 'node_modules', 'chart.js', 'dist', 'chart.umd.min.js'));
  });

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({ success: true, service: 'CorpFlow API', status: 'ok', timestamp: new Date().toISOString() });
  });

  // Supabase Connection Status Check
  app.get('/api/health/supabase', async (_req, res) => {
    const status = await checkSupabaseConnection();
    res.status(status.connected ? 200 : 503).json({ success: status.connected, supabase: status });
  });

  // API Routes
  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/clients', clientRoutes);
  app.use('/api/projects', projectRoutes);
  app.use('/api/employees', employeeRoutes);
  app.use('/api/attendance', attendanceRoutes);
  app.use('/api/leaves', leaveRoutes);
  app.use('/api/salaries', salaryRoutes);
  app.use('/api/tasks', taskRoutes);
  app.use('/api/notifications', notificationRoutes);

  // Unknown API routes -> JSON 404
  app.use('/api', notFound);

  // Static Frontend
  const frontendDir = path.join(__dirname, '..', 'frontend');
  app.use(express.static(frontendDir));

  app.get('/login', (_req, res) => {
    res.sendFile(path.join(frontendDir, 'login.html'));
  });

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(frontendDir, 'index.html'));
  });

  app.use(errorHandler);
  return app;
}

async function startServer() {
  const port = Number(process.env.PORT) || 5000;
  const sb = await checkSupabaseConnection();
  if (!sb.connected) {
    throw new Error(`Supabase connection failed: ${sb.message || 'Unknown error'}`);
  }
  console.log(`[Supabase] Connected (${sb.url}) | Schema ready: ${sb.schemaReady} | Users: ${sb.usersCount ?? 0}`);

  const app = createApp();
  const server = app.listen(port, () => {
    console.log(`[CorpFlow] Server running at http://localhost:${port}`);
    console.log(`[CorpFlow] Login page: http://localhost:${port}/login`);
  });

  // Run 24-hour deadline notification check on boot and on interval
  checkUpcomingDeadlines().catch((err) => console.error('[DeadlineCheck]', err.message));
  const intervalMinutes = Math.max(5, Number(process.env.DEADLINE_CHECK_INTERVAL_MINUTES) || 30);
  const timer = setInterval(() => {
    checkUpcomingDeadlines().catch((err) => console.error('[DeadlineCheck]', err.message));
  }, intervalMinutes * 60 * 1000);
  if (timer.unref) timer.unref();

  const shutdown = async (signal) => {
    console.log(`\n[CorpFlow] Received ${signal}. Shutting down gracefully...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  return server;
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[CorpFlow] Failed to start server:', err.message);
    process.exit(1);
  });
}

module.exports = { createApp, startServer };
