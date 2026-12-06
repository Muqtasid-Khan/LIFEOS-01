import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth.ts';
import {
  LioChatRequestSchema,
  getLowestThinkingLevelForModel,
  resolveLioChatModel,
  streamLioReply,
} from '../lio.ts';

function flushResponse(res: Response): void {
  const flushable = res as unknown as { flush?: () => void };
  if (typeof flushable.flush === 'function') {
    flushable.flush();
  }
}

function writeSseEvent(res: Response, payload: Record<string, unknown>): void {
  if (res.writableEnded || res.destroyed) return;
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
  flushResponse(res);
}

export async function handleLioChatRequest(req: AuthenticatedRequest, res: Response): Promise<void> {
  const handlerStartMs = performance.now();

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
    if (!res.writableEnded && !res.writableFinished) {
      abortController.abort();
    }
  };
  res.on('close', handleClose);

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.setHeader('Content-Encoding', 'none');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }
  // Immediate SSE comment frame prevents reverse-proxy / Vercel / Vite response buffering before token #1.
  if (!res.writableEnded && !res.destroyed) {
    res.write(': open\n\n');
    flushResponse(res);
  }

  const model = resolveLioChatModel();
  const thinkingLevel = getLowestThinkingLevelForModel(model);
  let ttftMs: number | null = null;
  let modelTtftMs: number | null = null;
  let chunks = 0;

  try {
    const result = await streamLioReply(
      parsed.data,
      (delta) => {
        if (ttftMs === null) {
          ttftMs = Math.round(performance.now() - handlerStartMs);
        }
        chunks += 1;
        writeSseEvent(res, { delta });
      },
      abortController.signal
    );

    modelTtftMs = result.metrics.modelTtftMs;

    if (!abortController.signal.aborted) {
      writeSseEvent(res, {
        done: true,
        suggestedRoutes: result.suggestedRoutes,
      });
    }
  } catch (err) {
    if (!abortController.signal.aborted) {
      const msg = err instanceof Error ? err.message : 'lio_failed';
      console.error('LIO chat error:', msg);
      writeSseEvent(res, {
        error: msg === 'assistant_not_configured' ? 'assistant_not_configured' : 'lio_generation_failed',
        message: 'LIO could not complete a response right now. Please try again.',
      });
    }
  } finally {
    const totalMs = Math.round(performance.now() - handlerStartMs);
    console.info(
      '[lio/chat]',
      JSON.stringify({
        model,
        thinkingLevel,
        ttftMs,
        modelTtftMs,
        totalMs,
        chunks,
        aborted: abortController.signal.aborted,
      })
    );
    res.off('close', handleClose);
    if (!res.writableEnded && !res.destroyed) {
      res.end();
    }
  }
}
