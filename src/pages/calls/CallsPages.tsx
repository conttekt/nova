import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  Shield,
  Users,
  Video,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '@/src/layouts/DesktopShell';
import {
  Avatar,
  Button,
  IconButton,
  PageTopBar,
} from '@/src/components/common/CoreUI';
import { EmptyState, OfflineBanner } from '@/src/components/common/StatesAndModals';
import {
  CallControls,
  CallStateBanner,
  ParticipantGrid,
} from '@/src/components/calls/CallComponents';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import { formatDuration, useWebRTC } from '@/src/lib/webrtc/useWebRTC';
import { novaService } from '@/src/lib/services';
import { useNovaDb } from '@/src/hooks/useNovaDb';
import { useAppStore } from '@/src/store/useAppStore';
import type { CallParticipant } from '@/src/types/nova';

export function CallsHistoryPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const startCallSession = useAppStore((s) => s.startCallSession);

  const triggerCall = (
    peerName: string,
    avatarColor: string,
    kind: 'voice' | 'video',
    phase: 'outgoing' | 'incoming',
    isGroup = false,
    convId = 'conv-elena'
  ) => {
    startCallSession({
      id: `call-${Date.now()}`,
      conversationId: convId,
      peerName,
      avatarColor,
      kind,
      isGroup,
      phase,
      startedAt: Date.now(),
    });
    if (isGroup) {
      navigate(`/call/group/${kind}/${convId}`);
    } else {
      navigate(`/call/${phase === 'incoming' ? 'in' : 'out'}/${kind}`);
    }
  };

  return (
    <AppShell>
      <OfflineBanner />
      <PageTopBar
        title={t('calls.title')}
        subtitle={t('calls.subtitle')}
        rightSlot={
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => triggerCall('Design Team', '#1E40AF', 'video', 'outgoing', true, 'conv-design-team')}
            >
              <Users className="h-4 w-4" />
              <span>{t('calls.groupCallBtn')}</span>
            </Button>
          </div>
        }
      />

      <main className="mx-auto max-w-3xl space-y-4 p-4">
        <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-low)] p-3.5 text-xs text-[var(--nv-on-surface-variant)]">
          <Shield className="h-4 w-4 shrink-0 text-[var(--nv-primary)] mt-0.5" />
          <span>{t('app.callNotE2eeNotice')}</span>
        </div>

        {/* Quick Ring Simulations (dev / demo mode only) */}
        {FEATURE_FLAGS.SHOW_DEMO_SHORTCUTS && (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => triggerCall('Elena Rostova', '#0F766E', 'voice', 'incoming')}
            >
              <PhoneIncoming className="h-4 w-4 text-[var(--nv-success)]" />
              <span>{t('calls.simIncomingVoice')}</span>
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => triggerCall('David Kim', '#4338CA', 'video', 'incoming')}
            >
              <Video className="h-4 w-4 text-[var(--nv-primary)]" />
              <span>{t('calls.simIncomingVideo')}</span>
            </Button>
          </div>
        )}

        {db.calls.length === 0 ? (
          <EmptyState
            icon={<Phone className="h-7 w-7" />}
            title={t('calls.emptyTitle')}
            description={t('calls.emptyDesc')}
          />
        ) : (
          <div className="space-y-2">
            {db.calls.map((call) => {
              const isMissed = call.state === 'missed';
              return (
                <div
                  key={call.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] p-3.5"
                >
                  <button
                    type="button"
                    onClick={() => navigate(`/calls/${call.id}`)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-start cursor-pointer"
                  >
                    <Avatar name={call.peerName} color={call.avatarColor} isGroup={call.isGroup} />
                    <div className="min-w-0">
                      <p className={`truncate text-sm font-bold ${isMissed ? 'text-[var(--nv-danger)]' : 'text-[var(--nv-on-surface)]'}`}>
                        {call.peerName}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--nv-on-surface-variant)]">
                        {isMissed ? (
                          <PhoneMissed className="h-3.5 w-3.5 text-[var(--nv-danger)]" />
                        ) : call.direction === 'incoming' ? (
                          <ArrowDownLeft className="h-3.5 w-3.5 text-[var(--nv-success)]" />
                        ) : (
                          <ArrowUpRight className="h-3.5 w-3.5 text-[var(--nv-primary)]" />
                        )}
                        <span>
                          {isMissed ? t('calls.missed') : call.direction === 'incoming' ? t('calls.incoming') : t('calls.outgoing')}
                        </span>
                        <span>•</span>
                        <bdi dir="ltr" className="tabular-nums">
                          {new Date(call.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </bdi>
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-1">
                    <IconButton
                      label={call.peerName}
                      onClick={() =>
                        triggerCall(
                          call.peerName,
                          call.avatarColor,
                          call.kind,
                          'outgoing',
                          call.isGroup,
                          call.conversationId
                        )
                      }
                    >
                      {call.kind === 'video' ? (
                        <Video className="h-5 w-5 text-[var(--nv-primary)]" />
                      ) : (
                        <PhoneCall className="h-5 w-5 text-[var(--nv-primary)]" />
                      )}
                    </IconButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </AppShell>
  );
}

export function CallDetailsPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const db = useNovaDb();
  const startCallSession = useAppStore((s) => s.startCallSession);

  const call = db.calls.find((c) => c.id === id) ?? db.calls[0];
  if (!call) return null;

  const callBack = (kind: 'voice' | 'video') => {
    startCallSession({
      id: `call-${Date.now()}`,
      conversationId: call.conversationId,
      peerName: call.peerName,
      avatarColor: call.avatarColor,
      kind,
      isGroup: call.isGroup,
      phase: 'outgoing',
      startedAt: Date.now(),
    });
    navigate(call.isGroup ? `/call/group/${kind}/${call.conversationId}` : `/call/out/${kind}`);
  };

  return (
    <AppShell hideBottomNav>
      <PageTopBar title={t('calls.detailsTitle')} onBack={() => navigate('/calls')} />
      <main className="mx-auto max-w-xl space-y-4 p-4">
        <div className="rounded-3xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-6 text-center space-y-3">
          <div className="flex justify-center">
            <Avatar name={call.peerName} color={call.avatarColor} isGroup={call.isGroup} size="xl" />
          </div>
          <h2 className="text-xl font-bold">{call.peerName}</h2>
          <p className="text-xs font-semibold uppercase text-[var(--nv-on-surface-variant)]">
            {call.isGroup
              ? t('calls.groupCallLabel')
              : call.kind === 'video'
              ? t('calls.videoCall')
              : t('calls.voiceCall')}{' '}
            • {call.state}
          </p>
          <p className="font-mono-code text-sm tabular-nums">
            {t('calls.duration', { duration: formatDuration(call.durationSec) })}
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Button onClick={() => callBack('voice')}>
              <Phone className="h-4 w-4" />
              <span>{t('calls.voiceCallBtn')}</span>
            </Button>
            <Button variant="secondary" onClick={() => callBack('video')}>
              <Video className="h-4 w-4" />
              <span>{t('calls.videoCallBtn')}</span>
            </Button>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-4 space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
            {t('calls.participantsTitle', { count: call.participants.length })}
          </h3>
          {call.participants.map((p) => (
            <div key={p.userId} className="flex items-center gap-3 rounded-xl bg-[var(--nv-surface-low)] p-2.5">
              <Avatar name={p.displayName} color={p.avatarColor} size="sm" />
              <span className="text-sm font-semibold">{p.displayName}</span>
            </div>
          ))}
        </div>
      </main>
    </AppShell>
  );
}

export function CallRoomPage({
  mode,
  kind,
}: {
  mode: 'out' | 'in' | 'active';
  kind: 'voice' | 'video';
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const activeCall = useAppStore((s) => s.activeCall);
  const endCallSession = useAppStore((s) => s.endCallSession);
  const updateCallPhase = useAppStore((s) => s.updateCallPhase);

  const peerName = activeCall?.peerName || 'Elena Rostova';
  const avatarColor = activeCall?.avatarColor || '#0F766E';

  const rtc = useWebRTC(activeCall?.id || 'demo-1on1', kind === 'video');

  const handleEnd = () => {
    novaService.logCall({
      conversationId: activeCall?.conversationId || 'conv-elena',
      peerName,
      avatarColor,
      kind,
      isGroup: false,
      durationSec: mode === 'active' ? rtc.elapsedSec : 0,
      state: mode === 'in' ? 'declined' : 'ended',
    });
    endCallSession();
    navigate('/calls');
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-gradient-to-b from-[#060E20] via-[#0B1326] to-[#060E20] p-6 text-white">
      <CallStateBanner
        kindLabel={kind === 'video' ? t('calls.videoCall') : t('calls.voiceCall')}
      />

      {/* Main Stage */}
      <div className="flex flex-1 flex-col items-center justify-center gap-4">
        {kind === 'video' && mode === 'active' && (
          <div className="relative flex h-64 w-full max-w-xl items-center justify-center overflow-hidden rounded-3xl border border-white/15 bg-slate-900/90 shadow-2xl">
            <Avatar name={peerName} color={avatarColor} size="xl" />
            <div className="absolute bottom-3 end-3 flex h-28 w-20 items-center justify-center overflow-hidden rounded-2xl border border-white/25 bg-slate-800 shadow-lg">
              {rtc.cameraOn ? (
                <video ref={rtc.videoRef} autoPlay muted playsInline className="h-full w-full object-cover" />
              ) : (
                <span className="text-[10px] font-bold text-slate-300">{t('calls.camOff')}</span>
              )}
            </div>
          </div>
        )}

        {(kind === 'voice' || mode !== 'active') && (
          <div className="relative flex items-center justify-center">
            {mode !== 'active' && (
              <span className="absolute h-32 w-32 animate-ping rounded-full bg-blue-500/20" />
            )}
            <Avatar name={peerName} color={avatarColor} size="xl" />
          </div>
        )}

        <div className="text-center">
          <h1 className="text-2xl font-extrabold">{peerName}</h1>
          <p className="mt-1 font-mono-code text-sm text-blue-200 tabular-nums">
            {mode === 'out'
              ? t('calls.ringing')
              : mode === 'in'
              ? t('calls.incomingPrefix', {
                  label: kind === 'video' ? t('calls.videoCall') : t('calls.voiceCall'),
                })
              : formatDuration(rtc.elapsedSec)}
          </p>
        </div>

        {mode === 'out' && FEATURE_FLAGS.SHOW_DEMO_SHORTCUTS && (
          <Button
            size="sm"
            variant="tertiary"
            onClick={() => {
              updateCallPhase('active');
              navigate(`/call/active/${kind}`);
            }}
          >
            {t('calls.simAnswer')}
          </Button>
        )}
      </div>

      {/* Controls */}
      <div className="mx-auto flex w-full max-w-md justify-center pb-safe">
        {mode === 'in' ? (
          <div className="flex w-full gap-4">
            <Button variant="destructive" size="lg" className="flex-1" onClick={handleEnd}>
              {t('calls.decline')}
            </Button>
            <Button
              size="lg"
              className="flex-1 bg-emerald-600 hover:bg-emerald-700"
              onClick={() => {
                updateCallPhase('active');
                navigate(`/call/active/${kind}`);
              }}
            >
              {t('calls.accept')}
            </Button>
          </div>
        ) : (
          <CallControls
            isVideo={kind === 'video'}
            micMuted={rtc.micMuted}
            cameraOn={rtc.cameraOn}
            speakerOn={rtc.speakerOn}
            onToggleMic={rtc.toggleMic}
            onToggleCamera={rtc.toggleCamera}
            onToggleSpeaker={rtc.toggleSpeaker}
            onEndCall={handleEnd}
          />
        )}
      </div>
    </div>
  );
}

export function GroupCallRoomPage({ kind }: { kind: 'voice' | 'video' }) {
  const { id = 'conv-design-team' } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const pushToast = useAppStore((s) => s.pushToast);

  const conv = db.conversations.find((c) => c.id === id);
  const rtc = useWebRTC(id, kind === 'video');
  const [reconnecting, setReconnecting] = useState(false);

  const [participants, setParticipants] = useState<CallParticipant[]>([
    { userId: 'usr-me', displayName: db.me.displayName, avatarColor: db.me.avatarColor, muted: false, cameraOn: kind === 'video', speaking: false },
    { userId: 'usr-elena', displayName: 'Elena Rostova', avatarColor: '#0F766E', muted: false, cameraOn: kind === 'video', speaking: true },
    { userId: 'usr-david', displayName: 'David Kim', avatarColor: '#4338CA', muted: true, cameraOn: kind === 'video', speaking: false },
    { userId: 'usr-zainab', displayName: 'Zainab Ali', avatarColor: '#B45309', muted: false, cameraOn: false, speaking: false },
  ]);

  const addPerson = () => {
    const next = db.profiles.find(
      (p) => !participants.some((part) => part.userId === p.id)
    );
    if (!next) {
      pushToast(t('calls.maxParticipants'), 'info');
      return;
    }
    setParticipants((prev) => [
      ...prev,
      {
        userId: next.id,
        displayName: next.displayName,
        avatarColor: next.avatarColor,
        muted: false,
        cameraOn: kind === 'video',
        speaking: false,
      },
    ]);
    pushToast(t('calls.joinedGroupCall', { name: next.displayName }), 'success');
  };

  const leaveCall = () => {
    novaService.logCall({
      conversationId: id,
      peerName: conv?.title || 'Design Team',
      avatarColor: '#1E40AF',
      kind,
      isGroup: true,
      durationSec: rtc.elapsedSec,
      state: 'ended',
    });
    navigate('/calls');
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[#060E20] p-4 sm:p-6 text-white overflow-y-auto">
      <div className="flex flex-col items-center gap-2">
        <div className="flex w-full max-w-4xl items-center justify-between">
          <div>
            <h1 className="text-lg font-extrabold">{conv?.title || 'Design Team'}</h1>
            <p className="font-mono-code text-xs text-blue-200 tabular-nums">
              {t('calls.participantsCount', { count: participants.length })} • {formatDuration(rtc.elapsedSec)}
            </p>
          </div>
          {FEATURE_FLAGS.SHOW_DEMO_SHORTCUTS && (
            <button
              type="button"
              onClick={() => setReconnecting((r) => !r)}
              className="min-h-[40px] rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold hover:bg-white/20 cursor-pointer"
            >
              {reconnecting ? t('calls.resolveRelay') : t('calls.simReconnect')}
            </button>
          )}
        </div>

        <CallStateBanner
          kindLabel={kind === 'video' ? t('calls.groupVideoCall') : t('calls.groupVoiceCall')}
          reconnecting={reconnecting}
        />
      </div>

      <div className="my-6 flex flex-1 items-center justify-center">
        <ParticipantGrid
          participants={participants.map((p) =>
            p.userId === 'usr-me' ? { ...p, muted: rtc.micMuted, cameraOn: rtc.cameraOn } : p
          )}
          isVideo={kind === 'video'}
        />
      </div>

      <div className="mx-auto flex w-full max-w-lg justify-center pb-safe">
        <CallControls
          isVideo={kind === 'video'}
          isGroup
          micMuted={rtc.micMuted}
          cameraOn={rtc.cameraOn}
          speakerOn={rtc.speakerOn}
          onToggleMic={rtc.toggleMic}
          onToggleCamera={rtc.toggleCamera}
          onToggleSpeaker={rtc.toggleSpeaker}
          onAddPerson={addPerson}
          onEndCall={leaveCall}
        />
      </div>
    </div>
  );
}
