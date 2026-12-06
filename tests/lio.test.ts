import { createServer, type Server } from 'node:http';
import { EventEmitter } from 'node:events';
import { ThinkingLevel } from '@google/genai';
import { describe, expect, it, vi } from 'vitest';
import { createExpressApp } from '../server/express.ts';
import type { AuthenticatedRequest } from '../server/auth.ts';
import {
  DEFAULT_LIO_CHAT_MODEL,
  LioChatRequestSchema,
  buildLioSystemInstruction,
  computeSuggestedRoutes,
  getLowestThinkingLevelForModel,
  resolveLioChatModel,
} from '../server/lio.ts';
import {
  detectNeededSensitiveCategories,
  selectRelevantTasksForToday,
  shouldIncludeSensitiveContext,
} from '../shared/lioContextFilter.ts';
import {
  LIFEOS_KNOWLEDGE_BASE,
  LIFEOS_ROUTES,
  findRelevantRoutes,
  getPageContextSummary,
  isValidLifeosRoute,
} from '../shared/lioKnowledge.ts';
import {
  extractCompleteSpeechChunks,
  sanitizeSpeechText,
} from '../src/features/lio/useLioVoice.ts';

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

describe('LIO Model Latency & Scoped Context Filtering', () => {
  it('defaults to gemini-3.1-flash-lite with ThinkingLevel.MINIMAL and falls back to LOW for gemini-4', () => {
    const origChat = process.env.GEMINI_CHAT_MODEL;
    const origModel = process.env.GEMINI_MODEL;
    delete process.env.GEMINI_CHAT_MODEL;
    delete process.env.GEMINI_MODEL;

    expect(resolveLioChatModel()).toBe(DEFAULT_LIO_CHAT_MODEL);
    expect(resolveLioChatModel()).toBe('gemini-3.1-flash-lite');
    expect(getLowestThinkingLevelForModel('gemini-3.1-flash-lite')).toBe(ThinkingLevel.MINIMAL);
    expect(getLowestThinkingLevelForModel('gemini-4-hydrogen')).toBe(ThinkingLevel.LOW);

    if (origChat !== undefined) process.env.GEMINI_CHAT_MODEL = origChat;
    if (origModel !== undefined) process.env.GEMINI_MODEL = origModel;
  });

  it('filters today tasks and enforces opt-in + question-relevance for sensitive categories', () => {
    const sampleTasks = [
      { data: { title: 'Done today', priority: 'urgent', status: 'done', dueDate: '2026-12-06' } },
      { data: { title: 'Future normal task', priority: 'normal', status: 'todo', dueDate: '2026-12-20' } },
      { data: { title: 'Urgent due today', priority: 'urgent', status: 'todo', dueDate: '2026-12-06' } },
      { data: { title: 'In progress work', priority: 'normal', status: 'in_progress', dueDate: null } },
    ];

    const selected = selectRelevantTasksForToday(sampleTasks, '2026-12-06', ['tasks'], 8);
    expect(selected.map((t) => t.title)).toEqual(['Urgent due today', 'In progress work']);
    expect(selectRelevantTasksForToday(sampleTasks, '2026-12-06', ['calendar'], 8)).toEqual([]);

    expect(detectNeededSensitiveCategories('آج فجر کی نماز کب ہے؟').has('spiritual')).toBe(true);
    expect(detectNeededSensitiveCategories('Check my expenses and budget').has('finance')).toBe(true);

    // Excluded when user hasn't allowed category OR question doesn't ask for it
    expect(shouldIncludeSensitiveContext('spiritual', ['tasks'], 'When is Fajr prayer?')).toBe(false);
    expect(shouldIncludeSensitiveContext('spiritual', ['tasks', 'spiritual'], 'How do habits work?')).toBe(false);
    expect(shouldIncludeSensitiveContext('spiritual', ['tasks', 'spiritual'], 'When is Fajr prayer?')).toBe(true);
    expect(shouldIncludeSensitiveContext('finance', ['tasks', 'finance'], 'What is my monthly budget?')).toBe(true);
  });

  it('strips sensitive context summaries from system instruction when question does not need them', () => {
    const unrelatedPrompt = buildLioSystemInstruction({
      locale: 'en',
      currentPath: '/app',
      enabledModules: ['today', 'tasks', 'finance', 'spiritual'],
      message: 'What tasks are due today?',
      context: {
        todayIso: '2026-12-06',
        todayTasks: [{ title: 'Finish report', priority: 'high', status: 'todo', dueDate: '2026-12-06' }],
        todayEvents: [],
        spiritualSummary: 'mode=muslim, city=Lahore',
        financeSummary: 'income=5000, expense=1200',
        journalSummary: 'recentNotes(2): Reflection',
      },
    });

    expect(unrelatedPrompt).toContain('Finish report');
    expect(unrelatedPrompt).not.toContain('mode=muslim');
    expect(unrelatedPrompt).not.toContain('income=5000');
    expect(unrelatedPrompt).not.toContain('recentNotes(2)');

    const financePrompt = buildLioSystemInstruction({
      locale: 'en',
      currentPath: '/app',
      enabledModules: ['today', 'finance'],
      message: 'How is my budget and expense summary?',
      context: {
        todayIso: '2026-12-06',
        todayTasks: [],
        todayEvents: [],
        financeSummary: 'income=5000, expense=1200',
      },
    });
    expect(financePrompt).toContain('income=5000');
  });
});

