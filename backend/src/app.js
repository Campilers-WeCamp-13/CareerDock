const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yaml');

const authRoutes = require('./modules/auth/auth.routes');
const env = require('./shared/config/env');
const applicationsRoutes = require('./modules/applications/applications.routes');
const {
  applicationInterviewsRouter,
  interviewsRouter,
} = require('./modules/interviews/interviews.routes');
const followUpsRoutes = require('./modules/follow-ups/follow-ups.routes');
const dashboardRoutes = require('./modules/dashboard/dashboard.routes');
const settingsRoutes = require('./modules/settings/settings.routes');
const skillsRoutes = require('./modules/skills/skills.routes');
const requestLogger = require('./shared/middleware/requestLogger');
const errorHandler = require('./shared/middleware/errorHandler');

const DEFAULT_CORS_ORIGINS = ['http://localhost:5173', 'http://localhost:3000'];

function getAllowedCorsOrigins() {
  if (!env.corsOrigin) {
    return DEFAULT_CORS_ORIGINS;
  }
  return env.corsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

const app = express();
app.use(requestLogger);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || getAllowedCorsOrigins().includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);
app.use(express.json());

const openapiPath = path.resolve(__dirname, '../../docs/openapi.yaml');
if (fs.existsSync(openapiPath)) {
  const openapiDoc = YAML.parse(fs.readFileSync(openapiPath, 'utf8'));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapiDoc));
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

// Sprint 1
app.use('/api/auth', authRoutes);
app.use('/api/applications/:id/interviews', applicationInterviewsRouter);
app.use('/api/applications', applicationsRoutes);

// Planned (Sprint 2 / backlog placeholders)
app.use('/api/interviews', interviewsRouter);
app.use('/api/follow-ups', followUpsRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/skills', skillsRoutes);

app.use((req, res) => {
  res.status(404).json({
    code: 'NOT_FOUND',
    message: 'Route not found',
  });
});

app.use(errorHandler);

module.exports = app;
