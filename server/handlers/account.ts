import type { Response } from 'express';
import { getAdminApp, hasServiceAccountConfig } from '../firebaseAdmin.ts';
import type { AuthenticatedRequest } from '../auth.ts';

function hasAdminIamCredentials(): boolean {
  return Boolean(
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() ||
      (process.env.FIREBASE_PROJECT_ID && hasServiceAccountConfig())
  );
}

export async function handleAccountExport(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }

  res.json({
    uid: req.user.uid,
    email: req.user.email,
    exportedAtIso: new Date().toISOString(),
    clientAssemblyRequired: !hasAdminIamCredentials(),
  });
}

export async function handleAccountDelete(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }

  if (!hasAdminIamCredentials()) {
    // Starter-tier preview projects lack server-side Firebase Admin IAM.
    // Signal client to delete uid-scoped docs cleanly + call auth.currentUser.delete().
    res.json({
      adminDeleted: false,
      clientDeletionRequired: true,
      uid: req.user.uid,
    });
    return;
  }

  try {
    const app = await getAdminApp();
    if (!app) {
      res.status(503).json({ error: 'firebase_unconfigured' });
      return;
    }
    const { getAuth } = await import('firebase-admin/auth');
    await getAuth(app).deleteUser(req.user.uid);
    res.json({
      adminDeleted: true,
      clientDeletionRequired: false,
      uid: req.user.uid,
    });
  } catch (err) {
    console.error('Account delete failed:', err);
    res.status(500).json({ error: 'account_delete_failed' });
  }
}
