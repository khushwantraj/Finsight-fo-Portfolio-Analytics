import type { Request, Response, NextFunction } from 'express';

/**
 * Lightweight health-check middleware for Cloud Run startup and liveness probes.
 * Responds immediately with HTTP 200 OK on /health and /healthz before any
 * heavy middleware, static file serving, or database queries run.
 */
export function healthCheckMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD') {
    if (req.path === '/health' || req.path === '/healthz' || req.path === '/_ah/health') {
      res.status(200).json({
        status: 'ok',
        service: 'finsight-spa',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
      });
      return;
    }
  }
  next();
}
