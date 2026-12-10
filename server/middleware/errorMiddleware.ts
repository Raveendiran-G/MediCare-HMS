import type { Request, Response, NextFunction } from 'express';

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({ error: `API endpoint not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction): void {
  const status = err?.status || err?.statusCode || (err?.name === 'ValidationError' ? 400 : 500);
  if (err?.code === 11000) {
    res.status(409).json({ error: 'A duplicate record with that unique value already exists.' });
    return;
  }
  if (err?.code === 'LIMIT_FILE_SIZE') {
    res.status(400).json({ error: 'Uploaded file exceeds the 5 MB maximum size limit.' });
    return;
  }
  const message =
    status >= 500 && process.env.NODE_ENV === 'production'
      ? 'An internal server error occurred. Please try again.'
      : err?.message || 'Unexpected error occurred.';
  res.status(status).json({ error: message });
}
