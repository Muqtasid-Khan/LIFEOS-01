import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import {
  ArrowRight,
  MessageSquare,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { normalizeLocaleCode } from '../../../shared/constants.ts';
import {
  detectNeededSensitiveCategories,
  selectRelevantTasksForToday,
  shouldIncludeSensitiveContext,
} from '../../../shared/lioContextFilter.ts';
import {
  getPageContextSummary,
  isValidLifeosRoute,
} from '../../../shared/lioKnowledge.ts';
import type {
  CalendarEventInput,
  FinanceTransactionInput,
  NoteItemInput,
  TaskItemInput,
} from '../../../shared/schemas.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { useUser } from '../../app/UserContext.tsx';
import { classifyAssistantApiError } from '../../lib/assistantStatus.ts';
import { subscribeTasks, type WithId } from '../../lib/db.ts';
import { subscribeEvents } from '../../lib/dbCollections.ts';
import { db } from '../../lib/firebase.ts';
import { expandEventInstances } from '../../lib/recurrence.ts';
import { LioRobotAvatar, type LioAvatarState } from './LioRobotAvatar.tsx';
import { useLioVoice, type LioVoiceLangMode } from './useLioVoice.ts';

interface SuggestedRouteLink {
  path: string;
  labelKey: string;
}

interface LioMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestedRoutes?: SuggestedRouteLink[];
  isError?: boolean;
}

interface LioCompanionPanelProps {
  open: boolean;
  onClose: () => void;
  onStateChange: (state: LioAvatarState) => void;
}

