import React from 'react';
import {
  Mic,
  MicOff,
  PhoneOff,
  Shield,
  UserPlus,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import { Avatar } from '@/src/components/common/CoreUI';
import type { CallParticipant } from '@/src/types/nova';
import { useTranslation } from 'react-i18next';

/**
 * Call security banner — explicitly avoids claiming E2EE on calls per PRD FR-C3 / TRD §6.
 */
export function CallStateBanner({
  kindLabel,
  reconnecting,
}: {
  kindLabel: string;
  reconnecting?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-1.5 text-center">
      <div className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-slate-100 backdrop-blur-md">
        <Shield className="h-3.5 w-3.5 text-blue-300" aria-hidden="true" />
        <span>{kindLabel}</span>
      </div>
      <p className="max-w-xs text-[11px] text-slate-300">{t('app.callNotE2eeNotice')}</p>
      {reconnecting && (
        <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-200">
          <Wifi className="h-3.5 w-3.5 animate-pulse" />
          <span>{t('calls.reconnecting')}</span>
        </div>
      )}
    </div>
  );
}

export function CallControls({
  isVideo,
  micMuted,
  cameraOn,
  speakerOn,
  isGroup,
  onToggleMic,
  onToggleCamera,
  onToggleSpeaker,
  onAddPerson,
  onEndCall,
}: {
  isVideo: boolean;
  micMuted: boolean;
  cameraOn: boolean;
  speakerOn: boolean;
  isGroup?: boolean;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onToggleSpeaker: () => void;
  onAddPerson?: () => void;
  onEndCall: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center justify-center gap-3 rounded-3xl border border-white/10 bg-slate-900/85 px-5 py-4 backdrop-blur-xl">
      <button
        type="button"
        aria-label={micMuted ? t('calls.unmute') : t('calls.mute')}
        onClick={onToggleMic}
        className={`flex min-h-[52px] min-w-[52px] flex-col items-center justify-center rounded-2xl px-3 text-xs font-semibold transition-colors cursor-pointer ${
          micMuted ? 'bg-white text-slate-950' : 'bg-white/15 text-white hover:bg-white/25'
        }`}
      >
        {micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
      </button>

      {isVideo && (
        <button
          type="button"
          aria-label={cameraOn ? t('calls.camToggleOff') : t('calls.camToggleOn')}
          onClick={onToggleCamera}
          className={`flex min-h-[52px] min-w-[52px] flex-col items-center justify-center rounded-2xl px-3 text-xs font-semibold transition-colors cursor-pointer ${
            !cameraOn ? 'bg-white text-slate-950' : 'bg-white/15 text-white hover:bg-white/25'
          }`}
        >
          {cameraOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
        </button>
      )}

      <button
        type="button"
        aria-label={t('calls.speaker')}
        onClick={onToggleSpeaker}
        className={`flex min-h-[52px] min-w-[52px] flex-col items-center justify-center rounded-2xl px-3 text-xs font-semibold transition-colors cursor-pointer ${
          speakerOn ? 'bg-blue-500/30 text-blue-200' : 'bg-white/15 text-white hover:bg-white/25'
        }`}
      >
        {speakerOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
      </button>

      {isGroup && onAddPerson && (
        <button
          type="button"
          aria-label={t('calls.addPerson')}
          onClick={onAddPerson}
          className="flex min-h-[52px] min-w-[52px] items-center justify-center rounded-2xl bg-white/15 px-3 text-white hover:bg-white/25 cursor-pointer"
        >
          <UserPlus className="h-5 w-5" />
        </button>
      )}

      <button
        type="button"
        aria-label={isGroup ? t('calls.leave') : t('calls.endCall')}
        onClick={onEndCall}
        className="flex min-h-[52px] min-w-[64px] items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 text-sm font-bold text-white hover:bg-red-700 cursor-pointer"
      >
        <PhoneOff className="h-5 w-5" />
        <span className="hidden sm:inline">{isGroup ? t('calls.leave') : t('calls.endCall')}</span>
      </button>
    </div>
  );
}

export function ParticipantTile({
  participant,
  isVideo,
}: {
  participant: CallParticipant;
  isVideo: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={`relative flex min-h-[160px] flex-col items-center justify-center overflow-hidden rounded-2xl border bg-slate-900 p-4 transition-all ${
        participant.speaking
          ? 'border-[var(--nv-accent)] ring-2 ring-[var(--nv-accent)]/60'
          : 'border-white/10'
      }`}
    >
      {isVideo && participant.cameraOn && (
        <div
          className="absolute inset-0 opacity-30"
          style={{
            background: `radial-gradient(circle at 30% 30%, ${participant.avatarColor}, #060E20)`,
          }}
        />
      )}
      <div className="relative z-10 flex flex-col items-center gap-2">
        <Avatar name={participant.displayName} color={participant.avatarColor} size="lg" />
        <p className="text-sm font-bold text-white">{participant.displayName}</p>
        <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
          {participant.muted ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-red-500/20 px-2 py-0.5 text-red-200">
              <MicOff className="h-3 w-3" /> {t('calls.mutedBadge')}
            </span>
          ) : participant.speaking ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-0.5 text-emerald-200">
              <Mic className="h-3 w-3" /> {t('calls.speakingBadge')}
            </span>
          ) : (
            <span className="text-slate-400">{t('calls.connectedBadge')}</span>
          )}
        </div>
      </div>
    </div>
  );
}

export function ParticipantGrid({
  participants,
  isVideo,
}: {
  participants: CallParticipant[];
  isVideo: boolean;
}) {
  const capped = participants.slice(0, 8);
  return (
    <div className="grid w-full max-w-4xl grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {capped.map((p) => (
        <ParticipantTile key={p.userId} participant={p} isVideo={isVideo} />
      ))}
    </div>
  );
}
