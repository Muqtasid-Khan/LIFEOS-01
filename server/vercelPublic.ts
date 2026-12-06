import type { Request, Response } from 'express';

export function getVercelAllowedOrigins(): string[] {
  const raw = [process.env.APP_ORIGIN, process.env.APP_URL]
    .filter((v): v is string => Boolean(v && v.trim()))
    .flatMap((v) => v.split(',').map((item) => item.trim()));
  if (process.env.VERCEL_URL) {
    raw.push(`https://${process.env.VERCEL_URL}`);
  }
  if (process.env.NODE_ENV !== 'production') {
    raw.push('http://localhost:3000', 'http://127.0.0.1:3000');
  }
  return Array.from(new Set(raw));
}

export function ensureVercelJsonHelper(res: Response): void {
  const rawRes = res as unknown as {
    statusCode: number;
    setHeader: (k: string, v: string) => void;
    end: (chunk?: string) => void;
    status?: (code: number) => Response;
    json?: (body: unknown) => Response;
  };
  if (typeof rawRes.status !== 'function') {
    rawRes.status = (code: number) => {
      rawRes.statusCode = code;
      return res;
    };
  }
  if (typeof rawRes.json !== 'function') {
    rawRes.json = (body: unknown) => {
      rawRes.setHeader('Content-Type', 'application/json; charset=utf-8');
      rawRes.end(JSON.stringify(body));
      return res;
    };
  }
}

export function applyVercelCorsAndMethodCheck(
  req: Request,
  res: Response,
  method: 'GET' | 'POST'
): boolean {
  ensureVercelJsonHelper(res);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  const origin = req.headers.origin;
  const allowedOrigins = getVercelAllowedOrigins();
  const hostOrigin = req.headers.host ? `https://${req.headers.host}` : null;
  if (origin && (allowedOrigins.includes(origin) || (hostOrigin && origin === hostOrigin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type');
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return false;
  }

  if (req.method !== method) {
    res.status(405).json({ error: 'method_not_allowed' });
    return false;
  }

  return true;
}

export function createPublicVercelHandler(
  handler: (req: Request, res: Response) => void | Promise<void>,
  options: { method: 'GET' | 'POST' }
) {
  return async function publicVercelEndpoint(req: Request, res: Response): Promise<void> {
    if (!applyVercelCorsAndMethodCheck(req, res, options.method)) {
      return;
    }
    await handler(req, res);
  };
}