function makeMessageId(): string {
  return `lio_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function LioCompanionPanel({
  open,
  onClose,
  onStateChange,
}: LioCompanionPanelProps) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const {
    profile,
    modulesSettings,
    spiritual,
    aiSettings,
    securityPins,
    isOnline,
    assistantStatus,
  } = useUser();
  const location = useLocation();
  const navigate = useNavigate();

  const activeLocale =
    profile?.locale ?? normalizeLocaleCode(i18n.resolvedLanguage || i18n.language) ?? 'en';

  const [interactionMode, setInteractionMode] = useState<'voice' | 'text'>('voice');
  const [messages, setMessages] = useState<LioMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [respondingFlash, setRespondingFlash] = useState(false);

  // Cached schedule & task snapshots subscribed once while panel is open (0 reads per message)
  const [cachedTasks, setCachedTasks] = useState<Array<WithId<TaskItemInput>>>([]);
  const [cachedEvents, setCachedEvents] = useState<Array<WithId<CalendarEventInput>>>([]);
  const financeSessionCacheRef = useRef<{ uid: string; summary: string } | null>(null);
  const journalSessionCacheRef = useRef<{ uid: string; summary: string } | null>(null);

  const streamAbortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sendMessageRef = useRef<(text: string, fromVoice: boolean) => Promise<void>>(async () => {});

  const aiEnabled = aiSettings?.enabled ?? true;
  const allowedCategories = useMemo(
    () => aiSettings?.allowedCategories ?? ['tasks', 'calendar', 'goals', 'habits', 'study'],
    [aiSettings?.allowedCategories]
  );

  useEffect(() => {
    if (!open || !user || !aiEnabled) {
      return;
    }
    const unsubs: Array<() => void> = [];
    if (allowedCategories.includes('tasks')) {
      unsubs.push(subscribeTasks(user.uid, setCachedTasks, () => setCachedTasks([])));
    } else {
      setCachedTasks([]);
    }
    if (allowedCategories.includes('calendar')) {
      unsubs.push(subscribeEvents(user.uid, setCachedEvents));
    } else {
      setCachedEvents([]);
    }
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [aiEnabled, allowedCategories, open, user]);

  useEffect(() => {
    financeSessionCacheRef.current = null;
    journalSessionCacheRef.current = null;
  }, [user?.uid, open]);

  const handleVoiceTranscript = useCallback((transcript: string) => {
    setInputValue(transcript);
    void sendMessageRef.current(transcript, true);
  }, []);

  const voice = useLioVoice({
    appLocale: activeLocale,
    onFinalTranscript: handleVoiceTranscript,
  });

  const isServiceUnavailable =
    !isOnline ||
    (Boolean(user) &&
      (assistantStatus === 'not_configured' || assistantStatus === 'server_unavailable'));

  const avatarState: LioAvatarState = useMemo(() => {
    if (isServiceUnavailable) return 'offline';
    if (voice.isListening) return 'listening';
    if (isStreaming) return 'thinking';
    if (voice.isSpeaking) return 'speaking';
    if (respondingFlash) return 'responding';
    return 'idle';
  }, [isServiceUnavailable, isStreaming, respondingFlash, voice.isListening, voice.isSpeaking]);

  useEffect(() => {
    onStateChange(avatarState);
  }, [avatarState, onStateChange]);

  const { stopListening, stopSpeaking } = voice;

  // Cancel active speech & in-flight stream when panel closes or component unmounts
  useEffect(() => {
    if (!open) {
      stopListening();
      stopSpeaking();
      streamAbortRef.current?.abort();
    }
  }, [open, stopListening, stopSpeaking]);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, voice.interimTranscript, open]);

  const buildScopedContext = useCallback(
    async (queryText: string) => {
      if (!user || !aiEnabled) return undefined;

      const todayIso = getLocalTodayIso();
      const todayTasks = selectRelevantTasksForToday(cachedTasks, todayIso, allowedCategories, 8);

      const todayEvents = allowedCategories.includes('calendar')
        ? cachedEvents
            .flatMap((ev) => expandEventInstances(ev.id, ev.data, todayIso, todayIso))
            .sort((a, b) => a.startIso.localeCompare(b.startIso))
            .slice(0, 8)
            .map((ev) => ({
              title: ev.title.slice(0, 160),
              startHhmm: ev.allDay ? '00:00' : ev.startIso.slice(11, 16),
              endHhmm: ev.allDay ? '23:59' : ev.endIso.slice(11, 16),
              allDay: ev.allDay,
            }))
        : [];

      const needed = detectNeededSensitiveCategories(queryText);

      let spiritualSummary: string | undefined;
      if (
        needed.has('spiritual') &&
        shouldIncludeSensitiveContext('spiritual', allowedCategories, queryText) &&
        spiritual &&
        spiritual.mode !== 'none'
      ) {
        const parts = [`mode=${spiritual.mode}`];
        if (spiritual.cityName) parts.push(`city=${spiritual.cityName}`);
        if (spiritual.quranTotalPages && spiritual.quranCurrentPage !== undefined) {
          parts.push(`quran=${spiritual.quranCurrentPage}/${spiritual.quranTotalPages}`);
        }
        spiritualSummary = parts.join(', ').slice(0, 280);
      }

      let financeSummary: string | undefined;
      if (
        needed.has('finance') &&
        shouldIncludeSensitiveContext('finance', allowedCategories, queryText) &&
        !securityPins?.financePinHash
      ) {
        if (financeSessionCacheRef.current?.uid === user.uid) {
          financeSummary = financeSessionCacheRef.current.summary;
        } else {
          try {
            const snap = await getDocs(
              query(
                collection(db, 'users', user.uid, 'financeTransactions'),
                where('uid', '==', user.uid),
                orderBy('dateIso', 'desc'),
                limit(25)
              )
            );
            let incomeMinor = 0;
            let expenseMinor = 0;
            for (const docSnap of snap.docs) {
              const tx = docSnap.data() as FinanceTransactionInput;
              if (tx.txType === 'income') incomeMinor += tx.amountMinor;
              else if (tx.txType === 'expense') expenseMinor += tx.amountMinor;
            }
            const summary = `recentTx=${snap.docs.length}, income=${(incomeMinor / 100).toFixed(0)}, expense=${(expenseMinor / 100).toFixed(0)}`;
            financeSessionCacheRef.current = { uid: user.uid, summary };
            financeSummary = summary;
          } catch {
            // Optional summary failed; proceed without blocking chat
          }
        }
      }

      let journalSummary: string | undefined;
      if (
        needed.has('journal') &&
        shouldIncludeSensitiveContext('journal', allowedCategories, queryText) &&
        !securityPins?.journalPinHash
      ) {
        if (journalSessionCacheRef.current?.uid === user.uid) {
          journalSummary = journalSessionCacheRef.current.summary;
        } else {
          try {
            const snap = await getDocs(
              query(
                collection(db, 'users', user.uid, 'notes'),
                where('uid', '==', user.uid),
                orderBy('dateIso', 'desc'),
                limit(10)
              )
            );
            const titles = snap.docs
              .map((d) => (d.data() as NoteItemInput).title)
              .filter(Boolean)
              .slice(0, 4);
            const summary =
              titles.length > 0
                ? `recentNotes(${snap.docs.length}): ${titles.join('; ')}`.slice(0, 280)
                : 'No recent notes';
            journalSessionCacheRef.current = { uid: user.uid, summary };
            journalSummary = summary;
          } catch {
            // Optional summary failed; proceed without blocking chat
          }
        }
      }

      if (
        todayTasks.length === 0 &&
        todayEvents.length === 0 &&
        !spiritualSummary &&
        !financeSummary &&
        !journalSummary
      ) {
        return undefined;
      }

      return {
        todayIso,
        todayTasks,
        todayEvents,
        spiritualSummary,
        financeSummary,
        journalSummary,
      };
    },
    [
      aiEnabled,
      allowedCategories,
      cachedEvents,
      cachedTasks,
      securityPins?.financePinHash,
      securityPins?.journalPinHash,
      spiritual,
      user,
    ]
  );

  const sendMessage = useCallback(
    async (rawText: string, fromVoice: boolean) => {
      const trimmed = rawText.trim();
      if (!trimmed || isStreaming) return;

      voice.clearMicError();
      voice.stopSpeaking();
      setInputValue('');

      if (!user) {
        const userMsg: LioMessage = {
          id: makeMessageId(),
          role: 'user',
          text: trimmed,
        };
        const guestReply: LioMessage = {
          id: makeMessageId(),
          role: 'assistant',
          text: t('lio.signInRequiredReply'),
          suggestedRoutes: [
            { path: '/auth/signin', labelKey: 'lio.routes.signIn' },
            { path: '/auth/register', labelKey: 'lio.routes.register' },
            { path: '/privacy', labelKey: 'lio.routes.privacy' },
          ],
        };
        setMessages((prev) => [...prev, userMsg, guestReply]);
        if (fromVoice || (interactionMode === 'voice' && !voice.muted)) {
          voice.speak(guestReply.text);
        }
        return;
      }

      if (!isOnline) {
        setMessages((prev) => [
          ...prev,
          { id: makeMessageId(), role: 'user', text: trimmed },
          { id: makeMessageId(), role: 'assistant', text: t('lio.errors.offline'), isError: true },
        ]);
        return;
      }

      if (assistantStatus === 'not_configured') {
        setMessages((prev) => [
          ...prev,
          { id: makeMessageId(), role: 'user', text: trimmed },
          { id: makeMessageId(), role: 'assistant', text: t('lio.errors.unavailable'), isError: true },
        ]);
        return;
      }

      const historySnapshot = messages
        .filter((m) => !m.isError && m.text.trim().length > 0)
        .slice(-10)
        .map((m) => ({
          role: m.role,
          text: m.text.slice(0, 1500),
        }));

      const userMsgId = makeMessageId();
      const assistantMsgId = makeMessageId();

      // Instant optimistic append + typing indicator before token/network completes
      setMessages((prev) => [
        ...prev,
        { id: userMsgId, role: 'user', text: trimmed },
        { id: assistantMsgId, role: 'assistant', text: '' },
      ]);
      setIsStreaming(true);

      const abortController = new AbortController();
      streamAbortRef.current = abortController;

      let accumulated = '';
      let suggestedRoutes: SuggestedRouteLink[] = [];
      let streamErrorMessage: string | null = null;
      const shouldSpeakIntent = fromVoice || (interactionMode === 'voice' && !voice.muted);
      let speechStreamStarted = false;

      try {
        const [token, scopedContext] = await Promise.all([
          user.getIdToken(),
          buildScopedContext(trimmed),
        ]);

        if (abortController.signal.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }

        const res = await fetch('/api/lio/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            message: trimmed.slice(0, 1000),
            history: historySnapshot,
            locale: activeLocale,
            currentPath: location.pathname.slice(0, 120),
            enabledModules: modulesSettings?.enabledModules,
            context: scopedContext,
          }),
          signal: abortController.signal,
        });

        if (!res.ok) {
          const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
          const kind = classifyAssistantApiError(res.status, errBody);
          if (kind === 'not_configured') {
            throw new Error(t('lio.errors.unavailable'));
          }
          if (kind === 'rate_limited') {
            throw new Error(t('lio.errors.rateLimited'));
          }
          if (kind === 'unauthorized') {
            throw new Error(t('lio.signInRequiredReply'));
          }
          throw new Error(t('assistant.serverUnavailable'));
        }

        const reader = res.body?.getReader();
        if (!reader) {
          throw new Error(t('assistant.serverUnavailable'));
        }

        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const jsonText = line.slice(5).trim();
            if (!jsonText) continue;

            try {
              const evt = JSON.parse(jsonText) as {
                delta?: string;
                done?: boolean;
                suggestedRoutes?: SuggestedRouteLink[];
                error?: string;
              };

              if (typeof evt.delta === 'string' && evt.delta.length > 0) {
                accumulated += evt.delta;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMsgId ? { ...m, text: accumulated } : m
                  )
                );
                if (shouldSpeakIntent && !streamErrorMessage) {
                  if (!speechStreamStarted) {
                    voice.startSpeechStream();
                    speechStreamStarted = true;
                  }
                  voice.pushSpeechDelta(evt.delta);
                }
              }

              if (Array.isArray(evt.suggestedRoutes)) {
                suggestedRoutes = evt.suggestedRoutes.filter(
                  (r) => r && typeof r.path === 'string' && isValidLifeosRoute(r.path)
                );
              }

              if (evt.error) {
                streamErrorMessage =
                  evt.error === 'assistant_not_configured'
                    ? t('lio.errors.unavailable')
                    : t('assistant.serverUnavailable');
                voice.stopSpeaking();
              }
            } catch {
              // Ignore malformed partial frame
            }
          }
        }

        if (streamErrorMessage && !accumulated) {
          voice.stopSpeaking();
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, text: streamErrorMessage!, isError: true }
                : m
            )
          );
        } else {
          const finalText = accumulated.trim() || t('lio.errors.failed');
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    text: finalText,
                    suggestedRoutes: suggestedRoutes.length > 0 ? suggestedRoutes : undefined,
                  }
                : m
            )
          );

          setRespondingFlash(true);
          window.setTimeout(() => setRespondingFlash(false), 600);

          if (!streamErrorMessage && speechStreamStarted) {
            voice.flushSpeechStream();
          }
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          voice.stopSpeaking();
          if (!accumulated.trim()) {
            setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId));
          }
        } else {
          voice.stopSpeaking();
          const rawMessage = err instanceof Error ? err.message : '';
          const knownMessages = new Set([
            t('lio.errors.unavailable'),
            t('lio.errors.rateLimited'),
            t('lio.signInRequiredReply'),
            t('assistant.serverUnavailable'),
          ]);
          const msg = knownMessages.has(rawMessage) ? rawMessage : t('assistant.serverUnavailable');
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, text: msg, isError: true } : m
            )
          );
        }
      } finally {
        streamAbortRef.current = null;
        setIsStreaming(false);
      }
    },
    [
      activeLocale,
      assistantStatus,
      buildScopedContext,
      interactionMode,
      isOnline,
      isStreaming,
      location.pathname,
      messages,
      modulesSettings?.enabledModules,
      t,
      user,
      voice,
    ]
  );

  useEffect(() => {
    sendMessageRef.current = sendMessage;
  }, [sendMessage]);

  const statusText = useMemo(() => {
    if (avatarState === 'offline') return t('lio.status.offline');
    if (avatarState === 'listening') return t('lio.status.listening');
    if (avatarState === 'thinking') return t('lio.status.thinking');
    if (avatarState === 'speaking') return t('lio.status.speaking');
    return t('lio.status.online');
  }, [avatarState, t]);

  const currentPageEntry = getPageContextSummary(location.pathname);

  const quickPrompts = user
    ? [
        t('lio.prompts.thisPage'),
        t('lio.prompts.organizeDay'),
        t('lio.prompts.settings'),
      ]
    : [
        t('lio.prompts.whatIsLifeos'),
        t('lio.prompts.howToStart'),
      ];

  const handleNavigate = (path: string) => {
    if (!isValidLifeosRoute(path)) return;
    navigate(path);
  };

  const micErrorLabel = voice.micError ? t(`lio.micErrors.${voice.micError}`) : null;
  const showVoiceUnsupportedNotice =
    !voice.sttSupported || (!voice.ttsSupported && interactionMode === 'voice');

  const positionClass = location.pathname.startsWith('/app')
    ? 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-6'
    : 'bottom-[calc(1.25rem+env(safe-area-inset-bottom))] md:bottom-6';

  if (!open) return null;

  return (
    <section
      role="dialog"
      aria-label={t('lio.fullName')}
      className={`fixed end-4 md:end-6 ${positionClass} z-40 flex w-[calc(100vw-2rem)] sm:w-[392px] max-h-[min(74dvh,560px)] flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-elevated)] animate-modal-enter`}
    >
      {/* Editorial Forest Header */}
      <header className="surface-forest-editorial flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3 text-[#F5F1E8]">
        <div className="flex items-center gap-2.5 min-w-0">
          <LioRobotAvatar state={avatarState} size="header" className="shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-semibold tracking-wide text-[#F5F1E8] truncate">
                {t('lio.name')}
              </h2>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#D8C5A5] whitespace-nowrap">
                <span
                  className={`h-2 w-2 rounded-full ${
                    avatarState === 'offline'
                      ? 'bg-[#8E968E]'
                      : avatarState === 'listening'
                        ? 'bg-[#F5E7C8]'
                        : 'bg-[#86D3A5]'
                  }`}
                />
                {statusText}
              </span>
            </div>
            <p className="text-[11px] text-[#D8C5A5]/85 truncate">{t('lio.fullName')}</p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() =>
              setInteractionMode((prev) => (prev === 'voice' ? 'text' : 'voice'))
            }
            aria-label={
              interactionMode === 'voice'
                ? t('lio.controls.switchToText')
                : t('lio.controls.switchToVoice')
            }
            title={
              interactionMode === 'voice'
                ? t('lio.controls.voiceMode')
                : t('lio.controls.textMode')
            }
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2 text-[11px] font-medium text-[#F5F1E8] hover:bg-white/15 transition-colors cursor-pointer"
          >
            {interactionMode === 'voice' ? (
              <Mic className="h-3.5 w-3.5 text-[#D8C5A5]" />
            ) : (
              <MessageSquare className="h-3.5 w-3.5 text-[#D8C5A5]" />
            )}
            <span className="hidden sm:inline">
              {interactionMode === 'voice'
                ? t('lio.controls.voiceMode')
                : t('lio.controls.textMode')}
            </span>
          </button>

          <button
            type="button"
            onClick={voice.toggleMute}
            aria-label={voice.muted ? t('lio.controls.unmute') : t('lio.controls.mute')}
            title={voice.muted ? t('lio.controls.unmute') : t('lio.controls.mute')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#F5F1E8]/85 hover:bg-white/12 transition-colors cursor-pointer"
          >
            {voice.muted ? (
              <VolumeX className="h-4 w-4 text-[#D8C5A5]/80" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                streamAbortRef.current?.abort();
                voice.stopSpeaking();
                setMessages([]);
              }}
              aria-label={t('lio.controls.newChat')}
              title={t('lio.controls.newChat')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#F5F1E8]/80 hover:bg-white/12 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label={t('lio.controls.close')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#F5F1E8]/85 hover:bg-white/12 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Voice Language Strip (compact EN / UR / Auto switch) */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/55 px-3.5 py-1.5 text-[11px] text-[var(--text-secondary)]">
        <span className="truncate">
          {currentPageEntry
            ? t('lio.contextLabel', { page: t(currentPageEntry.labelKey) })
            : t('lio.fullName')}
        </span>

        <div className="flex items-center gap-1 shrink-0">
          <label htmlFor="lio-voice-lang" className="sr-only">
            {t('lio.controls.voiceLanguage')}
          </label>
          <select
            id="lio-voice-lang"
            value={voice.voiceLangMode}
            onChange={(e) => voice.setVoiceLangMode(e.target.value as LioVoiceLangMode)}
            className="h-6 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 text-[11px] text-[var(--text-primary)] cursor-pointer"
          >
            <option value="auto">{t('lio.voiceLang.auto')}</option>
            <option value="en-US">{t('lio.voiceLang.en')}</option>
            <option value="ur-PK">{t('lio.voiceLang.ur')}</option>
          </select>

          {voice.isSpeaking && (
            <button
              type="button"
              onClick={voice.stopSpeaking}
              className="inline-flex h-6 items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--accent-text)] hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              <span>{t('lio.controls.stopSpeaking')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Clear inline fallback when browser lacks Web Speech API support */}
      {showVoiceUnsupportedNotice && (
        <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/75 px-3.5 py-1.5 text-[11px] text-[var(--text-secondary)]">
          {t('lio.voiceUnsupportedFallback')}
        </div>
      )}

      {/* Conversation Area */}
      <div
        className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3 space-y-3"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-sm leading-relaxed text-[var(--text-primary)]">
              <p className="font-medium text-[var(--accent-text)]">
                {user ? t('lio.welcomeSignedIn') : t('lio.welcomeGuest')}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {t('lio.welcomeHint')}
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt, false)}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-start text-xs text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)] transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {!user && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => handleNavigate('/auth/signin')}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-medium text-[var(--accent-on-primary)] hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer"
                >
                  <span>{t('lio.signInCta')}</span>
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                </button>
              </div>
            )}
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-on-primary)] rounded-ee-sm'
                    : msg.isError
                      ? 'border border-[var(--status-danger)]/40 bg-[var(--bg-canvas)] text-[var(--status-danger)] rounded-es-sm'
                      : 'border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] rounded-es-sm'
                }`}
              >
                {msg.text ? (
                  msg.text
                ) : isStreaming && msg.role === 'assistant' ? (
                  <span
                    className="inline-flex items-center gap-1.5 py-1"
                    aria-label={t('lio.typingIndicator')}
                  >
                    <span className="h-2 w-2 rounded-full bg-[var(--accent-text)]/70 animate-bounce [animation-delay:-0.24s]" />
                    <span className="h-2 w-2 rounded-full bg-[var(--accent-text)]/70 animate-bounce [animation-delay:-0.12s]" />
                    <span className="h-2 w-2 rounded-full bg-[var(--accent-text)]/70 animate-bounce" />
                    <span className="sr-only">{t('lio.typingIndicator')}</span>
                  </span>
                ) : (
                  ''
                )}
              </div>

              {msg.suggestedRoutes && msg.suggestedRoutes.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {msg.suggestedRoutes.map((route) => (
                    <button
                      key={route.path}
                      type="button"
                      onClick={() => handleNavigate(route.path)}
                      className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-text)] hover:bg-[var(--accent-soft)] transition-colors cursor-pointer"
                    >
                      <span>{t('lio.openRoute', { route: t(route.labelKey) })}</span>
                      <ArrowRight className="h-3 w-3 rtl:rotate-180" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))
        )}

        {/* Live Voice Listening Feedback */}
        {voice.isListening && (
          <div className="rounded-xl border border-[var(--sand-accent)]/60 bg-[var(--sand-soft)]/50 px-3 py-2 text-xs text-[var(--text-primary)]">
            <span className="font-medium text-[var(--accent-text)]">
              {t('lio.status.listening')}
            </span>
            {voice.interimTranscript ? ` — ${voice.interimTranscript}` : '...'}
          </div>
        )}

        {micErrorLabel && (
          <div className="rounded-xl border border-[var(--status-warning)]/40 bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
            {micErrorLabel}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input & Voice Controls Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(inputValue, false);
        }}
        className="flex items-center gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3"
      >
        <button
          type="button"
          onClick={() => {
            if (voice.isListening) {
              voice.stopListening();
            } else {
              voice.startListening();
            }
          }}
          disabled={!voice.sttSupported || isServiceUnavailable}
          aria-label={
            voice.isListening ? t('lio.controls.stopListening') : t('lio.controls.startListening')
          }
          title={
            !voice.sttSupported
              ? t('lio.micErrors.unsupported')
              : voice.isListening
                ? t('lio.controls.stopListening')
                : t('lio.controls.startListening')
          }
          className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
            voice.isListening
              ? 'border-[var(--sand-accent)] bg-[var(--accent-primary)] text-[#F5F1E8]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
          }`}
        >
          {voice.isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>

        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder={t('lio.inputPlaceholder')}
          maxLength={1000}
          disabled={isStreaming}
          className="h-11 min-w-0 flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none disabled:opacity-60"
        />

        {isStreaming ? (
          <button
            type="button"
            onClick={() => {
              streamAbortRef.current?.abort();
              voice.stopSpeaking();
            }}
            aria-label={t('lio.controls.stopResponse')}
            title={t('lio.controls.stopResponse')}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-sand)] transition-colors cursor-pointer"
          >
            <Square className="h-4 w-4 fill-current" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!inputValue.trim()}
            aria-label={t('lio.controls.send')}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary)] hover:bg-[var(--accent-primary-hover)] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Send className="h-4 w-4 rtl:rotate-180" />
          </button>
        )}
      </form>
    </section>
  );
}
