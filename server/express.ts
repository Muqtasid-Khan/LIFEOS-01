import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import { requireAuth, type AuthenticatedRequest } from './auth.ts';
import { createRateLimiter } from './rateLimit.ts';
import { getHealthStatus } from './handlers/health.ts';
import { getSessionStatus } from './handlers/session.ts';
import { handleAssistantRequest } from './handlers/assistant.ts';
import { handleLioChatRequest } from './handlers/lio.ts';
import { handleCreateFamilyInvite } from './handlers/familyInvite.ts';
import { handleAccountDelete, handleAccountExport } from './handlers/account.ts';

function readStaticCrawlFile(fileName: 'robots.txt' | 'sitemap.xml'): string | null {
  const candidates = [
    resolve(process.cwd(), 'dist', fileName),
    resolve(process.cwd(), 'public', fileName),
  ];
  for (const filePath of candidates) {
    if (existsSync(filePath)) {
      return readFileSync(filePath, 'utf8');
    }
  }
  return null;
}

function getAllowedOrigins(): string[] {
  const raw = [process.env.APP_ORIGIN, process.env.APP_URL]
    .filter((v): v is string => Boolean(v && v.trim()))
    .flatMap((v) => v.split(',').map((item) => item.trim()));

  if (process.env.NODE_ENV !== 'production') {
    raw.push('http://localhost:3000', 'http://127.0.0.1:3000');
  }
  return Array.from(new Set(raw));
}

export function createExpressApp() {
  const app = express();
  app.set('trust proxy', true);

  // Security headers
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://www.gstatic.com https://accounts.google.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: https: blob:",
        "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://*.gstatic.com https://accounts.google.com wss://*.firebaseio.com ws: wss:",
        "frame-src 'self' https://*.firebaseapp.com https://*.web.app https://accounts.google.com",
        "object-src 'none'",
        "base-uri 'self'",
      ].join('; ')
    );
    next();
  });

  // Explicit crawl-discovery endpoints served before SPA fallback
  app.get('/robots.txt', (_req: Request, res: Response) => {
    const body = readStaticCrawlFile('robots.txt');
    if (!body) {
      res.status(404).type('text/plain; charset=utf-8').send('robots.txt not found');
      return;
    }
    res
      .status(200)
      .set('Content-Type', 'text/plain; charset=utf-8')
      .set('Cache-Control', 'public, max-age=300')
      .send(body);
  });

  app.get('/sitemap.xml', (_req: Request, res: Response) => {
    const body = readStaticCrawlFile('sitemap.xml');
    if (!body) {
      res.status(404).type('text/plain; charset=utf-8').send('sitemap.xml not found');
      return;
    }
    res
      .status(200)
      .set('Content-Type', 'application/xml; charset=utf-8')
      .set('Cache-Control', 'public, max-age=300')
      .send(body);
  });

  // Origin-restricted CORS for /api routes
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    const allowedOrigins = getAllowedOrigins();
    const hostOrigin = req.headers.host ? `${req.protocol}://${req.headers.host}` : null;

    if (origin && (allowedOrigins.includes(origin) || (hostOrigin && origin === hostOrigin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type');
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '100kb' }));

  const apiLimiter = createRateLimiter();
  const assistantLimiter = createRateLimiter({ windowMs: 3_600_000, maxRequests: 25 });
  const lioLimiter = createRateLimiter({ windowMs: 3_600_000, maxRequests: 60 });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json(getHealthStatus());
  });

  app.get('/api/session/status', requireAuth, apiLimiter, (req: AuthenticatedRequest, res: Response) => {
    if (!req.user) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }
    res.json(getSessionStatus(req.user));
  });

  app.post('/api/assistant', requireAuth, assistantLimiter, (req: AuthenticatedRequest, res: Response) => {
    void handleAssistantRequest(req, res);
  });

  app.post('/api/lio/chat', requireAuth, lioLimiter, (req: AuthenticatedRequest, res: Response) => {
    void handleLioChatRequest(req, res);
  });

  app.post('/api/family/invite', requireAuth, apiLimiter, (req: AuthenticatedRequest, res: Response) => {
    handleCreateFamilyInvite(req, res);
  });

  app.post('/api/account/export', requireAuth, apiLimiter, (req: AuthenticatedRequest, res: Response) => {
    void handleAccountExport(req, res);
  });

  app.post('/api/account/delete', requireAuth, apiLimiter, (req: AuthenticatedRequest, res: Response) => {
    void handleAccountDelete(req, res);
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'not_found', message: 'API endpoint not found.' });
  });

  return app;
}
