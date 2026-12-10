import 'dotenv/config';
import type { IncomingMessage, ServerResponse } from 'http';
import { createApiApp } from '../server/app.js';

// Single Express app instance reused across warm Vercel Serverless invocations.
// Never calls app.listen() inside a serverless function.
const app = createApiApp();

export default function handler(req: IncomingMessage, res: ServerResponse) {
  // Normalize edge cases where Vercel rewrite invokes /api/index directly or strips /api
  if (req.url) {
    if (req.url === '/api/index' || req.url.startsWith('/api/index?')) {
      req.url = req.url.replace(/^\/api\/index/, '/api');
    } else if (!req.url.startsWith('/api')) {
      req.url = `/api${req.url.startsWith('/') ? '' : '/'}${req.url}`;
    }
  }
  return app(req as any, res as any);
}
