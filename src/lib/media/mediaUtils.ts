export const MEDIA_LIMITS = {
  IMAGE_MAX_BYTES: 16 * 1024 * 1024, // 16 MB
  VIDEO_MAX_BYTES: 64 * 1024 * 1024, // 64 MB
  DOCUMENT_MAX_BYTES: 100 * 1024 * 1024, // 100 MB
  VOICE_MAX_BYTES: 16 * 1024 * 1024, // 16 MB
  AVATAR_MAX_BYTES: 5 * 1024 * 1024, // 5 MB
} as const;

export type MediaCategory = 'image' | 'video' | 'document' | 'voice' | 'avatar';

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
]);

const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
  'audio/aac',
]);

const BLOCKED_EXECUTABLE_EXTS = /\.(exe|bat|cmd|sh|msi|scr|vbs|js|jar|app|dmg)$/i;

export interface MediaValidationResult {
  ok: boolean;
  category: MediaCategory;
  errorCode?:
    | 'empty_file'
    | 'unsupported_type'
    | 'blocked_executable'
    | 'file_too_large';
  maxBytes?: number;
  sizeFormatted: string;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function inferMediaCategory(
  file: { name: string; type: string },
  preferred?: MediaCategory
): MediaCategory {
  if (preferred === 'avatar') return 'avatar';
  const mime = (file.type || '').toLowerCase();
  if (ALLOWED_IMAGE_MIMES.has(mime) || mime.startsWith('image/')) return 'image';
  if (ALLOWED_VIDEO_MIMES.has(mime) || mime.startsWith('video/')) return 'video';
  if (ALLOWED_AUDIO_MIMES.has(mime) || mime.startsWith('audio/')) return 'voice';
  if (preferred) return preferred;
  const lower = file.name.toLowerCase();
  if (/\.(png|jpe?g|webp|gif)$/i.test(lower)) return 'image';
  if (/\.(mp4|webm|mov|m4v)$/i.test(lower)) return 'video';
  if (/\.(mp3|wav|ogg|m4a|webm)$/i.test(lower)) return 'voice';
  return 'document';
}

export function validateMediaFile(
  file: { name: string; size: number; type: string },
  preferredCategory?: MediaCategory
): MediaValidationResult {
  const category = inferMediaCategory(file, preferredCategory);
  const sizeFormatted = formatBytes(file.size);

  if (!file.size || file.size <= 0) {
    return { ok: false, category, errorCode: 'empty_file', sizeFormatted };
  }

  if (BLOCKED_EXECUTABLE_EXTS.test(file.name)) {
    return { ok: false, category, errorCode: 'blocked_executable', sizeFormatted };
  }

  const mime = (file.type || '').toLowerCase();

  if (category === 'avatar') {
    if (mime && !ALLOWED_IMAGE_MIMES.has(mime)) {
      return { ok: false, category, errorCode: 'unsupported_type', sizeFormatted };
    }
    if (file.size > MEDIA_LIMITS.AVATAR_MAX_BYTES) {
      return {
        ok: false,
        category,
        errorCode: 'file_too_large',
        maxBytes: MEDIA_LIMITS.AVATAR_MAX_BYTES,
        sizeFormatted,
      };
    }
    return { ok: true, category, sizeFormatted };
  }

  if (category === 'image') {
    if (mime && !ALLOWED_IMAGE_MIMES.has(mime)) {
      return { ok: false, category, errorCode: 'unsupported_type', sizeFormatted };
    }
    if (file.size > MEDIA_LIMITS.IMAGE_MAX_BYTES) {
      return {
        ok: false,
        category,
        errorCode: 'file_too_large',
        maxBytes: MEDIA_LIMITS.IMAGE_MAX_BYTES,
        sizeFormatted,
      };
    }
    return { ok: true, category, sizeFormatted };
  }

  if (category === 'video') {
    if (mime && !ALLOWED_VIDEO_MIMES.has(mime)) {
      return { ok: false, category, errorCode: 'unsupported_type', sizeFormatted };
    }
    if (file.size > MEDIA_LIMITS.VIDEO_MAX_BYTES) {
      return {
        ok: false,
        category,
        errorCode: 'file_too_large',
        maxBytes: MEDIA_LIMITS.VIDEO_MAX_BYTES,
        sizeFormatted,
      };
    }
    return { ok: true, category, sizeFormatted };
  }

  if (category === 'voice') {
    if (mime && !ALLOWED_AUDIO_MIMES.has(mime)) {
      return { ok: false, category, errorCode: 'unsupported_type', sizeFormatted };
    }
    if (file.size > MEDIA_LIMITS.VOICE_MAX_BYTES) {
      return {
        ok: false,
        category,
        errorCode: 'file_too_large',
        maxBytes: MEDIA_LIMITS.VOICE_MAX_BYTES,
        sizeFormatted,
      };
    }
    return { ok: true, category, sizeFormatted };
  }

  if (file.size > MEDIA_LIMITS.DOCUMENT_MAX_BYTES) {
    return {
      ok: false,
      category: 'document',
      errorCode: 'file_too_large',
      maxBytes: MEDIA_LIMITS.DOCUMENT_MAX_BYTES,
      sizeFormatted,
    };
  }

  return { ok: true, category: 'document', sizeFormatted };
}

/**
 * Normalizes and validates an E.164 international phone number.
 */
export function normalizeE164Phone(
  countryCode: string,
  localNumber: string
): { valid: boolean; e164: string; digitsOnly: string } {
  const trimmed = localNumber.trim();
  if (trimmed.startsWith('+')) {
    const cleaned = `+${trimmed.slice(1).replace(/\D/g, '')}`;
    const valid = /^\+[1-9]\d{6,14}$/.test(cleaned);
    return { valid, e164: cleaned, digitsOnly: cleaned.slice(1) };
  }
  const ccDigits = countryCode.replace(/\D/g, '');
  const localDigits = trimmed.replace(/\D/g, '').replace(/^0+/, '');
  const e164 = `+${ccDigits}${localDigits}`;
  const valid = /^\+[1-9]\d{6,14}$/.test(e164);
  return { valid, e164, digitsOnly: `${ccDigits}${localDigits}` };
}

export function validateUsernameInput(raw: string): { valid: boolean; clean: string } {
  const clean = raw.trim().replace(/^@/, '').toLowerCase();
  return { valid: /^[a-z0-9_]{3,30}$/.test(clean), clean };
}

export async function hashPhoneE164(e164: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return e164;
  const buf = await subtle.digest('SHA-256', new TextEncoder().encode(e164));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function extractUrls(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>()]+/gi);
  return matches ? Array.from(new Set(matches)) : [];
}

