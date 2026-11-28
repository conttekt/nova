export const MEDIA_LIMITS = {
  IMAGE_MAX_BYTES: 16 * 1024 * 1024, // 16 MB
  VIDEO_MAX_BYTES: 64 * 1024 * 1024, // 64 MB
  DOCUMENT_MAX_BYTES: 100 * 1024 * 1024, // 100 MB
  VOICE_MAX_BYTES: 16 * 1024 * 1024, // 16 MB
  AVATAR_MAX_BYTES: 5 * 1024 * 1024, // 5 MB
} as const;

export type MediaCategory = 'image' | 'video' | 'document' | 'voice' | 'avatar';

export type MagicSignatureKind =
  | 'jpeg'
  | 'png'
  | 'webp'
  | 'gif'
  | 'heic'
  | 'mp4'
  | 'mov'
  | 'webm'
  | 'ogg'
  | 'mp3'
  | 'wav'
  | 'm4a'
  | 'pdf'
  | 'svg'
  | 'executable'
  | 'unknown';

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
  'audio/x-wav',
  'audio/aac',
]);

export const BLOCKED_EXECUTABLE_EXTS =
  /\.(exe|bat|cmd|msi|scr|js|mjs|cjs|vbs|ps1|sh|apk|com|jar|app|dmg)$/i;

const BLOCKED_EXECUTABLE_MIMES = new Set([
  'application/x-msdownload',
  'application/x-msdos-program',
  'application/x-sh',
  'application/x-shellscript',
  'application/javascript',
  'text/javascript',
  'application/x-javascript',
  'application/vnd.android.package-archive',
  'application/x-msi',
  'application/java-archive',
  'application/x-apple-diskimage',
]);

export interface MediaValidationResult {
  ok: boolean;
  category: MediaCategory;
  detectedSignature?: MagicSignatureKind;
  sanitizedName: string;
  errorCode?:
    | 'empty_file'
    | 'unsupported_type'
    | 'mime_magic_mismatch'
    | 'blocked_executable'
    | 'file_too_large';
  maxBytes?: number;
  sizeFormatted: string;
}

export function sanitizeFileName(raw: string): string {
  const leaf = (raw || '').split(/[\\/]/).pop() ?? '';
  const cleaned = leaf
    .replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, '')
    .trim()
    .replace(/^\.+$/, '');
  const safe = cleaned || 'file';
  if (safe.length <= 120) return safe;
  const dotIdx = safe.lastIndexOf('.');
  if (dotIdx > 0 && safe.length - dotIdx <= 16) {
    const ext = safe.slice(dotIdx);
    const stem = safe.slice(0, Math.max(1, 120 - ext.length));
    return `${stem}${ext}`;
  }
  return safe.slice(0, 120);
}

function normalizeMime(rawMime: string | undefined): string {
  return (rawMime || '').split(';')[0].trim().toLowerCase();
}

