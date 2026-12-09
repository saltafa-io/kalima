export const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB

const MIME_TO_EXTENSION: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/mp4': 'mp4',
  'audio/m4a': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
};

export const ALLOWED_AUDIO_MIME_TYPES = new Set(Object.keys(MIME_TO_EXTENSION));

/**
 * Strips codec parameters (e.g. "audio/webm;codecs=opus" -> "audio/webm").
 */
export function normalizeAudioMime(mimeType?: string | null): string {
  if (!mimeType) return '';
  return mimeType.split(';')[0].trim().toLowerCase();
}

export interface AudioValidationResult {
  ok: boolean;
  status?: 400 | 413 | 415;
  error?: string;
  mime?: string;
}

export function validateAudioBlob(blob: Blob): AudioValidationResult {
  if (blob.size <= 0) {
    return { ok: false, status: 400, error: 'Recorded audio is empty.' };
  }

  if (blob.size > MAX_AUDIO_BYTES) {
    return {
      ok: false,
      status: 413,
      error: `Audio recording exceeds the ${Math.round(MAX_AUDIO_BYTES / (1024 * 1024))} MB limit.`,
    };
  }

  const baseMime = normalizeAudioMime(blob.type);
  if (baseMime && !ALLOWED_AUDIO_MIME_TYPES.has(baseMime)) {
    return {
      ok: false,
      status: 415,
      error: `Unsupported audio format: ${baseMime}`,
    };
  }

  return { ok: true, mime: baseMime || 'audio/webm' };
}

/**
 * Converts a browser audio Blob (Chrome WebM, iOS Safari MP4/AAC, Firefox OGG)
 * into a properly named File so multipart STT endpoints inspect the right container.
 */
export function buildAudioUploadFile(audioBlob: Blob): File {
  const normalizedMime = normalizeAudioMime(audioBlob.type) || 'audio/webm';
  const ext = MIME_TO_EXTENSION[normalizedMime] || 'webm';
  return new File([audioBlob], `recording.${ext}`, { type: normalizedMime });
}
