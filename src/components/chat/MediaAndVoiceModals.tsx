import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  Crop,
  FileText,
  Flag,
  Image as ImageIcon,
  MapPin,
  Mic,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Avatar, Button, IconButton } from '@/src/components/common/CoreUI';
import { useResolvedMediaUrl } from '@/src/hooks/useResolvedMediaUrl';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import {
  createSilentWavBytes,
  formatBytes,
  generateVideoPoster,
  sanitizeFileName,
  transformImageDataUrl,
  validateMediaFileWithBytes,
  type MediaCategory,
} from '@/src/lib/media/mediaUtils';
import type { Message, Profile } from '@/src/types/nova';

export function QrMatrixSvg({ value, size = 164 }: { value: string; size?: number }) {
  const cells = 25;
  const matrix = useMemo(() => {
    let seed = 2166136261;
    for (let i = 0; i < value.length; i += 1) {
      seed ^= value.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }
    const grid: boolean[][] = Array.from({ length: cells }, () =>
      Array.from({ length: cells }, () => false)
    );
    const drawFinder = (r0: number, c0: number) => {
      for (let r = 0; r < 7; r += 1) {
        for (let c = 0; c < 7; c += 1) {
          const border = r === 0 || r === 6 || c === 0 || c === 6;
          const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[r0 + r][c0 + c] = border || center;
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, cells - 7);
    drawFinder(cells - 7, 0);

    for (let r = 0; r < cells; r += 1) {
      for (let c = 0; c < cells; c += 1) {
        const inTopLeft = r < 8 && c < 8;
        const inTopRight = r < 8 && c >= cells - 8;
        const inBotLeft = r >= cells - 8 && c < 8;
        if (inTopLeft || inTopRight || inBotLeft) continue;
        seed ^= (r * 31 + c * 17) | 0;
        seed = Math.imul(seed, 16777619);
        grid[r][c] = (Math.abs(seed) % 10) < 5;
      }
    }
    return grid;
  }, [value]);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${cells} ${cells}`}
      role="img"
      aria-label={value}
      className="rounded-xl bg-white p-2 text-slate-950 shadow-inner"
    >
      <rect width={cells} height={cells} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((filled, c) =>
          filled ? <rect key={`${r}-${c}`} x={c} y={r} width={0.92} height={0.92} fill="#0F172A" /> : null
        )
      )}
    </svg>
  );
}

export function MediaPreviewModal({
  file,
  category,
  onCancel,
  onSend,
}: {
  file: File | null;
  category: Exclude<MediaCategory, 'avatar'>;
  onCancel: () => void;
  onSend: (payload: {
    file: File;
    category: Exclude<MediaCategory, 'avatar'>;
    caption: string;
    thumbnailUrl?: string;
    durationSec?: number;
  }) => Promise<void> | void;
}) {
  const { t } = useTranslation();
  const [caption, setCaption] = useState('');
  const [rotateDeg, setRotateDeg] = useState(0);
  const [squareCrop, setSquareCrop] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [editedBlob, setEditedBlob] = useState<Blob | null>(null);
  const [posterUrl, setPosterUrl] = useState<string | undefined>(undefined);
  const [durationSec, setDurationSec] = useState<number | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!file) return;
    const objUrl = URL.createObjectURL(file);
    setPreviewUrl(objUrl);
    setRotateDeg(0);
    setSquareCrop(false);
    setEditedBlob(null);
    setPosterUrl(undefined);
    setDurationSec(undefined);
    setCaption('');

    if (category === 'video') {
      void generateVideoPoster(file).then((meta) => {
        if (meta.posterDataUrl) setPosterUrl(meta.posterDataUrl);
        if (meta.durationSec) setDurationSec(meta.durationSec);
      });
    }
    return () => {
      URL.revokeObjectURL(objUrl);
    };
  }, [file, category]);

  useEffect(() => {
    if (!file || category !== 'image') return;
    if (rotateDeg === 0 && !squareCrop) {
      setEditedBlob(null);
      return;
    }
    let active = true;
    const objUrl = URL.createObjectURL(file);
    void transformImageDataUrl(objUrl, {
      rotateDeg,
      squareCrop,
      mimeType: file.type === 'image/png' ? 'image/png' : 'image/jpeg',
    })
      .then((res) => {
        if (!active) return;
        setEditedBlob(res.blob);
        setPreviewUrl(res.dataUrl);
      })
      .catch(() => {
        // fallback cleanly
      })
      .finally(() => {
        URL.revokeObjectURL(objUrl);
      });
    return () => {
      active = false;
    };
  }, [file, category, rotateDeg, squareCrop]);

  if (!file) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      const finalFile = editedBlob
        ? new File([editedBlob], file.name, { type: editedBlob.type || file.type })
        : file;
      await onSend({
        file: finalFile,
        category,
        caption,
        thumbnailUrl: category === 'video' ? posterUrl : undefined,
        durationSec,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('chats.mediaPreviewTitle')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-lg rounded-3xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[var(--nv-on-surface)]">
              {t('chats.mediaPreviewTitle')}
            </h3>
            <p className="text-xs text-[var(--nv-on-surface-variant)]">
              {sanitizeFileName(file.name)} • <bdi dir="ltr">{formatBytes(editedBlob?.size ?? file.size)}</bdi>
            </p>
          </div>
          <IconButton label={t('app.close')} onClick={onCancel}>
            <X className="h-5 w-5" />
          </IconButton>
        </div>

        <div className="flex max-h-72 min-h-[180px] items-center justify-center overflow-hidden rounded-2xl bg-[var(--nv-surface-low)] p-2">
          {category === 'image' && previewUrl && (
            <img
              src={previewUrl}
              alt={file.name}
              className="max-h-68 rounded-xl object-contain"
            />
          )}
          {category === 'video' && previewUrl && (
            <video
              src={previewUrl}
              poster={posterUrl}
              controls
              className="max-h-68 w-full rounded-xl"
            />
          )}
          {category === 'document' && (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--nv-surface-container)] text-[var(--nv-primary)]">
                <FileText className="h-7 w-7" />
              </div>
              <p className="text-sm font-bold text-[var(--nv-on-surface)]">{file.name}</p>
              <p className="text-xs text-[var(--nv-on-surface-variant)]">
                {file.type || 'application/octet-stream'} • <bdi dir="ltr">{formatBytes(file.size)}</bdi>
              </p>
            </div>
          )}
        </div>

        {category === 'image' && (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={squareCrop ? 'primary' : 'secondary'}
              onClick={() => setSquareCrop((v) => !v)}
            >
              <Crop className="h-4 w-4" />
              <span>{squareCrop ? t('chats.cropSquareActive') : t('chats.cropSquare')}</span>
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setRotateDeg((d) => (d + 90) % 360)}
            >
              <RotateCw className="h-4 w-4" />
              <span>{t('chats.rotate90')}</span>
            </Button>
          </div>
        )}

        <input
          type="text"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder={t('chats.addCaptionPlaceholder')}
          aria-label={t('chats.addCaptionPlaceholder')}
          className="min-h-[48px] w-full rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-3.5 text-sm text-[var(--nv-on-surface)] focus:border-[var(--nv-primary)] focus:outline-none"
        />

        <p className="rounded-xl bg-[var(--nv-surface-low)] px-3 py-2 text-[11px] text-[var(--nv-on-surface-variant)]">
          {FEATURE_FLAGS.ENABLE_REAL_E2EE
            ? t('chats.mediaE2eeNote')
            : t('chats.mediaDemoEncryptionNote')}
        </p>

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancel}>
            {t('app.cancel')}
          </Button>
          <Button onClick={handleConfirm} disabled={submitting}>
            <Send className="h-4 w-4 rtl:rotate-180" />
            <span>{submitting ? t('chats.uploadingLabel') : t('chats.send')}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

export function AvatarCropModal({
  file,
  onCancel,
  onSave,
}: {
  file: File | null;
  onCancel: () => void;
  onSave: (croppedFile: File, previewDataUrl: string) => Promise<void> | void;
}) {
  const { t } = useTranslation();
  const [rotateDeg, setRotateDeg] = useState(0);
  const [previewUrl, setPreviewUrl] = useState('');
  const [croppedBlob, setCroppedBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!file) return;
    let active = true;
    let createdObjUrl: string | null = null;
    void validateMediaFileWithBytes(file, 'avatar').then((val) => {
      if (!active) return;
      if (!val.ok) {
        setError(
          val.errorCode === 'file_too_large'
            ? t('chats.fileTooLargeAvatar')
            : t('chats.unsupportedFileType')
        );
        setPreviewUrl('');
        return;
      }
      setError(null);
      createdObjUrl = URL.createObjectURL(file);
      void transformImageDataUrl(createdObjUrl, {
        rotateDeg,
        squareCrop: true,
        maxDim: 512,
        mimeType: 'image/jpeg',
      })
        .then((res) => {
          if (!active) return;
          setPreviewUrl(res.dataUrl);
          setCroppedBlob(res.blob);
        })
        .catch(() => {
          if (!active || !createdObjUrl) return;
          setPreviewUrl(createdObjUrl);
        });
    });
    return () => {
      active = false;
      if (createdObjUrl) URL.revokeObjectURL(createdObjUrl);
    };
  }, [file, rotateDeg, t]);

  if (!file) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('chats.cropAvatarTitle')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-sm rounded-3xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 shadow-2xl space-y-4 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[var(--nv-on-surface)]">
            {t('chats.cropAvatarTitle')}
          </h3>
          <IconButton label={t('app.close')} onClick={onCancel}>
            <X className="h-5 w-5" />
          </IconButton>
        </div>

        {error ? (
          <p className="rounded-xl bg-red-500/15 p-3 text-xs font-semibold text-[var(--nv-danger)]">
            {error}
          </p>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <div className="h-48 w-48 overflow-hidden rounded-full border-4 border-[var(--nv-primary)] shadow-md">
              {previewUrl && (
                <img src={previewUrl} alt={file.name} className="h-full w-full object-cover" />
              )}
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setRotateDeg((d) => (d + 90) % 360)}
            >
              <RotateCw className="h-4 w-4" />
              <span>{t('chats.rotate90')}</span>
            </Button>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancel}>
            {t('app.cancel')}
          </Button>
          <Button
            disabled={Boolean(error) || saving}
            onClick={async () => {
              setSaving(true);
              try {
                const finalFile = croppedBlob
                  ? new File([croppedBlob], `avatar-${Date.now()}.jpg`, { type: 'image/jpeg' })
                  : file;
                await onSave(finalFile, previewUrl);
              } finally {
                setSaving(false);
              }
            }}
          >
            <Check className="h-4 w-4" />
            <span>{t('app.save')}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

export function MediaLightboxModal({
  items,
  activeIndex,
  onClose,
  onSelectIndex,
}: {
  items: Message[];
  activeIndex: number | null;
  onClose: () => void;
  onSelectIndex: (idx: number) => void;
}) {
  const { t } = useTranslation();
  const [zoomed, setZoomed] = useState(false);
  const current = activeIndex !== null ? items[activeIndex] : undefined;
  const resolvedMediaUrl = useResolvedMediaUrl(current?.mediaId, current?.mediaUrl);

  if (activeIndex === null || !current) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={current.mediaName || t('chats.media')}
      className="fixed inset-0 z-50 flex flex-col justify-between bg-slate-950/95 p-4 text-white"
      onClick={onClose}
    >
      <div className="flex items-center justify-between gap-2" onClick={(e) => e.stopPropagation()}>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{current.senderName}</p>
          <p className="truncate text-xs text-slate-300">
            {current.mediaName || current.text} ({activeIndex + 1}/{items.length})
          </p>
        </div>
        <div className="flex items-center gap-1">
          {current.kind === 'image' && (
            <IconButton
              label={zoomed ? t('chats.zoomOut') : t('chats.zoomIn')}
              onClick={() => setZoomed((z) => !z)}
              className="text-white hover:bg-white/15"
            >
              {zoomed ? <ZoomOut className="h-5 w-5" /> : <ZoomIn className="h-5 w-5" />}
            </IconButton>
          )}
          <IconButton
            label={t('app.close')}
            onClick={onClose}
            className="text-white hover:bg-white/15"
          >
            <X className="h-5 w-5" />
          </IconButton>
        </div>
      </div>

      <div
        className="relative flex flex-1 items-center justify-center overflow-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {activeIndex > 0 && (
          <IconButton
            label={t('status.prevStatus')}
            onClick={() => {
              setZoomed(false);
              onSelectIndex(activeIndex - 1);
            }}
            className="absolute start-2 z-10 bg-black/50 text-white hover:bg-black/75"
          >
            <ChevronLeft className="h-6 w-6 rtl:rotate-180" />
          </IconButton>
        )}

        {current.kind === 'video' ? (
          <video
            src={resolvedMediaUrl}
            poster={current.thumbnailUrl}
            controls
            autoPlay
            className="max-h-[75vh] max-w-full rounded-2xl"
          />
        ) : (
          <img
            src={resolvedMediaUrl}
            alt={current.mediaName || current.text}
            onClick={() => setZoomed((z) => !z)}
            className={`max-h-[75vh] rounded-2xl object-contain transition-transform cursor-zoom-in ${
              zoomed ? 'scale-150 cursor-zoom-out' : 'scale-100'
            }`}
          />
        )}

        {activeIndex < items.length - 1 && (
          <IconButton
            label={t('status.nextStatus')}
            onClick={() => {
              setZoomed(false);
              onSelectIndex(activeIndex + 1);
            }}
            className="absolute end-2 z-10 bg-black/50 text-white hover:bg-black/75"
          >
            <ChevronRight className="h-6 w-6 rtl:rotate-180" />
          </IconButton>
        )}
      </div>

      {current.text && (
        <p className="text-center text-sm text-slate-200">{current.text}</p>
      )}
    </div>
  );
}

export function VoiceRecorderBar({
  onCancel,
  onSend,
}: {
  onCancel: () => void;
  onSend: (blob: Blob, durationSec: number) => void;
}) {
  const { t } = useTranslation();
  const [seconds, setSeconds] = useState(0);
  const [paused, setPaused] = useState(false);
  const [micState, setMicState] = useState<'recording' | 'denied' | 'missing' | 'unsupported'>(
    'recording'
  );
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chosenMimeRef = useRef<string>('audio/webm');
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const mountedRef = useRef(true);

  const stopTracks = () => {
    try {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    } catch {
      // ignore cleanup error
    }
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    recorderRef.current = null;
  };

  const startRec = async () => {
    stopTracks();
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        if (mountedRef.current) setMicState('unsupported');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((tr) => tr.stop());
        return;
      }
      streamRef.current = stream;
      const candidateMime = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ].find((m) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(m));
      chosenMimeRef.current = candidateMime || 'audio/webm';
      const rec = candidateMime
        ? new MediaRecorder(stream, { mimeType: candidateMime })
        : new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.start(250);
      recorderRef.current = rec;
      if (mountedRef.current) {
        setMicState('recording');
        setPaused(false);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setMicState('denied');
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setMicState('missing');
      } else {
        setMicState('unsupported');
      }
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    void startRec();
    return () => {
      mountedRef.current = false;
      stopTracks();
    };
  }, []);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [paused]);

  const togglePause = () => {
    const rec = recorderRef.current;
    if (rec) {
      if (paused && rec.state === 'paused') rec.resume();
      else if (!paused && rec.state === 'recording') rec.pause();
    }
    setPaused((p) => !p);
  };

  const handleFinishAndSend = async () => {
    const dur = Math.max(1, seconds);
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        rec.onstop = () => resolve();
        rec.stop();
      });
    }
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    const blob =
      chunksRef.current.length > 0
        ? new Blob(chunksRef.current, { type: rec?.mimeType || chosenMimeRef.current || 'audio/webm' })
        : new Blob([new Uint8Array(createSilentWavBytes(dur))], { type: 'audio/wav' });
    onSend(blob, dur);
  };

  const statusText =
    micState === 'denied'
      ? t('chats.voiceMicDenied')
      : micState === 'missing'
      ? t('chats.voiceMicMissing')
      : micState === 'unsupported'
      ? t('chats.voiceMicUnsupported')
      : t('chats.recordingVoice');

  return (
    <div className="space-y-1.5 rounded-2xl border border-[var(--nv-primary)]/40 bg-[var(--nv-surface-container)] px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
              micState !== 'recording'
                ? 'bg-amber-500'
                : paused
                ? 'bg-amber-500'
                : 'bg-[var(--nv-danger)] animate-pulse'
            }`}
          />
          <bdi dir="ltr" className="font-mono-code text-sm font-bold text-[var(--nv-on-surface)] tabular-nums">
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
          </bdi>
          <div className="hidden sm:flex items-center gap-0.5">
            {[6, 12, 8, 14, 10, 16, 7, 13, 9, 11].map((h, idx) => (
              <span
                key={idx}
                className={`w-1 rounded-full ${
                  paused || micState !== 'recording'
                    ? 'bg-[var(--nv-outline)]'
                    : 'bg-[var(--nv-primary)]'
                }`}
                style={{ height: `${paused ? 4 : h}px` }}
              />
            ))}
          </div>
          <span className="truncate text-[11px] font-medium text-[var(--nv-on-surface-variant)]">
            {statusText}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <IconButton label={t('app.cancel')} onClick={onCancel}>
            <Trash2 className="h-4 w-4 text-[var(--nv-danger)]" />
          </IconButton>
          {(micState === 'denied' || micState === 'missing') && (
            <Button size="sm" variant="secondary" onClick={() => void startRec()}>
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t('chats.retryMic')}</span>
            </Button>
          )}
          {micState === 'recording' && (
            <IconButton
              label={paused ? t('chats.resumeVoice') : t('chats.pauseVoice')}
              onClick={togglePause}
            >
              {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </IconButton>
          )}
          <Button size="sm" onClick={handleFinishAndSend}>
            {micState === 'recording' ? (
              <Send className="h-4 w-4 rtl:rotate-180" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
            <span>
              {micState === 'recording' ? t('chats.send') : t('chats.sendDemoClip')}
            </span>
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ContactProfileSheet({
  profile,
  avatarUrl,
  isBlocked,
  isMuted,
  onClose,
  onStartChat,
  onOpenMedia,
  onToggleMute,
  onToggleBlock,
  onReport,
}: {
  profile: Profile | null;
  avatarUrl?: string;
  isBlocked: boolean;
  isMuted?: boolean;
  onClose: () => void;
  onStartChat?: () => void;
  onOpenMedia?: () => void;
  onToggleMute?: () => void;
  onToggleBlock: () => void;
  onReport: () => void;
}) {
  const { t } = useTranslation();
  if (!profile) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={profile.displayName}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 backdrop-blur-xs sm:items-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <Avatar
              name={profile.displayName}
              color={profile.avatarColor}
              imageUrl={avatarUrl}
              online={profile.online}
              size="lg"
            />
            <div>
              <h3 className="text-lg font-bold text-[var(--nv-on-surface)]">{profile.displayName}</h3>
              <bdi dir="ltr" className="text-xs font-mono-code text-[var(--nv-primary)]">
                @{profile.username}
              </bdi>
              {profile.phone && (
                <p className="mt-0.5 text-xs text-[var(--nv-on-surface-variant)]">
                  <bdi dir="ltr" className="font-mono-code">{profile.phone}</bdi>
                </p>
              )}
            </div>
          </div>
          <IconButton label={t('app.close')} onClick={onClose}>
            <X className="h-5 w-5" />
          </IconButton>
        </div>

        {profile.about && (
          <div className="rounded-2xl bg-[var(--nv-surface-low)] p-3 text-xs text-[var(--nv-on-surface)]">
            {profile.about}
          </div>
        )}

        <div className="flex items-center gap-2 rounded-2xl bg-[var(--nv-surface-low)] p-3 text-xs">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--nv-primary)]" />
          <div className="min-w-0">
            <p className="font-bold text-[var(--nv-on-surface)]">{t('auth.publicFingerprint')}</p>
            <bdi dir="ltr" className="font-mono-code text-[var(--nv-on-surface-variant)]">
              {profile.publicKeyFingerprint}
            </bdi>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {onStartChat && (
            <Button size="sm" onClick={onStartChat}>
              {t('chats.messageBtn')}
            </Button>
          )}
          {onOpenMedia && (
            <Button size="sm" variant="secondary" onClick={onOpenMedia}>
              <ImageIcon className="h-4 w-4" />
              <span>{t('chats.mediaDocsBtn')}</span>
            </Button>
          )}
          {onToggleMute && (
            <Button size="sm" variant="secondary" onClick={onToggleMute}>
              <VolumeX className="h-4 w-4" />
              <span>{isMuted ? t('status.unmute') : t('chats.muteChat')}</span>
            </Button>
          )}
          <Button size="sm" variant={isBlocked ? 'secondary' : 'destructive'} onClick={onToggleBlock}>
            <Ban className="h-4 w-4" />
            <span>{isBlocked ? t('settings.unblock') : t('chats.blockUser')}</span>
          </Button>
        </div>

        <Button
          size="sm"
          variant="ghost"
          className="w-full text-[var(--nv-danger)]"
          onClick={onReport}
        >
          <Flag className="h-4 w-4" />
          <span>{t('chats.actions.report')}</span>
        </Button>
      </div>
    </div>
  );
}

export function LocationPickerModal({
  open,
  onClose,
  onSendLocation,
}: {
  open: boolean;
  onClose: () => void;
  onSendLocation: (loc: { lat: number; lng: number; label: string }) => void;
}) {
  const { t } = useTranslation();
  const [label, setLabel] = useState('Gulberg III, Lahore');
  const [coords, setCoords] = useState({ lat: 31.5204, lng: 74.3587 });
  const [locating, setLocating] = useState(false);

  if (!open) return null;

  const detectCurrent = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        });
        setLabel(t('chats.currentLocationLabel'));
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { timeout: 3000 }
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('chats.shareLocationTitle')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[var(--nv-primary)]" />
            <span>{t('chats.shareLocationTitle')}</span>
          </h3>
          <IconButton label={t('app.close')} onClick={onClose}>
            <X className="h-5 w-5" />
          </IconButton>
        </div>

        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={t('chats.locationLabelPlaceholder')}
          className="min-h-[48px] w-full rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-3.5 text-sm"
        />

        <div className="flex items-center justify-between rounded-xl bg-[var(--nv-surface-low)] px-3.5 py-2.5 text-xs">
          <bdi dir="ltr" className="font-mono-code text-[var(--nv-on-surface-variant)]">
            {coords.lat}, {coords.lng}
          </bdi>
          <Button size="sm" variant="secondary" onClick={detectCurrent} disabled={locating}>
            {locating ? t('auth.sending') : t('chats.useGps')}
          </Button>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t('app.cancel')}
          </Button>
          <Button
            onClick={() => {
              onSendLocation({ lat: coords.lat, lng: coords.lng, label: label.trim() || 'Shared Pin' });
              onClose();
            }}
          >
            <Send className="h-4 w-4 rtl:rotate-180" />
            <span>{t('chats.sendLocation')}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ContactSharePickerModal({
  open,
  profiles,
  onClose,
  onSelectContact,
}: {
  open: boolean;
  profiles: Profile[];
  onClose: () => void;
  onSelectContact: (p: Profile) => void;
}) {
  const { t } = useTranslation();
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('chats.shareContactTitle')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-5 shadow-2xl space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-[var(--nv-primary)]" />
            <span>{t('chats.shareContactTitle')}</span>
          </h3>
          <IconButton label={t('app.close')} onClick={onClose}>
            <X className="h-5 w-5" />
          </IconButton>
        </div>
        <div className="max-h-72 space-y-1.5 overflow-y-auto">
          {profiles.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                onSelectContact(p);
                onClose();
              }}
              className="flex min-h-[56px] w-full items-center justify-between rounded-xl bg-[var(--nv-surface-low)] px-3 text-start hover:bg-[var(--nv-surface-container)] cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Avatar name={p.displayName} color={p.avatarColor} size="sm" />
                <div>
                  <p className="text-sm font-bold">{p.displayName}</p>
                  <bdi dir="ltr" className="text-xs font-mono-code text-[var(--nv-on-surface-variant)]">
                    @{p.username}
                  </bdi>
                </div>
              </div>
              <Send className="h-4 w-4 text-[var(--nv-primary)] rtl:rotate-180" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