function asciiAt(bytes: Uint8Array, offset: number, len: number): string {
  if (bytes.length < offset + len) return '';
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

export function detectMagicSignature(bytes: Uint8Array): MagicSignatureKind {
  if (!bytes || bytes.length === 0) return 'unknown';

  // Executable binary signatures (MZ, ELF, Mach-O, shebang)
  if (bytes.length >= 2 && bytes[0] === 0x4d && bytes[1] === 0x5a) return 'executable';
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x7f &&
    bytes[1] === 0x45 &&
    bytes[2] === 0x4c &&
    bytes[3] === 0x46
  ) {
    return 'executable';
  }
  if (bytes.length >= 2 && bytes[0] === 0x23 && bytes[1] === 0x21) return 'executable';
  if (
    bytes.length >= 4 &&
    ((bytes[0] === 0xfe && bytes[1] === 0xed && bytes[2] === 0xfa && (bytes[3] === 0xce || bytes[3] === 0xcf)) ||
      ((bytes[0] === 0xce || bytes[0] === 0xcf) && bytes[1] === 0xfa && bytes[2] === 0xed && bytes[3] === 0xfe))
  ) {
    return 'executable';
  }

  // Images
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'png';
  }
  const head6 = asciiAt(bytes, 0, 6);
  if (head6 === 'GIF87a' || head6 === 'GIF89a') return 'gif';

  if (asciiAt(bytes, 0, 4) === 'RIFF' && bytes.length >= 12) {
    const sub = asciiAt(bytes, 8, 4);
    if (sub === 'WEBP') return 'webp';
    if (sub === 'WAVE') return 'wav';
  }

  // ISO BMFF (HEIC / MP4 / MOV / M4A)
  if (bytes.length >= 12 && asciiAt(bytes, 4, 4) === 'ftyp') {
    const brand = asciiAt(bytes, 8, 4);
    if (['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1', 'heif'].includes(brand)) {
      return 'heic';
    }
    if (brand === 'qt  ') return 'mov';
    if (brand === 'M4A ') return 'm4a';
    if (
      ['isom', 'iso2', 'iso5', 'iso6', 'dash', 'mp41', 'mp42', 'avc1', 'M4V ', 'm4v ', 'mp4v', '3gp4', '3gp5'].includes(
        brand
      )
    ) {
      return 'mp4';
    }
  }

  // WebM / Matroska EBML
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return 'webm';
  }

  // Ogg
  if (asciiAt(bytes, 0, 4) === 'OggS') return 'ogg';

  // MP3 (ID3 or MPEG frame sync)
  if (asciiAt(bytes, 0, 3) === 'ID3') return 'mp3';
  if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return 'mp3';

  // PDF
  if (asciiAt(bytes, 0, 5) === '%PDF-') return 'pdf';

  // SVG / XML+SVG detection (reject everywhere)
  const textSliceLen = Math.min(bytes.length, 512);
  let headerText = '';
  for (let i = 0; i < textSliceLen; i += 1) {
    headerText += String.fromCharCode(bytes[i]);
  }
  const trimmedText = headerText.replace(/^\uFEFF/, '').trim().toLowerCase();
  if (trimmedText.startsWith('<svg') || (trimmedText.startsWith('<?xml') && trimmedText.includes('<svg'))) {
    return 'svg';
  }

  return 'unknown';
}

function isMimeMatchingSignature(mime: string, sig: MagicSignatureKind): boolean {
  switch (sig) {
    case 'jpeg':
      return mime === 'image/jpeg';
    case 'png':
      return mime === 'image/png';
    case 'webp':
      return mime === 'image/webp';
    case 'gif':
      return mime === 'image/gif';
    case 'heic':
      return mime === 'image/heic' || mime === 'image/heif';
    case 'mp4':
      return mime === 'video/mp4' || mime === 'video/x-m4v' || mime === 'audio/mp4';
    case 'mov':
      return mime === 'video/quicktime' || mime === 'video/mp4';
    case 'webm':
      return mime === 'video/webm' || mime === 'audio/webm';
    case 'ogg':
      return mime === 'audio/ogg';
    case 'm4a':
      return mime === 'audio/mp4' || mime === 'audio/aac';
    case 'mp3':
      return mime === 'audio/mpeg';
    case 'wav':
      return mime === 'audio/wav' || mime === 'audio/x-wav';
    case 'pdf':
      return mime === 'application/pdf';
    default:
      return false;
  }
}

export function createSilentWavBytes(durationSec = 1): Uint8Array<ArrayBuffer> {
  const sampleRate = 8000;
  const numSamples = Math.max(800, Math.min(8000, Math.round(durationSec * sampleRate)));
  const dataSize = numSamples;
  const buf = new Uint8Array(new ArrayBuffer(44 + dataSize));
  const view = new DataView(buf.buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) buf[offset + i] = s.charCodeAt(i);
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true); // format 1
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true); // 8-bit
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  buf.fill(128, 44);
  return buf;
}

