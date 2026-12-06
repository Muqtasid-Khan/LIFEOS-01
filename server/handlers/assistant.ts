import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth.ts';
import { AssistantRequestSchema, generateAssistantProposal } from '../gemini.ts';

export async function handleAssistantRequest(req: AuthenticatedRequest, res: Response): Promise<void> {
  const startMs = performance.now();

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

  const abortController = new AbortController();
  const handleClose = () => {
    if (!res.writableEnded && !res.writableFinished) {
      abortController.abort();
    }
  };
  res.on('close', handleClose);

  try {
    const proposal = await generateAssistantProposal(parsed.data, abortController.signal);
    if (!abortController.signal.aborted) {
      res.json(proposal);
    }
  } catch (err) {
    if (!abortController.signal.aborted) {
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
  } finally {
    const totalMs = Math.round(performance.now() - startMs);
    console.info(
      '[assistant]',
      JSON.stringify({
        actionType: parsed.data.actionType,
        model: process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen',
        thinkingLevel: 'LOW',
        totalMs,
        aborted: abortController.signal.aborted,
      })
    );
    res.off('close', handleClose);
  }
}
