import { isSupabaseConfigured } from './supabase';

/**
 * Feature flags for staged capabilities that require external engineering / audits
 * before turning on in production.
 */
const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
const isLocalDev = Boolean(env?.DEV) && env?.MODE !== 'production';

const REAL_E2EE_IMPLEMENTED = false;

export function normalizeBaseUrl(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(trimmed)) {
    return `http://${trimmed}`;
  }
  return `https://${trimmed}`;
}

const normalizedAiBase = normalizeBaseUrl(env?.VITE_AI_API_BASE);

export const FEATURE_FLAGS = {
  /**
   * TODO: Set REAL_E2EE_IMPLEMENTED=true and VITE_ENABLE_REAL_E2EE=true once
   * @privacyresearch/libsignal-protocol-typescript (Signal PQ-XDH + Double Ratchet)
   * Web Worker implementation passes external security audit.
   */
  ENABLE_REAL_E2EE:
    REAL_E2EE_IMPLEMENTED && env?.VITE_ENABLE_REAL_E2EE === 'true',

  /**
   * TODO: Set VITE_ENABLE_GROUP_SFU=true once Cloudflare Calls / LiveKit SFU room tokens
   * are provisioned server-side.
   */
  ENABLE_GROUP_SFU: env?.VITE_ENABLE_GROUP_SFU === 'true',

  /**
   * Enables calling the external Cloudflare Worker AI proxy at VITE_AI_API_BASE.
   * When false or VITE_AI_API_BASE is unset, uses deterministic client-side demo responses.
   */
  ENABLE_AI_BACKEND:
    env?.VITE_ENABLE_AI_BACKEND === 'true' && Boolean(normalizedAiBase),

  AI_API_BASE: normalizedAiBase,

  /**
   * When VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY is empty, ALWAYS use the local mock
   * backend regardless of VITE_DEMO_MODE so login and all app flows work offline.
   */
  FORCE_LOCAL_DEMO_BACKEND: !isSupabaseConfigured,

  /**
   * Explicit demo mode toggle (VITE_DEMO_MODE=true). Required to enable demo admin credentials
   * or persist demo admin state in localStorage.
   */
  DEMO_MODE: env?.VITE_DEMO_MODE === 'true',

  /**
   * Demo UI shortcuts ("Skip to demo", sample OTP hints) are visible in local dev,
   * when VITE_DEMO_MODE=true, or whenever Supabase env vars are empty.
   */
  SHOW_DEMO_SHORTCUTS:
    !isSupabaseConfigured || isLocalDev || env?.VITE_DEMO_MODE === 'true',
} as const;
