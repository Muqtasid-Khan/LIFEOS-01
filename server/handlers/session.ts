import type { VerifiedUser } from '../firebaseAdmin.ts';

export interface SessionStatusResponse {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  assistantConfigured: boolean;
}

export function getSessionStatus(user: VerifiedUser): SessionStatusResponse {
  return {
    uid: user.uid,
    email: user.email,
    emailVerified: user.emailVerified,
    assistantConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
  };
}
