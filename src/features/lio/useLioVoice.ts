import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getLanguageMeta, type LocaleCode } from '../../../shared/constants.ts';

export type LioVoiceLangMode = 'auto' | 'en-US' | 'ur-PK';

export const SILENCE_AUTO_SEND_MS = 1200;

export type LioMicErrorCode =
  | 'unsupported'
  | 'permission_denied'
  | 'no_microphone'
  | 'no_speech'
  | 'network'
  | 'failed';

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface BrowserSpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionResultList {
  readonly length: number;
  [index: number]: BrowserSpeechRecognitionResult;
}

interface BrowserSpeechRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: BrowserSpeechRecognitionResultList;
}

interface BrowserSpeechRecognitionErrorEvent extends Event {
  readonly error: string;
}

interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function sanitizeSpeechText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/\s*->\s*/g, ', ')
    .replace(/(^|\n)\s*>+\s?/g, '$1')
    .replace(/[*_~#]/g, ' ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .trim();
}

/**
 * Splits a streaming text buffer into speakable complete sentences/lines
 * (English ., !, ? and Urdu ۔, ؟ plus newlines) without breaking decimals like 3.5.
 */
export function extractCompleteSpeechChunks(buffer: string): {
  sentences: string[];
  remainder: string;
} {
  const sentences: string[] = [];
  let start = 0;

  for (let i = 0; i < buffer.length; i += 1) {
    const ch = buffer[i];
    const isLineBreak = ch === '\n';
    const isTerminator = ch === '.' || ch === '!' || ch === '?' || ch === '\u06D4' || ch === '\u061F';

    if (!isLineBreak && !isTerminator) continue;

    if (ch === '.') {
      const prev = i > 0 ? buffer[i - 1] : '';
      const next = i + 1 < buffer.length ? buffer[i + 1] : '';
      // Skip decimal numbers (e.g., 3.5) and wait if dot is at the exact end unless whitespace follows or length is unambiguous
      if (/\d/.test(prev) && /\d/.test(next)) {
        continue;
      }
      // If '.' is immediately followed by a non-space non-punctuation char (e.g. domain/decimal token), don't split yet
      if (next && !/[\s"')\]\u00BB]/.test(next)) {
        continue;
      }
    }

    const slice = buffer.slice(start, i + 1).trim();
    if (slice.length > 0) {
      sentences.push(slice);
    }
    start = i + 1;
  }

  return {
    sentences,
    remainder: buffer.slice(start),
  };
}

function detectSpeechBcp47(
  text: string,
  voiceLangMode: LioVoiceLangMode,
  appLocale: LocaleCode
): string {
  if (voiceLangMode !== 'auto') {
    return voiceLangMode;
  }
  // Detect Arabic/Urdu script characters so Urdu replies use an Urdu voice even on English UI
  if (/[\u0600-\u06FF]/.test(text)) {
    return appLocale === 'ar' ? 'ar-SA' : 'ur-PK';
  }
  return getLanguageMeta(appLocale).bcp47 || 'en-US';
}

function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  targetBcp47: string
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  const normalizedTarget = targetBcp47.toLowerCase();
  const langPrefix = normalizedTarget.split('-')[0];

  const exact = voices.find((v) => v.lang.toLowerCase() === normalizedTarget);
  if (exact) return exact;

  const sameLanguage = voices.find(
    (v) => v.lang.toLowerCase().startsWith(`${langPrefix}-`) || v.lang.toLowerCase() === langPrefix
  );
  if (sameLanguage) return sameLanguage;

  return voices.find((v) => v.default) ?? voices[0] ?? null;
}

interface UseLioVoiceOptions {
  appLocale: LocaleCode;
  onFinalTranscript: (transcript: string) => void;
}

export function useLioVoice({ appLocale, onFinalTranscript }: UseLioVoiceOptions) {
  const recognitionCtor = useMemo(() => getSpeechRecognitionCtor(), []);
  const sttSupported = Boolean(recognitionCtor);
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [voiceLangMode, setVoiceLangMode] = useState<LioVoiceLangMode>('auto');
  const [muted, setMuted] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [micError, setMicError] = useState<LioMicErrorCode | null>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const sessionFinalizedRef = useRef(false);
  const sessionCancelledRef = useRef(false);
  const committedTextRef = useRef('');
  const latestInterimRef = useRef('');

  const onFinalRef = useRef(onFinalTranscript);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const mountedRef = useRef(true);

  const speechSeqRef = useRef(0);
  const speechBufferRef = useRef('');
  const pendingUtterancesRef = useRef(0);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    const loadVoices = () => {
      if (ttsSupported) {
        voicesRef.current = window.speechSynthesis.getVoices();
      }
    };
    loadVoices();
    if (ttsSupported) {
      window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    }

    return () => {
      mountedRef.current = false;
      clearSilenceTimer();
      sessionCancelledRef.current = true;
      if (ttsSupported) {
        window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
        window.speechSynthesis.cancel();
      }
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [clearSilenceTimer, ttsSupported]);

  const enqueueSentence = useCallback(
    (rawSentence: string, seq: number) => {
      if (!ttsSupported || muted || seq !== speechSeqRef.current) return;
      const clean = sanitizeSpeechText(rawSentence);
      if (!clean) return;

      const targetBcp47 = detectSpeechBcp47(clean, voiceLangMode, appLocale);
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.lang = targetBcp47;
      utterance.rate = 1.0;
      utterance.pitch = 1.02;

      const availableVoices =
        voicesRef.current.length > 0 ? voicesRef.current : window.speechSynthesis.getVoices();
      const chosen = pickBestVoice(availableVoices, targetBcp47);
      if (chosen) {
        utterance.voice = chosen;
      }

      pendingUtterancesRef.current += 1;
      if (mountedRef.current) {
        setIsSpeaking(true);
      }

      utterance.onstart = () => {
        if (mountedRef.current && seq === speechSeqRef.current) {
          setIsSpeaking(true);
        }
      };
      utterance.onend = () => {
        if (seq !== speechSeqRef.current) return;
        pendingUtterancesRef.current = Math.max(0, pendingUtterancesRef.current - 1);
        if (mountedRef.current && pendingUtterancesRef.current === 0) {
          setIsSpeaking(false);
        }
      };
      utterance.onerror = () => {
        if (seq !== speechSeqRef.current) return;
        pendingUtterancesRef.current = Math.max(0, pendingUtterancesRef.current - 1);
        if (mountedRef.current && pendingUtterancesRef.current === 0) {
          setIsSpeaking(false);
        }
      };

      window.speechSynthesis.speak(utterance);
    },
    [appLocale, muted, ttsSupported, voiceLangMode]
  );

  const stopSpeaking = useCallback(() => {
    speechSeqRef.current += 1;
    speechBufferRef.current = '';
    pendingUtterancesRef.current = 0;
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    if (mountedRef.current) {
      setIsSpeaking(false);
    }
  }, [ttsSupported]);

  const startSpeechStream = useCallback(() => {
    speechSeqRef.current += 1;
    speechBufferRef.current = '';
    pendingUtterancesRef.current = 0;
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    if (mountedRef.current) {
      setIsSpeaking(false);
    }
  }, [ttsSupported]);

  const pushSpeechDelta = useCallback(
    (delta: string) => {
      if (!ttsSupported || muted || !delta) return;
      speechBufferRef.current += delta;
      const { sentences, remainder } = extractCompleteSpeechChunks(speechBufferRef.current);
      speechBufferRef.current = remainder;
      const seq = speechSeqRef.current;
      for (const sentence of sentences) {
        enqueueSentence(sentence, seq);
      }
    },
    [enqueueSentence, muted, ttsSupported]
  );

  const flushSpeechStream = useCallback(() => {
    const leftover = speechBufferRef.current.trim();
    speechBufferRef.current = '';
    if (!ttsSupported || muted || !leftover) return;
    enqueueSentence(leftover, speechSeqRef.current);
  }, [enqueueSentence, muted, ttsSupported]);

  const speak = useCallback(
    (rawText: string) => {
      if (!ttsSupported || muted) return;
      startSpeechStream();
      const { sentences, remainder } = extractCompleteSpeechChunks(rawText);
      const seq = speechSeqRef.current;
      for (const sentence of sentences) {
        enqueueSentence(sentence, seq);
      }
      if (remainder.trim()) {
        enqueueSentence(remainder.trim(), seq);
      }
    },
    [enqueueSentence, muted, startSpeechStream, ttsSupported]
  );

  const finalizeAndSendCapturedSpeech = useCallback(() => {
    if (sessionFinalizedRef.current || sessionCancelledRef.current) return;
    clearSilenceTimer();

    const fullTranscript = [committedTextRef.current, latestInterimRef.current]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!fullTranscript) return;

    sessionFinalizedRef.current = true;
    committedTextRef.current = '';
    latestInterimRef.current = '';

    try {
      recognitionRef.current?.stop();
    } catch {
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore stop errors
      }
    }

    if (mountedRef.current) {
      setIsListening(false);
      setInterimTranscript('');
    }
    onFinalRef.current(fullTranscript);
  }, [clearSilenceTimer]);

  const stopListening = useCallback(() => {
    clearSilenceTimer();
    const hadSpeech = [committedTextRef.current, latestInterimRef.current].join('').trim().length > 0;
    if (hadSpeech && !sessionFinalizedRef.current) {
      finalizeAndSendCapturedSpeech();
      return;
    }

    sessionCancelledRef.current = true;
    try {
      recognitionRef.current?.abort();
    } catch {
      // Ignore already-stopped instance
    }
    if (mountedRef.current) {
      setIsListening(false);
      setInterimTranscript('');
    }
  }, [clearSilenceTimer, finalizeAndSendCapturedSpeech]);

  const startListening = useCallback(() => {
    if (!recognitionCtor) {
      setMicError('unsupported');
      return;
    }

    // Stop any playing voice response so microphone hears the user cleanly
    stopSpeaking();
    clearSilenceTimer();
    setMicError(null);
    setInterimTranscript('');

    sessionFinalizedRef.current = false;
    sessionCancelledRef.current = false;
    committedTextRef.current = '';
    latestInterimRef.current = '';

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore already-stopped instance
      }
    }

    try {
      const recognition = new recognitionCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang =
        voiceLangMode === 'auto'
          ? getLanguageMeta(appLocale).bcp47 || 'en-US'
          : voiceLangMode;

      recognition.onstart = () => {
        if (!mountedRef.current) return;
        setIsListening(true);
      };

      recognition.onresult = (event: BrowserSpeechRecognitionEvent) => {
        if (!mountedRef.current || sessionFinalizedRef.current || sessionCancelledRef.current) {
          return;
        }

        let committed = '';
        let interim = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? '';
          if (result.isFinal) {
            committed = `${committed} ${text}`.trim();
          } else {
            interim = `${interim} ${text}`.trim();
          }
        }

        committedTextRef.current = committed;
        latestInterimRef.current = interim;

        const combinedPreview = [committed, interim]
          .filter(Boolean)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();

        setInterimTranscript(combinedPreview);

        if (combinedPreview.length > 0) {
          clearSilenceTimer();
          silenceTimerRef.current = window.setTimeout(() => {
            finalizeAndSendCapturedSpeech();
          }, SILENCE_AUTO_SEND_MS);
        }
      };

      recognition.onerror = (event: BrowserSpeechRecognitionErrorEvent) => {
        if (!mountedRef.current) return;
        clearSilenceTimer();
        const code = event.error;
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setMicError('permission_denied');
        } else if (code === 'audio-capture') {
          setMicError('no_microphone');
        } else if (code === 'no-speech') {
          setMicError('no_speech');
        } else if (code === 'network') {
          setMicError('network');
        } else if (code !== 'aborted') {
          setMicError('failed');
        }
        setIsListening(false);
        setInterimTranscript('');
      };

      recognition.onend = () => {
        if (!mountedRef.current) return;
        clearSilenceTimer();
        setIsListening(false);
        setInterimTranscript('');
        if (!sessionFinalizedRef.current && !sessionCancelledRef.current) {
          finalizeAndSendCapturedSpeech();
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      clearSilenceTimer();
      setMicError('failed');
      setIsListening(false);
    }
  }, [
    appLocale,
    clearSilenceTimer,
    finalizeAndSendCapturedSpeech,
    recognitionCtor,
    stopSpeaking,
    voiceLangMode,
  ]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (next) {
        stopSpeaking();
      }
      return next;
    });
  }, [stopSpeaking]);

  return {
    sttSupported,
    ttsSupported,
    voiceLangMode,
    setVoiceLangMode,
    muted,
    toggleMute,
    isListening,
    isSpeaking,
    interimTranscript,
    micError,
    clearMicError: () => setMicError(null),
    startListening,
    stopListening,
    speak,
    startSpeechStream,
    pushSpeechDelta,
    flushSpeechStream,
    stopSpeaking,
  };
}
