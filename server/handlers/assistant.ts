import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth.ts';
import { AssistantRequestSchema, generateAssistantProposal } from '../gemini.ts';

export async function handleAssistantRequest(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }

  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.trim().length === 0) {
    res.status(503).json({
      error: 'assistant_not_configured',
      message: 'Assistant is not configured on this server (GEMINI_API_KEY is unset).',
    });
    return;
  }

  const parsed = AssistantRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'invalid_payload',
      message: 'Assistant request payload is invalid or exceeds bounds.',
    });
    return;
  }

  try {
    const proposal = await generateAssistantProposal(parsed.data);
    res.json(proposal);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'assistant_failed';
    if (msg === 'assistant_not_configured') {
      res.status(503).json({ error: 'assistant_not_configured' });
      return;
    }
    console.error('Assistant error:', msg);
    res.status(502).json({
      error: 'assistant_generation_failed',
      message: 'Unable to generate a valid structured proposal right now. Please try again.',
    });
  }
}
