import {
  hashPhoneE164,
  normalizeE164Phone,
  validateUsernameInput,
} from '@/src/lib/media/mediaUtils';
import type { Profile } from '@/src/types/nova';
import type { StoreContext, SupabaseProfileRow } from './storeContext';

const MAX_LOOKUPS_PER_MINUTE = 20;
const MAX_LOOKUPS_PER_DAY = 200;

function formatLookupError(err: { message?: string; code?: string }): {
  human: string;
  detail: string;
  code?: string;
} {
  const rawMsg = err.message || 'Unknown lookup error';
  const code = err.code;
  const lower = `${code || ''} ${rawMsg}`.toLowerCase();
  if (lower.includes('pgrst202') || lower.includes('schema cache') || lower.includes('could not find the function')) {
    return {
      human: 'Directory lookup RPC is not deployed on Supabase yet. Apply supabase_schema.sql or check System Status.',
      detail: `${code ? `[${code}] ` : ''}${rawMsg}`,
      code,
    };
  }
  if (lower.includes('authentication required')) {
    return {
      human: 'Sign in with a live Supabase account before running remote directory lookups.',
      detail: rawMsg,
      code,
    };
  }
  if (lower.includes('rate limit') || lower.includes('daily lookup cap')) {
    return {
      human: rawMsg,
      detail: rawMsg,
      code,
    };
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return {
      human: 'Network error contacting NOVA directory. Check your connection and retry.',
      detail: rawMsg,
      code,
    };
  }
  return {
    human: 'Unable to complete directory lookup right now.',
    detail: `${code ? `[${code}] ` : ''}${rawMsg}`,
    code,
  };
}

function consumeLookupQuota(ctx: StoreContext): { ok: boolean; reason?: 'minute' | 'day' } {
  const now = Date.now();
  ctx.lookupTimestamps = ctx.lookupTimestamps.filter((ts) => now - ts < 60_000);
  if (ctx.lookupTimestamps.length >= MAX_LOOKUPS_PER_MINUTE) {
    return { ok: false, reason: 'minute' };
  }

  const today = new Date(now).toISOString().slice(0, 10);
  if (ctx.lookupDailyState.date !== today) {
    ctx.lookupDailyState.date = today;
    ctx.lookupDailyState.count = 0;
  }
  if (ctx.lookupDailyState.count >= MAX_LOOKUPS_PER_DAY) {
    return { ok: false, reason: 'day' };
  }

  ctx.lookupTimestamps.push(now);
  ctx.lookupDailyState.count += 1;
  return { ok: true };
}

