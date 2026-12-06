import type { Request, Response, NextFunction } from 'express';
import { requireAuth, type AuthenticatedRequest } from './auth.ts';
import { createRateLimiter } from './rateLimit.ts';
import { applyVercelCorsAndMethodCheck } from './vercelPublic.ts';

type VercelHandlerFn = (req: AuthenticatedRequest, res: Response) => void | Promise<void>;

interface VercelAdapterOptions {
  method: 'GET' | 'POST';
  auth?: boolean;
  maxRequests?: number;
}

export function createVercelHandler(handler: VercelHandlerFn, options: VercelAdapterOptions) {
  const limiter = createRateLimiter({ maxRequests: options.maxRequests ?? 60 });

  return async function vercelEndpoint(req: Request, res: Response): Promise<void> {
    if (!applyVercelCorsAndMethodCheck(req, res, options.method)) {
      return;
    }

    const authReq = req as AuthenticatedRequest;

    if (options.auth) {
      let authPassed = false;
      await requireAuth(authReq, res, (() => {
        authPassed = true;
      }) as NextFunction);
      if (!authPassed) return;

      let ratePassed = false;
      limiter(authReq, res, (() => {
        ratePassed = true;
      }) as NextFunction);
      if (!ratePassed) return;
    }

    await handler(authReq, res);
  };
}
