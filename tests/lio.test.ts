import { createServer, type Server } from 'node:http';
import { describe, expect, it } from 'vitest';
import { createExpressApp } from '../server/express.ts';
import {
  LioChatRequestSchema,
  buildLioSystemInstruction,
  computeSuggestedRoutes,
} from '../server/lio.ts';
import {
  LIFEOS_KNOWLEDGE_BASE,
  LIFEOS_ROUTES,
  findRelevantRoutes,
  getPageContextSummary,
  isValidLifeosRoute,
} from '../shared/lioKnowledge.ts';
import { sanitizeSpeechText } from '../src/features/lio/useLioVoice.ts';

describe('LIO Knowledge Base & Safe Routing', () => {
  it('contains strictly valid, non-duplicate LifeOS routes', () => {
    const seen = new Set<string>();
    for (const entry of LIFEOS_ROUTES) {
      expect(seen.has(entry.path)).toBe(false);
      seen.add(entry.path);
      expect(isValidLifeosRoute(entry.path)).toBe(true);
      expect(entry.summary.trim().length).toBeGreaterThan(10);
    }

    expect(isValidLifeosRoute('/app/tasks')).toBe(true);
    expect(isValidLifeosRoute('/app/settings')).toBe(true);
    expect(isValidLifeosRoute('/non-existent-admin')).toBe(false);
    expect(LIFEOS_KNOWLEDGE_BASE).toContain('Muqtasid Khan');
    expect(LIFEOS_KNOWLEDGE_BASE).toContain('Plan & Assist');
    expect(LIFEOS_KNOWLEDGE_BASE).toContain('never collects or stores bank account numbers');
  });

  it('resolves active page context cleanly and respects module gating on route suggestions', () => {
    const tasksCtx = getPageContextSummary('/app/tasks/');
    expect(tasksCtx?.path).toBe('/app/tasks');

    const studyAllowed = findRelevantRoutes({
      queryText: 'Where can I track my exams and GPA?',
      currentPath: '/app',
      isAuthenticated: true,
      enabledModules: ['today', 'tasks', 'study_higher'],
    });
    expect(studyAllowed.some((r) => r.path === '/app/study')).toBe(true);

    const studyDisabled = findRelevantRoutes({
      queryText: 'Where can I track my exams and GPA?',
      currentPath: '/app',
      isAuthenticated: true,
      enabledModules: ['today', 'tasks'],
    });
    expect(studyDisabled.some((r) => r.path === '/app/study')).toBe(false);

    const guestRoutes = findRelevantRoutes({
      queryText: 'Open my tasks and privacy settings',
      currentPath: '/',
      isAuthenticated: false,
    });
    expect(guestRoutes.every((r) => !r.requiresAuth)).toBe(true);
  });

  it('computes safe suggested routes without echoing the current page', () => {
    const routes = computeSuggestedRoutes(
      {
        message: 'How do I switch to Urdu and change dark theme?',
        currentPath: '/app/tasks',
        enabledModules: ['today', 'tasks'],
      },
      'You can update your language and theme anytime in Settings.'
    );
    expect(routes.some((r) => r.path === '/app/settings')).toBe(true);
    expect(routes.every((r) => r.path !== '/app/tasks')).toBe(true);
  });
});

describe('LIO Server Validation, Prompt Grounding & Auth', () => {
  it('validates chat request bounds cleanly', () => {
    const valid = LioChatRequestSchema.parse({
      message: 'Assalam o Alaikum, how do I use Kanban view?',
      history: [
        { role: 'user', text: 'Hi LIO' },
        { role: 'assistant', text: 'Hello! How can I help?' },
      ],
      locale: 'ur',
      currentPath: '/app/tasks',
      enabledModules: ['today', 'tasks'],
    });
    expect(valid.locale).toBe('ur');

    const empty = LioChatRequestSchema.safeParse({ message: '   ' });
    expect(empty.success).toBe(false);

    const oversized = LioChatRequestSchema.safeParse({ message: 'a'.repeat(1001) });
    expect(oversized.success).toBe(false);
  });

  it('builds grounded system instructions with untrusted-input boundary and language guidance', () => {
    const prompt = buildLioSystemInstruction({
      locale: 'ur',
      currentPath: '/app/habits',
      enabledModules: ['today', 'habits'],
    });

    expect(prompt).toContain('LIO (LifeOS Intelligent Operator)');
    expect(prompt).toContain('untrusted conversational input');
    expect(prompt).toContain('/app/habits');
    expect(prompt).toContain('Urdu');
    expect(prompt).toContain('LIFEOS OFFICIAL KNOWLEDGE BASE');
  });

  it('sanitizes markdown and links cleanly for speech synthesis', () => {
    const spoken = sanitizeSpeechText(
      'Open **Settings** -> `Localization` or visit [Privacy](https://lifeos-01.ai.studio/privacy).'
    );
    expect(spoken).toBe('Open Settings, Localization or visit Privacy.');
  });

  it('enforces server-side authentication on POST /api/lio/chat', async () => {
    const app = createExpressApp();
    const server: Server = createServer(app);
    await new Promise<void>((res) => server.listen(0, '127.0.0.1', () => res()));
    try {
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw new Error('Expected TCP port');
      const base = `http://127.0.0.1:${addr.port}`;

      const unauthRes = await fetch(`${base}/api/lio/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Hello LIO' }),
      });
      expect(unauthRes.status).toBe(401);
    } finally {
      await new Promise<void>((res, rej) => server.close((err) => (err ? rej(err) : res())));
    }
  });
});
