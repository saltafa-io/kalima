'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mic, RotateCcw, Send, Square, Trash2 } from 'lucide-react';
import { MIN_REAL_AUDIO_BYTES } from '@/lib/ai/audio';

interface VoiceRecorderProps {
  onResult?: (result: string) => void;
  onRecordingChange: (isRecording: boolean) => void;
  onRecordingComplete?: (blob: Blob) => void;
  onSendRecording?: (blob: Blob) => void;
  isSending?: boolean;
  recordedAudio?: Blob | null;
  onDiscardRecording?: () => void;
  expectedText?: string;
  language?: string;
  maxDurationMs?: number;
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function triggerHaptic(ms: number = 10) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // Progressive enhancement only
  }
}

const DEFAULT_MAX_DURATION_MS = 60_000;

function getSupportedAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

export default function VoiceRecorder({
  onResult,
  onRecordingChange,
  onRecordingComplete,
  onSendRecording,
  isSending = false,
  recordedAudio,
  onDiscardRecording,
  expectedText,
  language = 'ar-SA',
  maxDurationMs = DEFAULT_MAX_DURATION_MS,
}: VoiceRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [internalBlob, setInternalBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const maxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const onResultRef = useRef(onResult);
  const onRecordingChangeRef = useRef(onRecordingChange);
  const onRecordingCompleteRef = useRef(onRecordingComplete);

  useEffect(() => {
    onResultRef.current = onResult;
    onRecordingChangeRef.current = onRecordingChange;
    onRecordingCompleteRef.current = onRecordingComplete;
  }, [onResult, onRecordingChange, onRecordingComplete]);

  // Sync controlled recordedAudio prop (clears preview when parent sends/resets audio)
  const activeBlob = recordedAudio === undefined ? internalBlob : recordedAudio;

  useEffect(() => {
    if (!activeBlob) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(activeBlob);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [activeBlob]);

  // Initialize optional SpeechRecognition without blocking MediaRecorder if absent
  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      const SpeechRecognitionImpl = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRecognitionImpl && (onResultRef.current || expectedText)) {
        const recog: SpeechRecognition = new SpeechRecognitionImpl();
        recog.lang = language;
        recog.interimResults = false;
        recog.maxAlternatives = 1;

        recog.onresult = (event: SpeechRecognitionEvent) => {
          try {
            const transcript = event.results?.[0]?.[0]?.transcript || '';
            if (transcript && onResultRef.current) {
              onResultRef.current(transcript);
            }
            setNotice(null);
          } catch (e) {
            console.error('onresult handler error', e);
          }
        };

        recog.onerror = (event: SpeechRecognitionErrorEvent) => {
          const code = event.error || 'unknown';
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            setError('Microphone permission was denied. Allow access and try again.');
            setIsRecording(false);
            onRecordingChangeRef.current(false);
            return;
          }
          // Non-fatal SpeechRecognition errors do not block MediaRecorder audio capture
          if (code === 'no-speech') {
            setNotice('No live transcript detected — your recorded audio will still be analyzed.');
          } else if (code !== 'aborted') {
            setNotice(`Live transcript unavailable (${code}); recorded audio will still be analyzed.`);
          }
        };

        recog.onend = () => {
          // Keep recording active if MediaRecorder is still capturing audio
          if (!recorderRef.current || recorderRef.current.state === 'inactive') {
            setIsRecording(false);
            onRecordingChangeRef.current(false);
          }
        };

        recognitionRef.current = recog;
      } else if (onResultRef.current || expectedText) {
        setNotice('Voice will be transcribed when you send.');
      }
    } catch (err) {
      console.error('SpeechRecognition init error', err);
      setNotice('Live speech-to-text could not initialize; audio recording remains available.');
    }

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onresult = null;
          recognitionRef.current.onend = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.stop();
        } catch {
          // Ignore cleanup errors
        }
        recognitionRef.current = null;
      }
    };
  }, [language, expectedText]);

  const clearTimers = () => {
    if (maxTimerRef.current) {
      clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
    if (elapsedTimerRef.current) {
      clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
  };

  const stopRecording = () => {
    clearTimers();
    triggerHaptic(8);
    try {
      if (recognitionRef.current && recognitionRef.current.stop) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {}
      }
    } catch (err) {
      console.error('Error stopping recording:', err);
    } finally {
      setIsRecording(false);
      onRecordingChangeRef.current(false);
    }
  };

  const startRecording = async () => {
    setError(null);
    setInternalBlob(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError('Audio recording is not supported in this browser.');
      return;
    }

    try {
      if (onRecordingCompleteRef.current && !recorderRef.current) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;

        const mimeType = getSupportedAudioMimeType();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);

        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            chunksRef.current.push(e.data);
          }
        };

        recorder.onstop = () => {
          try {
            const finalType = recorder.mimeType || mimeType || 'audio/webm';
            const blob = new Blob(chunksRef.current, { type: finalType });
            if (blob.size < MIN_REAL_AUDIO_BYTES) {
              setInternalBlob(null);
              setNotice('Recording was too short — tap Speak and talk for at least a second.');
              return;
            }
            setInternalBlob(blob);
            if (onRecordingCompleteRef.current) {
              onRecordingCompleteRef.current(blob);
            }
          } catch (e) {
            console.error('Error creating audio blob', e);
            setError('Could not finalize audio recording. Please try again.');
          } finally {
            chunksRef.current = [];
            recorderRef.current = null;
            if (streamRef.current) {
              streamRef.current.getTracks().forEach((track) => track.stop());
              streamRef.current = null;
            }
          }
        };

        recorderRef.current = recorder;
      }

      if (recognitionRef.current && recognitionRef.current.start) {
        try {
          recognitionRef.current.start();
        } catch {
          // Ignore if SpeechRecognition was already active
        }
      }

      if (recorderRef.current) {
        chunksRef.current = [];
        // Emit periodic chunks so Safari/iOS MP4 and short clips finalize cleanly.
        recorderRef.current.start(250);
      }

      clearTimers();
      setElapsedSec(0);
      elapsedTimerRef.current = setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
      maxTimerRef.current = setTimeout(() => {
        stopRecording();
        setNotice('Recording automatically stopped at the 60-second limit.');
      }, maxDurationMs);

      triggerHaptic(12);
      setIsRecording(true);
      onRecordingChangeRef.current(true);
    } catch (err) {
      console.error('Error starting recording:', err);
      setError('Could not access your microphone. Check permissions and try again.');
      setIsRecording(false);
      onRecordingChangeRef.current(false);
    }
  };

  // Release microphone stream tracks and timers on unmount
  useEffect(() => {
    return () => {
      clearTimers();
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {}
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const handleDiscard = () => {
    setInternalBlob(null);
    onDiscardRecording?.();
  };

  if (error) {
    return (
      <div
        role="alert"
        className="p-3 bg-[var(--danger-soft)] border border-[var(--danger-border)] rounded-xl text-[var(--danger-ink)] text-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 w-full"
      >
        <div>
          <p className="font-semibold">{error}</p>
          <p className="text-xs mt-0.5 opacity-90">
            You can type your response or retry recording.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setError(null)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--bg-surface)] border border-[var(--danger-border)] text-[var(--danger-ink)] rounded-full font-medium hover:opacity-90 shrink-0 self-start sm:self-center min-h-[36px] touch-manipulation"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Try Again
        </button>
      </div>
    );
  }

  const maxDurationSec = Math.max(1, Math.round(maxDurationMs / 1000));
  const timerPct = Math.min(100, Math.round((elapsedSec / maxDurationSec) * 100));

  return (
    <div className="space-y-2 w-full">
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={isRecording ? stopRecording : startRecording}
          className={`inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-full text-sm font-semibold transition-colors touch-manipulation ${
            isRecording
              ? 'bg-[var(--danger-ink)] text-white animate-pulse'
              : 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-ink)]'
          }`}
          aria-label={isRecording ? 'Stop recording' : 'Start recording'}
        >
          {isRecording ? <Square className="w-4 h-4" aria-hidden="true" /> : <Mic className="w-4 h-4" aria-hidden="true" />}
          <span>{isRecording ? 'Stop' : 'Speak'}</span>
        </button>
        {isRecording ? (
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--danger-ink)] tabular-nums">
            <span>{formatDuration(elapsedSec)} / {formatDuration(maxDurationSec)}</span>
          </span>
        ) : (
          <span className="text-sm text-[var(--ink-secondary)] font-arabic">
            اضغط للتسجيل
          </span>
        )}
      </div>

      {isRecording && (
        <div className="w-full max-w-[260px] h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden" aria-hidden="true">
          <div
            className="h-1.5 rounded-full bg-[var(--danger-ink)] transition-[width] duration-300"
            style={{ width: `${timerPct}%` }}
          />
        </div>
      )}

      {previewUrl && !isRecording && (
        <div className="flex flex-wrap items-center gap-2 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-xl px-3 py-2">
          <audio controls src={previewUrl} className="h-8 max-w-[210px]" aria-label="Recorded audio preview" />
          {onSendRecording && activeBlob && (
            <button
              type="button"
              disabled={isSending}
              onClick={() => onSendRecording(activeBlob)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-full text-xs font-semibold bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 text-[var(--accent-primary-ink)] transition-colors touch-manipulation"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isSending ? 'Sending…' : 'Send Voice'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDiscard}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--danger-ink)] px-2.5 py-1 rounded-full hover:bg-[var(--bg-surface)] transition-colors"
            aria-label="Discard recording"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Discard
          </button>
        </div>
      )}

      {notice && (
        <p className="text-xs text-[var(--ink-muted)]" aria-live="polite">
          {notice}
        </p>
      )}
    </div>
  );
}
