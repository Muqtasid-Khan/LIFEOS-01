import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getLanguageMeta, type LocaleCode } from '../../../shared/constants.ts';

export type LioVoiceLangMode = 'auto' | 'en-US' | 'ur-PK';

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

  const sameLanguage = voices.find((v) => v.lang.toLowerCase().startsWith(`${langPrefix}-`) || v.lang.toLowerCase() === langPrefix);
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
  const onFinalRef = useRef(onFinalTranscript);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    mountedRef.current = true;
    if (!ttsSupported) return;

    const loadVoices = () => {
      voicesRef.current = window.speechSynthesis.getVoices();
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);

    return () => {
      mountedRef.current = false;
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      window.speechSynthesis.cancel();
      recognitionRef.current?.abort();
    };
  }, [ttsSupported]);

  const stopSpeaking = useCallback(() => {
    if (!ttsSupported) return;
    window.speechSynthesis.cancel();
    if (mountedRef.current) {
      setIsSpeaking(false);
    }
  }, [ttsSupported]);

  const speak = useCallback(
    (rawText: string) => {
      if (!ttsSupported || muted) return;
      const clean = sanitizeSpeechText(rawText);
      if (!clean) return;

      window.speechSynthesis.cancel();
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

      utterance.onstart = () => {
        if (mountedRef.current) setIsSpeaking(true);
      };
      utterance.onend = () => {
        if (mountedRef.current) setIsSpeaking(false);
      };
      utterance.onerror = () => {
        if (mountedRef.current) setIsSpeaking(false);
      };

      window.speechSynthesis.speak(utterance);
    },
    [appLocale, muted, ttsSupported, voiceLangMode]
  );

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      recognitionRef.current?.abort();
    }
    if (mountedRef.current) {
      setIsListening(false);
      setInterimTranscript('');
    }
  }, []);

  const startListening = useCallback(() => {
    if (!recognitionCtor) {
      setMicError('unsupported');
      return;
    }

    // Stop any playing voice response so microphone hears the user cleanly
    stopSpeaking();
    setMicError(null);
    setInterimTranscript('');

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore already-stopped instance
      }
    }

    try {
      const recognition = new recognitionCtor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang =
        voiceLangMode === 'auto'
          ? getLanguageMeta(appLocale).bcp47 || 'en-US'
          : voiceLangMode;

      let committedText = '';

      recognition.onstart = () => {
        if (!mountedRef.current) return;
        setIsListening(true);
      };

      recognition.onresult = (event: BrowserSpeechRecognitionEvent) => {
        if (!mountedRef.current) return;
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? '';
          if (result.isFinal) {
            committedText = `${committedText} ${text}`.trim();
          } else {
            interim = `${interim} ${text}`.trim();
          }
        }
        setInterimTranscript(interim);
      };

      recognition.onerror = (event: BrowserSpeechRecognitionErrorEvent) => {
        if (!mountedRef.current) return;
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
        setIsListening(false);
        setInterimTranscript('');
        if (committedText.trim().length > 0) {
          onFinalRef.current(committedText.trim());
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setMicError('failed');
      setIsListening(false);
    }
  }, [appLocale, recognitionCtor, stopSpeaking, voiceLangMode]);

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
    stopSpeaking,
  };
}
