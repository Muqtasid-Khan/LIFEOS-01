import type { Request, Response, NextFunction } from 'express';
import { verifyFirebaseIdToken, type VerifiedUser } from './firebaseAdmin.ts';

export interface AuthenticatedRequest extends Request {
  user?: VerifiedUser;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'unauthorized',
      message: 'Missing or malformed Authorization Bearer token.',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({
      error: 'unauthorized',
      message: 'Authentication token is empty.',
    });
    return;
  }

  try {
    req.user = await verifyFirebaseIdToken(token);
    next();
  } catch {
    res.status(401).json({
      error: 'invalid_token',
      message: 'Authentication token is invalid or expired.',
    });
  }
}
