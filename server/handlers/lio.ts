import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth.ts';
import { LioChatRequestSchema, streamLioReply } from '../lio.ts';

function writeSseEvent(res: Response, payload: Record<string, unknown>): void {
  if (res.writableEnded || res.destroyed) return;
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

export async function handleLioChatRequest(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }

  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.trim().length === 0) {
    res.status(503).json({
      error: 'assistant_not_configured',
      message: 'LIO is not configured on this server (GEMINI_API_KEY is unset).',
    });
    return;
  }

  const parsed = LioChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'invalid_payload',
      message: 'LIO request payload is invalid or exceeds bounds.',
    });
    return;
  }

  const abortController = new AbortController();
  const handleClose = () => {
    abortController.abort();
  };
  req.on('close', handleClose);

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  try {
    const result = await streamLioReply(
      parsed.data,
      (delta) => {
        writeSseEvent(res, { delta });
      },
      abortController.signal
    );

    if (!abortController.signal.aborted) {
      writeSseEvent(res, {
        done: true,
        suggestedRoutes: result.suggestedRoutes,
      });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'lio_failed';
    console.error('LIO chat error:', msg);
    if (!abortController.signal.aborted) {
      writeSseEvent(res, {
        error: msg === 'assistant_not_configured' ? 'assistant_not_configured' : 'lio_generation_failed',
        message: 'LIO could not complete a response right now. Please try again.',
      });
    }
  } finally {
    req.off('close', handleClose);
    if (!res.writableEnded && !res.destroyed) {
      res.end();
    }
  }
}