export function extensionForAudioMime(mime?: string): string {
  const m = normalizeMime(mime);
  if (m === 'audio/ogg') return 'ogg';
  if (m === 'audio/mp4' || m === 'audio/aac') return 'm4a';
  if (m === 'audio/mpeg') return 'mp3';
  if (m === 'audio/wav' || m === 'audio/x-wav') return 'wav';
  return 'webm';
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
  const mime = normalizeMime(file.type);
  if (ALLOWED_IMAGE_MIMES.has(mime) || mime.startsWith('image/')) return 'image';
  if (ALLOWED_VIDEO_MIMES.has(mime) || mime.startsWith('video/')) return 'video';
  if (ALLOWED_AUDIO_MIMES.has(mime) || mime.startsWith('audio/')) return 'voice';
  if (preferred) return preferred;
  const lower = file.name.toLowerCase();
  if (/\.(png|jpe?g|webp|gif|heic|heif)$/i.test(lower)) return 'image';
  if (/\.(mp4|webm|mov|m4v)$/i.test(lower)) return 'video';
  if (/\.(mp3|wav|ogg|m4a|aac)$/i.test(lower)) return 'voice';
  return 'document';
}

export function validateMediaFileBytes(
  file: { name: string; size: number; type: string; bytes?: Uint8Array },
  preferredCategory?: MediaCategory
): MediaValidationResult {
  const sanitizedName = sanitizeFileName(file.name);
  const category = inferMediaCategory({ name: sanitizedName, type: file.type }, preferredCategory);
  const sizeFormatted = formatBytes(file.size);
  const mime = normalizeMime(file.type);
  const detectedSignature = file.bytes ? detectMagicSignature(file.bytes) : undefined;

  if (!file.size || file.size <= 0) {
    return { ok: false, category, sanitizedName, detectedSignature, errorCode: 'empty_file', sizeFormatted };
  }

  if (
    BLOCKED_EXECUTABLE_EXTS.test(sanitizedName) ||
    BLOCKED_EXECUTABLE_MIMES.has(mime) ||
    detectedSignature === 'executable'
  ) {
    return {
      ok: false,
      category,
      sanitizedName,
      detectedSignature,
      errorCode: 'blocked_executable',
      sizeFormatted,
    };
  }

  // Never accept SVGs anywhere (XSS risk if rendered inline)
  if (/\.svg$/i.test(sanitizedName) || mime === 'image/svg+xml' || detectedSignature === 'svg') {
    return {
      ok: false,
      category,
      sanitizedName,
      detectedSignature,
      errorCode: 'unsupported_type',
      sizeFormatted,
    };
  }

  if (category === 'avatar' || category === 'image') {
    if (!mime || !ALLOWED_IMAGE_MIMES.has(mime)) {
      return {
        ok: false,
        category,
        sanitizedName,
        detectedSignature,
        errorCode: 'unsupported_type',
        sizeFormatted,
      };
    }
    if (detectedSignature !== undefined) {
      if (!['jpeg', 'png', 'webp', 'gif', 'heic'].includes(detectedSignature)) {
        return {
          ok: false,
          category,
          sanitizedName,
          detectedSignature,
          errorCode: 'mime_magic_mismatch',
          sizeFormatted,
        };
      }
      if (!isMimeMatchingSignature(mime, detectedSignature)) {
        return {
          ok: false,
          category,
          sanitizedName,
          detectedSignature,
          errorCode: 'mime_magic_mismatch',
          sizeFormatted,
        };
      }
    }
    const maxBytes = category === 'avatar' ? MEDIA_LIMITS.AVATAR_MAX_BYTES : MEDIA_LIMITS.IMAGE_MAX_BYTES;
    if (file.size > maxBytes) {
      return {
        ok: false,
        category,
        sanitizedName,
        detectedSignature,
        errorCode: 'file_too_large',
        maxBytes,
        sizeFormatted,
      };
    }
    return { ok: true, category, sanitizedName, detectedSignature, sizeFormatted };
  }

  if (category === 'video') {
    if (!mime || !ALLOWED_VIDEO_MIMES.has(mime)) {
      return {
        ok: false,
        category,
        sanitizedName,
        detectedSignature,
        errorCode: 'unsupported_type',
        sizeFormatted,
      };
    }
    if (detectedSignature !== undefined) {
      if (!['mp4', 'mov', 'webm'].includes(detectedSignature)) {
        return {
          ok: false,
          category,
          sanitizedName,
          detectedSignature,
          errorCode: 'mime_magic_mismatch',
          sizeFormatted,
        };
      }
      if (!isMimeMatchingSignature(mime, detectedSignature)) {
        return {
          ok: false,
          category,
          sanitizedName,
          detectedSignature,
          errorCode: 'mime_magic_mismatch',
          sizeFormatted,
        };
      }
    }
    if (file.size > MEDIA_LIMITS.VIDEO_MAX_BYTES) {
      return {
        ok: false,
        category,
        sanitizedName,
        detectedSignature,
        errorCode: 'file_too_large',
        maxBytes: MEDIA_LIMITS.VIDEO_MAX_BYTES,
        sizeFormatted,
      };
    }
    return { ok: true, category, sanitizedName, detectedSignature, sizeFormatted };
  }

  if (category === 'voice') {
    if (!mime || !ALLOWED_AUDIO_MIMES.has(mime)) {
      return {
        ok: false,
        category,
        sanitizedName,
        detectedSignature,
        errorCode: 'unsupported_type',
        sizeFormatted,
      };
    }
    if (detectedSignature !== undefined) {
      if (!['webm', 'ogg', 'mp4', 'm4a', 'mp3', 'wav'].includes(detectedSignature)) {
        return {
          ok: false,
          category,
          sanitizedName,
          detectedSignature,
          errorCode: 'mime_magic_mismatch',
          sizeFormatted,
        };
      }
      if (!isMimeMatchingSignature(mime, detectedSignature)) {
        return {
          ok: false,
          category,
          sanitizedName,
          detectedSignature,
          errorCode: 'mime_magic_mismatch',
          sizeFormatted,
        };
      }
    }
    if (file.size > MEDIA_LIMITS.VOICE_MAX_BYTES) {
      return {
        ok: false,
        category,
        sanitizedName,
        detectedSignature,
        errorCode: 'file_too_large',
        maxBytes: MEDIA_LIMITS.VOICE_MAX_BYTES,
        sizeFormatted,
      };
    }
    return { ok: true, category, sanitizedName, detectedSignature, sizeFormatted };
  }

  // Documents: generic MIME allowed, except PDF claims must match PDF magic bytes
  if (
    detectedSignature !== undefined &&
    (mime === 'application/pdf' || /\.pdf$/i.test(sanitizedName)) &&
    detectedSignature !== 'pdf'
  ) {
    return {
      ok: false,
      category: 'document',
      sanitizedName,
      detectedSignature,
      errorCode: 'mime_magic_mismatch',
      sizeFormatted,
    };
  }

  if (file.size > MEDIA_LIMITS.DOCUMENT_MAX_BYTES) {
    return {
      ok: false,
      category: 'document',
      sanitizedName,
      detectedSignature,
      errorCode: 'file_too_large',
      maxBytes: MEDIA_LIMITS.DOCUMENT_MAX_BYTES,
      sizeFormatted,
    };
  }

  return { ok: true, category: 'document', sanitizedName, detectedSignature, sizeFormatted };
}

export function validateMediaFile(
  file: { name: string; size: number; type: string },
  preferredCategory?: MediaCategory
): MediaValidationResult {
  return validateMediaFileBytes(file, preferredCategory);
}

export async function validateMediaFileWithBytes(
  file: Blob & { name?: string },
  preferredCategory?: MediaCategory,
  explicitName?: string
): Promise<MediaValidationResult> {
  const name = explicitName ?? file.name ?? 'file';
  const headSlice = file.slice(0, 4096);
  const bytes = new Uint8Array(await headSlice.arrayBuffer());
  return validateMediaFileBytes(
    { name, size: file.size, type: file.type, bytes },
    preferredCategory
  );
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
