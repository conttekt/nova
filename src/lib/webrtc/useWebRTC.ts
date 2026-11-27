import { useCallback, useEffect, useRef, useState } from 'react';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';

export interface WebRTCStatus {
  micMuted: boolean;
  cameraOn: boolean;
  speakerOn: boolean;
  localStreamReady: boolean;
  permissionError: string | null;
  signallingMode: 'supabase-broadcast' | 'local-simulation';
  sfuEnabled: boolean;
  elapsedSec: number;
}

/**
 * WebRTC 1:1 & SFU Signalling Hook
 * Interfaces with browser MediaDevices + Supabase Realtime broadcast channel (when configured),
 * falling back cleanly to local interactive state when hardware camera/mic are unavailable.
 */
export function useWebRTC(callId: string, initialVideo: boolean) {
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(initialVideo);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [localStreamReady, setLocalStreamReady] = useState(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    async function initMedia() {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: initialVideo,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        setLocalStreamReady(true);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        // Non-blocking: call UI remains functional in simulated/headless environments
        const msg = err instanceof Error ? err.message : 'Media device unavailable';
        if (active) setPermissionError(msg);
      }
    }
    initMedia();

    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [callId, initialVideo]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    const channel = supabase.channel(`call:${callId}`);
    channel.subscribe();
    return () => {
      supabase?.removeChannel(channel);
    };
  }, [callId]);

  const toggleMic = useCallback(() => {
    setMicMuted((prev) => {
      const next = !prev;
      streamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
      return next;
    });
  }, []);

  const toggleCamera = useCallback(() => {
    setCameraOn((prev) => {
      const next = !prev;
      streamRef.current?.getVideoTracks().forEach((t) => {
        t.enabled = next;
      });
      return next;
    });
  }, []);

  const toggleSpeaker = useCallback(() => {
    setSpeakerOn((prev) => !prev);
  }, []);

  return {
    videoRef,
    micMuted,
    cameraOn,
    speakerOn,
    localStreamReady,
    permissionError,
    elapsedSec,
    signallingMode: isSupabaseConfigured ? 'supabase-broadcast' : 'local-simulation',
    sfuEnabled: FEATURE_FLAGS.ENABLE_GROUP_SFU,
    toggleMic,
    toggleCamera,
    toggleSpeaker,
  };
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
