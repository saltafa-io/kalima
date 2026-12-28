export const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB
export const MIN_REAL_AUDIO_BYTES = 256;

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

export interface DetectedAudioFormat {
  mime: string;
  ext: string;
}

function matchesAscii(bytes: Uint8Array, offset: number, text: string): boolean {
  if (bytes.length < offset + text.length) return false;
  for (let i = 0; i < text.length; i += 1) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

/**
 * Inspects container magic bytes so mislabeled browser MediaRecorder blobs
 * (e.g. iOS Safari MP4 labeled audio/webm or missing MIME) upload with the right extension.
 */
export function detectAudioFormatFromBytes(bytes: Uint8Array): DetectedAudioFormat | null {
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return { mime: 'audio/webm', ext: 'webm' };
  }
  if (matchesAscii(bytes, 4, 'ftyp')) {
    return { mime: 'audio/mp4', ext: 'mp4' };
  }
  if (matchesAscii(bytes, 0, 'OggS')) {
    return { mime: 'audio/ogg', ext: 'ogg' };
  }
  if (matchesAscii(bytes, 0, 'RIFF') && matchesAscii(bytes, 8, 'WAVE')) {
    return { mime: 'audio/wav', ext: 'wav' };
  }
  if (matchesAscii(bytes, 0, 'ID3')) {
    return { mime: 'audio/mpeg', ext: 'mp3' };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0) {
    return { mime: 'audio/aac', ext: 'aac' };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) {
    return { mime: 'audio/mpeg', ext: 'mp3' };
  }
  return null;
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

/**
 * Async variant that sniffs the blob's container magic bytes before naming the file.
 */
export async function buildAudioUploadFileFromBytes(audioBlob: Blob): Promise<File> {
  let detected: DetectedAudioFormat | null = null;
  try {
    const header = new Uint8Array(await audioBlob.slice(0, 16).arrayBuffer());
    detected = detectAudioFormatFromBytes(header);
  } catch {
    detected = null;
  }

  if (detected) {
    return new File([audioBlob], `recording.${detected.ext}`, { type: detected.mime });
  }
  return buildAudioUploadFile(audioBlob);
}