/**
 * Loads an image Blob/DataURL into an HTMLImageElement and applies optional rotation + square crop.
 */
export async function transformImageDataUrl(
  srcUrl: string,
  opts: { rotateDeg?: number; squareCrop?: boolean; maxDim?: number; mimeType?: string } = {}
): Promise<{ dataUrl: string; blob: Blob; width: number; height: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load image'));
    el.src = srcUrl;
  });

  const rotate = ((opts.rotateDeg ?? 0) % 360 + 360) % 360;
  const swapAxes = rotate === 90 || rotate === 270;
  const srcW = swapAxes ? img.height : img.width;
  const srcH = swapAxes ? img.width : img.height;

  const side = opts.squareCrop ? Math.min(srcW, srcH) : Math.max(srcW, srcH);
  const maxDim = opts.maxDim ?? 1280;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));

  const outW = opts.squareCrop
    ? Math.max(1, Math.round(side * scale))
    : Math.max(1, Math.round(srcW * scale));
  const outH = opts.squareCrop
    ? Math.max(1, Math.round(side * scale))
    : Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((rotate * Math.PI) / 180);
  const drawScale = opts.squareCrop
    ? outW / side
    : scale;
  ctx.drawImage(
    img,
    (-img.width * drawScale) / 2,
    (-img.height * drawScale) / 2,
    img.width * drawScale,
    img.height * drawScale
  );
  ctx.restore();

  const outMime = opts.mimeType || 'image/jpeg';
  const dataUrl = canvas.toDataURL(outMime, 0.88);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Blob conversion failed'))),
      outMime,
      0.88
    );
  });

  return { dataUrl, blob, width: outW, height: outH };
}

export async function generateVideoPoster(file: File): Promise<{
  posterDataUrl?: string;
  durationSec?: number;
}> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return {};
  const objectUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;

    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('timeout')), 3500);
      video.onloadeddata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('video error'));
      };
    });

    const durationSec = Number.isFinite(video.duration) ? Math.max(1, Math.round(video.duration)) : undefined;
    if (video.videoWidth > 0 && video.videoHeight > 0) {
      const canvas = document.createElement('canvas');
      const maxW = 480;
      const ratio = Math.min(1, maxW / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * ratio);
      canvas.height = Math.round(video.videoHeight * ratio);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        return { posterDataUrl: canvas.toDataURL('image/jpeg', 0.8), durationSec };
      }
    }
    return { durationSec };
  } catch {
    return {};
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
