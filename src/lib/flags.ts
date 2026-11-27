const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

/**
 * Feature flags for staged capabilities that require external engineering / audits
 * before turning on in production.
 */
export const FEATURE_FLAGS = {
  /**
   * TODO: Set VITE_ENABLE_REAL_E2EE=true once @privacyresearch/libsignal-protocol-typescript
   * (Signal PQ-XDH + Double Ratchet) Web Worker implementation passes external security audit.
   */
  ENABLE_REAL_E2EE: env.VITE_ENABLE_REAL_E2EE === 'true',

  /**
   * TODO: Set VITE_ENABLE_GROUP_SFU=true once Cloudflare Calls / LiveKit SFU room tokens
   * are provisioned server-side.
   */
  ENABLE_GROUP_SFU: env.VITE_ENABLE_GROUP_SFU === 'true',

  /**
   * Enables calling the external Cloudflare Worker AI proxy at VITE_AI_API_BASE.
   * When false or VITE_AI_API_BASE is unset, uses deterministic client-side demo responses.
   */
  ENABLE_AI_BACKEND:
    env.VITE_ENABLE_AI_BACKEND === 'true' &&
    Boolean(env.VITE_AI_API_BASE),

  AI_API_BASE: env.VITE_AI_API_BASE || '',
} as const;
