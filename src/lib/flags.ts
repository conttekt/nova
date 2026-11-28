/**
 * Feature flags for staged capabilities that require external engineering / audits
 * before turning on in production.
 */
const isLocalDev =
  Boolean(import.meta.env?.DEV) && import.meta.env?.MODE !== 'production';

export const FEATURE_FLAGS = {
  /**
   * TODO: Set VITE_ENABLE_REAL_E2EE=true once @privacyresearch/libsignal-protocol-typescript
   * (Signal PQ-XDH + Double Ratchet) Web Worker implementation passes external security audit.
   */
  ENABLE_REAL_E2EE: import.meta.env?.VITE_ENABLE_REAL_E2EE === 'true',

  /**
   * TODO: Set VITE_ENABLE_GROUP_SFU=true once Cloudflare Calls / LiveKit SFU room tokens
   * are provisioned server-side.
   */
  ENABLE_GROUP_SFU: import.meta.env?.VITE_ENABLE_GROUP_SFU === 'true',

  /**
   * Enables calling the external Cloudflare Worker AI proxy at VITE_AI_API_BASE.
   * When false or VITE_AI_API_BASE is unset, uses deterministic client-side demo responses.
   */
  ENABLE_AI_BACKEND:
    import.meta.env?.VITE_ENABLE_AI_BACKEND === 'true' &&
    Boolean(import.meta.env?.VITE_AI_API_BASE),

  AI_API_BASE: import.meta.env?.VITE_AI_API_BASE || '',

  /**
   * Explicit demo mode toggle (VITE_DEMO_MODE=true). Required to enable demo admin credentials
   * or persist demo admin state in localStorage.
   */
  DEMO_MODE: import.meta.env?.VITE_DEMO_MODE === 'true',

  /**
   * Demo UI shortcuts ("Skip to demo", sample OTP hints) are visible ONLY in local dev
   * or when VITE_DEMO_MODE=true is explicitly enabled.
   */
  SHOW_DEMO_SHORTCUTS:
    isLocalDev || import.meta.env?.VITE_DEMO_MODE === 'true',
} as const;
