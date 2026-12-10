import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { connectDatabase, getDatabaseMode, getDatabaseNotice, isMongoConnected } from './config/db.js';
import { ensureHospitalSettings } from './services/seedService.js';
import { sanitizeMiddleware } from './middleware/roleMiddleware.js';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';
import authRoutes from './routes/authRoutes.js';
import coreRoutes from './routes/coreRoutes.js';
import clinicalRoutes from './routes/clinicalRoutes.js';
import operationsRoutes from './routes/operationsRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';

let initPromise: Promise<void> | null = null;
let lastConnectAttemptAt = 0;

async function ensureApiReady(): Promise<void> {
  if (isMongoConnected() && initPromise) {
    return initPromise;
  }
  const now = Date.now();
  // Retry connecting if MongoDB Atlas is not yet connected (with 5s cooldown)
  if (!initPromise || (!isMongoConnected() && now - lastConnectAttemptAt > 5000)) {
    lastConnectAttemptAt = now;
    initPromise = (async () => {
      await connectDatabase();
      if (isMongoConnected() || !process.env.VERCEL) {
        await ensureHospitalSettings();
      }
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
}

function buildAllowedOrigins(): Set<string> {
  const extraCors = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const vercelHost = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL.replace(/^https?:\/\//, '')}` : '';
  const vercelProdHost = process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.replace(/^https?:\/\//, '')}`
    : '';

  return new Set(
    [
      process.env.CLIENT_URL?.replace(/\/+$/, ''),
      process.env.APP_URL?.replace(/\/+$/, ''),
      vercelHost,
      vercelProdHost,
      'https://medicare-hms-phi.vercel.app',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      ...extraCors,
    ].filter(Boolean) as string[]
  );
}

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Secure HTTP headers (compatible with Vercel production and AI Studio iframe preview)
  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  // Request-aware CORS validation (allows same-origin, configured URLs, Vercel, and Cloud Run)
  const allowedOrigins = buildAllowedOrigins();
  app.use(
    cors((req, callback) => {
      const origin = req.headers.origin?.replace(/\/+$/, '');
      if (!origin) {
        return callback(null, { origin: true, credentials: true });
      }
      const reqHost = req.headers['x-forwarded-host'] || req.headers.host;
      const isSameHost =
        Boolean(reqHost) && (origin === `https://${reqHost}` || origin === `http://${reqHost}`);

      if (
        isSameHost ||
        allowedOrigins.has(origin) ||
        origin.endsWith('.vercel.app') ||
        origin.endsWith('.run.app')
      ) {
        return callback(null, { origin: true, credentials: true });
      }
      return callback(new Error('Origin not allowed by CORS policy'));
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(sanitizeMiddleware);

  // Ensure MongoDB connection & default hospital settings are initialized in serverless cold starts
  app.use('/api', async (req: Request, res: Response, next: NextFunction) => {
    try {
      await ensureApiReady();
      // On Vercel serverless, ephemeral /tmp storage is not shared across instances.
      // Fail clearly with 503 instead of creating accounts that vanish on the next invocation.
      const isHealthCheck = req.path === '/' || req.path === '' || req.path === '/health';
      if (process.env.VERCEL && !isMongoConnected() && !isHealthCheck) {
        res.status(503).json({
          error: `Database not connected to MongoDB Atlas. ${getDatabaseNotice() || 'Set a valid MONGODB_URI in Vercel Environment Variables and allow 0.0.0.0/0 in Atlas Network Access.'}`,
        });
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  });

  // Rate limiting
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication requests. Please wait a few minutes and try again.' },
  });

  const apiLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    max: 240,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'API rate limit exceeded. Please slow down.' },
  });

  const healthHandler = (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'MediCare HMS API',
      databaseMode: getDatabaseMode(),
      databaseConnected: isMongoConnected(),
      databaseNotice: isMongoConnected() ? undefined : getDatabaseNotice() || undefined,
      timestamp: new Date().toISOString(),
    });
  };

  app.get('/api', healthHandler);
  app.get('/api/health', healthHandler);

  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api', apiLimiter, coreRoutes);
  app.use('/api', apiLimiter, clinicalRoutes);
  app.use('/api', apiLimiter, operationsRoutes);
  app.use('/api', apiLimiter, analyticsRoutes);

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}
