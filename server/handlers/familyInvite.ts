import { createHmac, randomBytes } from 'node:crypto';
import type { Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../auth.ts';

const CreateInviteSchema = z.object({
  familyId: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  targetRole: z.enum(['guardian', 'adult', 'teen']),
});

const EPHEMERAL_INVITE_SECRET = randomBytes(32).toString('hex');

function getInviteSigningKey(): string {
  return (
    process.env.FAMILY_INVITE_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    EPHEMERAL_INVITE_SECRET
  );
}

export function handleCreateFamilyInvite(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }

  const parsed = CreateInviteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'invalid_payload', message: 'Invalid family invite request.' });
    return;
  }

  const inviteCode = randomBytes(16).toString('hex').toUpperCase(); // 32 uppercase hex chars (128-bit entropy)
  const expiresAtMs = Date.now() + 72 * 60 * 60 * 1000;
  const payloadStr = `${parsed.data.familyId}:${inviteCode}:${parsed.data.targetRole}:${expiresAtMs}:${req.user.uid}`;
  const signature = createHmac('sha256', getInviteSigningKey()).update(payloadStr).digest('hex');

  res.json({
    inviteCode,
    expiresAtMs,
    signature,
  });
}
