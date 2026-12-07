'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mic, RotateCcw, Square, Trash2 } from 'lucide-react';

interface VoiceRecorderProps {
  onResult?: (result: string) => void;
  onRecordingChange: (isRecording: boolean) => void;
  onRecordingComplete?: (blob: Blob) => void;
  recordedAudio?: Blob | null;
  onDiscardRecording?: () => void;
  expectedText?: string;
  language?: string;
  maxDurationMs?: number;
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
  recordedAudio,
  onDiscardRecording,
  expectedText,
  language = 'ar-SA',
  maxDurationMs = DEFAULT_MAX_DURATION_MS,
}: VoiceRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [internalBlob, setInternalBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const maxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
        setNotice(
          'Live speech-to-text is unavailable in this browser — audio recording will still be analyzed when sent.'
        );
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

  const clearMaxTimer = () => {
    if (maxTimerRef.current) {
      clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
  };

  const stopRecording = () => {
    clearMaxTimer();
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
            setInternalBlob(blob);
            if (onRecordingCompleteRef.current) {
              onRecordingCompleteRef.current(blob);
            }
          } catch (e) {
            console.error('Error creating audio blob', e);
            setError('Could not finalize audio recording. Please try again.');
          } finally {
            chunksRef.current = [];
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
        recorderRef.current.start();
      }

      clearMaxTimer();
      maxTimerRef.current = setTimeout(() => {
        stopRecording();
        setNotice('Recording automatically stopped at the 60-second limit.');
      }, maxDurationMs);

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
      clearMaxTimer();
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
      <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-800 text-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 w-full">
        <div>
          <p className="font-semibold">{error}</p>
          <p className="text-xs mt-0.5 text-red-700">
            You can type your response or retry recording.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setError(null)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-red-300 text-red-800 rounded-md font-medium hover:bg-red-100 shrink-0 self-start sm:self-center"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2 w-full">
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={isRecording ? stopRecording : startRecording}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-sm font-medium text-white transition-colors ${
            isRecording ? 'bg-red-500 hover:bg-red-600 animate-pulse' : 'bg-blue-600 hover:bg-blue-700'
          }`}
          aria-label={isRecording ? 'Stop recording' : 'Start recording'}
        >
          {isRecording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          <span>{isRecording ? 'Stop' : 'Speak'}</span>
        </button>
        <span className="text-sm text-gray-600 font-arabic">
          {isRecording ? 'جارِ التسجيل...' : 'اضغط للتسجيل'}
        </span>
      </div>

      {previewUrl && !isRecording && (
        <div className="flex flex-wrap items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
          <audio controls src={previewUrl} className="h-8 max-w-[230px]" aria-label="Recorded audio preview" />
          <button
            type="button"
            onClick={handleDiscard}
            className="inline-flex items-center gap-1 text-xs font-medium text-gray-600 hover:text-red-600 px-2 py-1 rounded hover:bg-gray-100"
            aria-label="Discard recording"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Discard
          </button>
        </div>
      )}

      {notice && <p className="text-xs text-gray-500">{notice}</p>}
    </div>
  );
}
