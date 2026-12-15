import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';
import { config } from './config.js';
import { errorHandler, notFound } from './lib/http.js';
import { requireAuth } from './middleware/auth.js';
import publicRoutes from './routes/public.js';
import meRoutes from './routes/me.js';
import peopleRoutes from './routes/people.js';
import courseRoutes from './routes/courses.js';
import batchRoutes from './routes/batches.js';
import feeRoutes from './routes/fees.js';
import announcementRoutes from './routes/announcements.js';
import assignmentRoutes from './routes/assignments.js';
import messageRoutes from './routes/messages.js';
import learningRoutes from './routes/learning.js';
import fileRoutes from './routes/files.js';
import analyticsRoutes from './routes/analytics.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({
    origin(origin, cb) {
      // allow same-origin/non-browser requests, configured origins, and Vercel preview URLs of the configured project
      if (!origin || config.corsOrigins.includes(origin) || config.corsOrigins.includes('*')) return cb(null, true);
      cb(null, false);
    },
    credentials: false,
    exposedHeaders: ['Content-Disposition'],
  }));
  app.use(express.json({ limit: '1mb' }));
  if (config.env !== 'test') app.use(morgan(config.env === 'production' ? 'combined' : 'dev'));

  app.get('/', (_req, res) => res.json({ name: 'SkillNest API', docs: '/api/health' }));
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 600, standardHeaders: 'draft-7', legacyHeaders: false }));
  app.use('/api/public', rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false }));
  app.use('/api', publicRoutes);

  const authed = express.Router();
  authed.use(requireAuth);
  // Each router guards its own paths by role; route handlers add record-level checks.
  for (const routes of [meRoutes, peopleRoutes, courseRoutes, batchRoutes, feeRoutes, announcementRoutes, assignmentRoutes, messageRoutes, learningRoutes, fileRoutes, analyticsRoutes]) authed.use(routes);
  app.use('/api', authed);

  app.use((_req, _res, next) => next(notFound('No such endpoint.')));
  app.use(errorHandler);
  return app;
}