describe('LIO Server Validation, Prompt Grounding, Streaming & Voice', () => {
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

  it('sanitizes markdown and splits streaming sentences for English and Urdu TTS', () => {
    const spoken = sanitizeSpeechText(
      'Open **Settings** -> `Localization` or visit [Privacy](https://lifeos-01.ai.studio/privacy).'
    );
    expect(spoken).toBe('Open Settings, Localization or visit Privacy.');

    const enChunks = extractCompleteSpeechChunks(
      'Your average is 3.5 hours today. Next task starts at 4 PM! Ready'
    );
    expect(enChunks.sentences).toEqual([
      'Your average is 3.5 hours today.',
      'Next task starts at 4 PM!',
    ]);
    expect(enChunks.remainder).toBe(' Ready');

    const urChunks = extractCompleteSpeechChunks(
      'آپ کا دن منظم ہے۔ کیا آپ مزید مدد چاہتے ہیں؟ اگلا'
    );
    expect(urChunks.sentences).toEqual([
      'آپ کا دن منظم ہے۔',
      'کیا آپ مزید مدد چاہتے ہیں؟',
    ]);
    expect(urChunks.remainder).toBe(' اگلا');
  });

  it('flushes SSE headers and : open preamble immediately without buffering', async () => {
    vi.resetModules();
    vi.doMock('@google/genai', async () => {
      const actual = await vi.importActual<typeof import('@google/genai')>('@google/genai');
      return {
        ...actual,
        GoogleGenAI: class MockGoogleGenAI {
          models = {
            generateContentStream: async () =>
              (async function* () {
                yield { text: 'Hello ' };
                yield { text: 'world.' };
              })(),
          };
        },
      };
    });

    const origKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'test-fake-key-for-stream-unit-test';
    try {
      const { handleLioChatRequest } = await import('../server/handlers/lio.ts');

      const headers: Record<string, string> = {};
      const writes: string[] = [];
      let ended = false;
      const mockRes = Object.assign(new EventEmitter(), {
        statusCode: 200,
        writableEnded: false,
        writableFinished: false,
        destroyed: false,
        status(code: number) {
          this.statusCode = code;
          return this;
        },
        setHeader(k: string, v: string) {
          headers[k.toLowerCase()] = String(v);
        },
        flushHeaders: vi.fn(),
        flush: vi.fn(),
        write(chunk: string) {
          writes.push(chunk);
          return true;
        },
        end() {
          ended = true;
          this.writableEnded = true;
          this.writableFinished = true;
        },
        json() {
          return this;
        },
      });

      const mockReq = {
        user: { uid: 'uid_test', email: 'test@example.com' },
        body: { message: 'Hello LIO', locale: 'en', currentPath: '/app' },
      } as unknown as AuthenticatedRequest;

      await handleLioChatRequest(mockReq, mockRes as unknown as import('express').Response);

      expect(mockRes.statusCode).toBe(200);
      expect(headers['content-type']).toContain('text/event-stream');
      expect(headers['cache-control']).toBe('no-cache, no-transform');
      expect(headers['x-accel-buffering']).toBe('no');
      expect(headers['content-encoding']).toBe('none');
      expect(mockRes.flushHeaders).toHaveBeenCalledTimes(1);
      expect(writes[0]).toBe(': open\n\n');
      expect(writes.some((w) => w.includes('"delta":"Hello "'))).toBe(true);
      expect(writes.some((w) => w.includes('"delta":"world."'))).toBe(true);
      expect(writes.some((w) => w.includes('"done":true'))).toBe(true);
      expect(ended).toBe(true);
    } finally {
      if (origKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = origKey;
      vi.doUnmock('@google/genai');
    }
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
