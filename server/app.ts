import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { sanitizeMiddleware } from './middleware/roleMiddleware.ts';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.ts';
import authRoutes from './routes/authRoutes.ts';
import coreRoutes from './routes/coreRoutes.ts';
import clinicalRoutes from './routes/clinicalRoutes.ts';
import operationsRoutes from './routes/operationsRoutes.ts';
import analyticsRoutes from './routes/analyticsRoutes.ts';

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Secure HTTP headers (configured cleanly for AI Studio iframe preview)
  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  // Strict CORS origin validation (never wildcard on authenticated routes)
  const allowedOrigins = new Set(
    [
      process.env.CLIENT_URL,
      process.env.APP_URL,
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ].filter(Boolean) as string[]
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (allowedOrigins.has(origin) || origin.endsWith('.run.app')) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS policy'));
      },
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(sanitizeMiddleware);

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

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'MediCare HMS API', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api', apiLimiter, coreRoutes);
  app.use('/api', apiLimiter, clinicalRoutes);
  app.use('/api', apiLimiter, operationsRoutes);
  app.use('/api', apiLimiter, analyticsRoutes);

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}