export function createProfilesService(ctx: StoreContext) {
  return {
    checkUsernameAvailability(username: string): { available: boolean; valid: boolean } {
      const db = ctx.getDb();
      const clean = username.trim().toLowerCase();
      const valid = /^[a-z0-9_]{3,30}$/.test(clean);
      if (!valid) return { available: false, valid: false };
      const taken = db.profiles.some(
        (p) => p.id !== db.me.id && p.username.toLowerCase() === clean
      );
      return { available: !taken, valid: true };
    },

    updateMyProfile(
      patch: Partial<
        Pick<
          Profile,
          'displayName' | 'username' | 'about' | 'avatarColor' | 'avatarUrl' | 'language' | 'theme' | 'phone'
        >
      >
    ): Profile {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      db.me = { ...db.me, ...patch };
      db.profiles = db.profiles.map((p) => (p.id === db.me.id ? db.me : p));
      ctx.persist();

      if (configured && client) {
        void (async () => {
          let phoneHash: string | undefined;
          if (patch.phone) {
            const parsed = normalizeE164Phone('', patch.phone);
            if (parsed.valid) {
              phoneHash = await hashPhoneE164(parsed.e164);
            }
          }
          await client.from('profiles').upsert({
            id: db.me.id,
            username: db.me.username,
            display_name: db.me.displayName,
            avatar_path: db.me.avatarUrl ?? null,
            avatar_color: db.me.avatarColor,
            about: db.me.about,
            language: db.me.language,
            theme: db.me.theme,
            public_key_fingerprint: db.me.publicKeyFingerprint,
            ...(phoneHash ? { phone_hash: phoneHash, phone_verified: true } : {}),
          });
        })();
      }
      return db.me;
    },

    enableContactSync(): { matchedProfiles: Profile[] } {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const matchedIds = ['usr-elena', 'usr-david', 'usr-zainab', 'usr-omar'];
      db.contactSync = {
        enabled: true,
        consentedAt: new Date().toISOString(),
        revokedAt: null,
        syncedHashesCount: 24,
        matchedUserIds: matchedIds,
      };
      ctx.persist();
      if (configured && client) {
        void client.from('contact_sync_consent').upsert({
          user_id: db.me.id,
          enabled: true,
          consented_at: db.contactSync.consentedAt,
          revoked_at: null,
        });
      }
      return {
        matchedProfiles: db.profiles.filter((p) => matchedIds.includes(p.id)),
      };
    },

    revokeAndDeleteContactSync(): void {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const revokedAt = new Date().toISOString();
      db.contactSync = {
        enabled: false,
        consentedAt: null,
        revokedAt,
        syncedHashesCount: 0,
        matchedUserIds: [],
      };
      ctx.persist();
      if (configured && client) {
        void client.from('synced_contact_hashes').delete().eq('user_id', db.me.id);
        void client.from('contact_sync_consent').upsert({
          user_id: db.me.id,
          enabled: false,
          consented_at: null,
          revoked_at: revokedAt,
        });
      }
    },

    searchPeople(query: string): Profile[] {
      const db = ctx.getDb();
      const q = query.trim().toLowerCase().replace(/^@/, '');
      const blocked = new Set(db.blockedUserIds);
      return db.profiles.filter((p) => {
        if (p.id === db.me.id || blocked.has(p.id)) return false;
        if (!q) return true;
        return (
          p.displayName.toLowerCase().includes(q) ||
          p.username.toLowerCase().includes(q) ||
          (p.phone && p.phone.toLowerCase().includes(q))
        );
      });
    },

    async lookupByPhone(
      countryCode: string,
      rawPhone: string
    ): Promise<{
      ok: boolean;
      valid: boolean;
      e164: string;
      profile?: Profile;
      rateLimited?: boolean;
      error?: string;
      detail?: string;
      errorCode?: string;
    }> {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const parsed = normalizeE164Phone(countryCode, rawPhone);
      if (!parsed.valid) {
        return { ok: false, valid: false, e164: parsed.e164, error: 'Invalid phone number format' };
      }
      const quota = consumeLookupQuota(ctx);
      if (!quota.ok) {
        return {
          ok: false,
          valid: true,
          e164: parsed.e164,
          rateLimited: true,
          error:
            quota.reason === 'day'
              ? 'Daily lookup cap exceeded (max 200 lookups/day).'
              : 'Rate limit exceeded (max 20 lookups/min).',
        };
      }

      if (configured && client) {
        try {
          const phoneHash = await hashPhoneE164(parsed.e164);
          const { data, error } = await client.rpc('lookup_profile_by_phone', {
            p_phone_hash: phoneHash,
          });
          if (error) {
            const formatted = formatLookupError(error);
            return {
              ok: false,
              valid: true,
              e164: parsed.e164,
              rateLimited: /rate limit|daily lookup cap/i.test(error.message),
              error: formatted.human,
              detail: formatted.detail,
              errorCode: formatted.code,
            };
          }
          const rows = (data as SupabaseProfileRow[] | null) ?? [];
          if (rows[0]) {
            const row = rows[0];
          const profile: Profile = {
            id: row.id,
            username: row.username,
            displayName: row.display_name,
            avatarUrl: row.avatar_path ?? undefined,
            avatarColor: row.avatar_color ?? '#1E40AF',
            about: row.about ?? '',
            phoneVerified: true,
            emailVerified: false,
            language: 'en',
            theme: 'system',
            status: 'active',
            online: Boolean(row.online),
            lastSeen: new Date().toISOString(),
            publicKeyFingerprint: row.public_key_fingerprint ?? '0x0000...0000',
            createdAt: new Date().toISOString(),
          };
          if (!db.profiles.some((p) => p.id === profile.id)) {
            db.profiles.push(profile);
            ctx.persist();
          }
          return { ok: true, valid: true, e164: parsed.e164, profile };
        }
        return { ok: true, valid: true, e164: parsed.e164 };
        } catch (err) {
          const formatted = formatLookupError({
            message: err instanceof Error ? err.message : String(err),
          });
          return {
            ok: false,
            valid: true,
            e164: parsed.e164,
            error: formatted.human,
            detail: formatted.detail,
          };
        }
      }

      const found = db.profiles.find((p) => {
        if (p.id === db.me.id || !p.phone) return false;
        const pNorm = normalizeE164Phone('', p.phone);
        return pNorm.digitsOnly === parsed.digitsOnly;
      });
      return { ok: true, valid: true, e164: parsed.e164, profile: found };
    },

    async lookupByUsername(rawUsername: string): Promise<{
      ok: boolean;
      valid: boolean;
      username: string;
      profile?: Profile;
      rateLimited?: boolean;
      error?: string;
      detail?: string;
      errorCode?: string;
    }> {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      const parsed = validateUsernameInput(rawUsername);
      if (!parsed.valid) {
        return { ok: false, valid: false, username: parsed.clean, error: 'Invalid username format' };
      }
      const quota = consumeLookupQuota(ctx);
      if (!quota.ok) {
        return {
          ok: false,
          valid: true,
          username: parsed.clean,
          rateLimited: true,
          error:
            quota.reason === 'day'
              ? 'Daily lookup cap exceeded (max 200 lookups/day).'
              : 'Rate limit exceeded (max 20 lookups/min).',
        };
      }

      if (configured && client) {
        try {
          const { data, error } = await client.rpc('lookup_profile_by_username', {
            p_username: parsed.clean,
          });
          if (error) {
            const formatted = formatLookupError(error);
            return {
              ok: false,
              valid: true,
              username: parsed.clean,
              rateLimited: /rate limit|daily lookup cap/i.test(error.message),
              error: formatted.human,
              detail: formatted.detail,
              errorCode: formatted.code,
            };
          }
          const rows = (data as SupabaseProfileRow[] | null) ?? [];
          if (rows[0]) {
            const row = rows[0];
          const profile: Profile = {
            id: row.id,
            username: row.username,
            displayName: row.display_name,
            avatarUrl: row.avatar_path ?? undefined,
            avatarColor: row.avatar_color ?? '#1E40AF',
            about: row.about ?? '',
            phoneVerified: false,
            emailVerified: false,
            language: 'en',
            theme: 'system',
            status: 'active',
            online: Boolean(row.online),
            lastSeen: new Date().toISOString(),
            publicKeyFingerprint: row.public_key_fingerprint ?? '0x0000...0000',
            createdAt: new Date().toISOString(),
          };
          if (!db.profiles.some((p) => p.id === profile.id)) {
            db.profiles.push(profile);
            ctx.persist();
          }
          return { ok: true, valid: true, username: parsed.clean, profile };
        }
        return { ok: true, valid: true, username: parsed.clean };
        } catch (err) {
          const formatted = formatLookupError({
            message: err instanceof Error ? err.message : String(err),
          });
          return {
            ok: false,
            valid: true,
            username: parsed.clean,
            error: formatted.human,
            detail: formatted.detail,
          };
        }
      }

      const found = db.profiles.find(
        (p) => p.id !== db.me.id && p.username.toLowerCase() === parsed.clean
      );
      return { ok: true, valid: true, username: parsed.clean, profile: found };
    },

    resolveVisibleAvatarUrl(profile?: Profile): string | undefined {
      const db = ctx.getDb();
      if (!profile?.avatarUrl) return undefined;
      if (profile.id === db.me.id) return profile.avatarUrl;
      if (db.blockedUserIds.includes(profile.id)) return undefined;
      const rule = db.privacy.photo;
      if (rule === 'nobody') return undefined;
      if (rule === 'everyone') return profile.avatarUrl;
      const isContact =
        db.contactSync.matchedUserIds.includes(profile.id) ||
        db.conversations.some((c) => c.members.some((m) => m.userId === profile.id));
      return isContact ? profile.avatarUrl : undefined;
    },

    blockUser(userId: string): void {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      if (!db.blockedUserIds.includes(userId)) {
        db.blockedUserIds.push(userId);
        ctx.persist();
        if (configured && client) {
          void client.from('blocks').upsert({
            blocker_id: db.me.id,
            blocked_id: userId,
          });
        }
      }
    },

    unblockUser(userId: string): void {
      const db = ctx.getDb();
      const { configured, client } = ctx.getSupabaseClient();
      db.blockedUserIds = db.blockedUserIds.filter((id) => id !== userId);
      ctx.persist();
      if (configured && client) {
        void client
          .from('blocks')
          .delete()
          .eq('blocker_id', db.me.id)
          .eq('blocked_id', userId);
      }
    },
  };
}
