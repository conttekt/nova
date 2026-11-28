import type { SupabaseClient } from '@supabase/supabase-js';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import { hashPhoneE164 } from '@/src/lib/media/mediaUtils';

export type SystemCheckState = 'pass' | 'fail' | 'warn';

export interface SystemCheckItem {
  id: string;
  label: string;
  status: SystemCheckState;
  summary: string;
  detail?: string;
  fixHint?: string;
}

export interface SystemStatusReport {
  checkedAt: string;
  supabaseConfigured: boolean;
  backendReady: boolean;
  aiBackendConfigured: boolean;
  aiBackendHealthy: boolean;
  checks: SystemCheckItem[];
}

const REQUIRED_TABLES = [
  'profiles',
  'privacy_settings',
  'conversations',
  'conversation_members',
  'messages',
  'attachments',
  'statuses',
  'reports',
  'admin_users',
] as const;

const REQUIRED_BUCKETS = [
  'attachments',
  'avatars',
  'status-media',
  'report-evidence',
] as const;

function isSchemaMissingError(msg?: string, code?: string): boolean {
  const text = `${code || ''} ${msg || ''}`.toLowerCase();
  return (
    text.includes('pgrst202') ||
    text.includes('pgrst205') ||
    text.includes('schema cache') ||
    text.includes('could not find the table') ||
    text.includes('could not find the function') ||
    text.includes('does not exist')
  );
}

/**
 * Lightweight startup readiness check: determines whether configured Supabase backend
 * actually has the schema & RPCs deployed. If missing, the app activates demo fallback
 * and notifies the user with a banner linking to /settings/system-status.
 */
export async function probeBackendReadiness(
  client: SupabaseClient | null,
  configured: boolean
): Promise<{ ready: boolean; reason: string | null }> {
  if (!configured || !client) {
    return { ready: false, reason: null };
  }

  try {
    const profileRes = await client.from('profiles').select('id').limit(1);
    if (profileRes.error && isSchemaMissingError(profileRes.error.message, profileRes.error.code)) {
      return {
        ready: false,
        reason: `Missing table public.profiles (${profileRes.error.code || 'schema_not_applied'}): ${profileRes.error.message}`,
      };
    }

    const fakeHash = await hashPhoneE164('+10000000000');
    const rpcRes = await client.rpc('lookup_profile_by_phone', { p_phone_hash: fakeHash });
    if (rpcRes.error && isSchemaMissingError(rpcRes.error.message, rpcRes.error.code)) {
      return {
        ready: false,
        reason: `Missing RPC lookup_profile_by_phone (${rpcRes.error.code || 'rpc_missing'}): ${rpcRes.error.message}`,
      };
    }

    // Also inspect network / HTTP unreachable failures
    if (profileRes.error && /failed to fetch|networkerror|fetch failed/i.test(profileRes.error.message)) {
      return {
        ready: false,
        reason: `Supabase unreachable: ${profileRes.error.message}`,
      };
    }

    return { ready: true, reason: null };
  } catch (err) {
    return {
      ready: false,
      reason: err instanceof Error ? err.message : 'Unable to reach Supabase backend',
    };
  }
}

/**
 * Full diagnostic suite rendered on /settings/system-status.
 */
export async function checkSystemStatus(
  client: SupabaseClient | null,
  configured: boolean
): Promise<SystemStatusReport> {
  const checks: SystemCheckItem[] = [];
  let backendReady = false;
  let aiBackendHealthy = false;

  if (!configured || !client) {
    checks.push({
      id: 'supabase_configured',
      label: 'Supabase Configuration',
      status: 'warn',
      summary: 'Not configured (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY unset) — running offline in Demo Mode.',
      fixHint: 'Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your build environment when ready to connect live backend.',
    });
  } else {
    // 1. Reachability & Session
    let reachable = false;
    let hasSession = false;
    try {
      const { data: sessionData, error: sessionErr } = await client.auth.getSession();
      reachable = !sessionErr;
      hasSession = Boolean(sessionData?.session);
      checks.push({
        id: 'supabase_reachable',
        label: 'Supabase Reachable',
        status: sessionErr ? 'fail' : 'pass',
        summary: sessionErr
          ? `Auth probe returned error: ${sessionErr.message}`
          : 'Supabase Auth REST endpoint responded normally.',
        detail: sessionErr?.message,
        fixHint: sessionErr
          ? 'Verify VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY and network connectivity.'
          : undefined,
      });
      checks.push({
        id: 'auth_session',
        label: 'Auth Session',
        status: hasSession ? 'pass' : 'warn',
        summary: hasSession
          ? `Authenticated as ${sessionData.session?.user?.email || sessionData.session?.user?.phone || sessionData.session?.user?.id}`
          : 'No active Supabase user session (signed out or browsing in Demo workspace).',
        fixHint: hasSession ? undefined : 'Sign in with phone OTP or email magic link to test authenticated RLS and RPCs.',
      });
    } catch (err) {
      checks.push({
        id: 'supabase_reachable',
        label: 'Supabase Reachable',
        status: 'fail',
        summary: 'Failed to contact Supabase endpoint.',
        detail: err instanceof Error ? err.message : String(err),
        fixHint: 'Check VITE_SUPABASE_URL, CORS settings, and internet connection.',
      });
    }

    // 2. Required Tables
    const missingTables: string[] = [];
    const rlsBlockedTables: string[] = [];
    for (const table of REQUIRED_TABLES) {
      try {
        const res = await client.from(table).select('*').limit(0);
        if (res.error || res.status === 404) {
          const code = res.error?.code || (res.status === 404 ? '404' : '');
          const msg = res.error?.message || `HTTP ${res.status} Not Found`;
          if (res.status === 404 || isSchemaMissingError(msg, code)) {
            missingTables.push(`${table} (${code || msg})`);
          } else {
            // Note: permission denied for anon on admin_users / reports is expected when signed out
            rlsBlockedTables.push(`${table}: ${code} ${msg}`.trim());
          }
        }
      } catch (err) {
        missingTables.push(`${table} (${err instanceof Error ? err.message : 'network error'})`);
      }
    }
    checks.push({
      id: 'required_tables',
      label: `Required Tables (${REQUIRED_TABLES.length})`,
      status: missingTables.length === 0 ? 'pass' : 'fail',
      summary:
        missingTables.length === 0
          ? 'All 9 core NOVA tables exist in schema cache.'
          : `Missing ${missingTables.length} table(s) in public schema.`,
      detail:
        missingTables.length > 0
          ? `Missing: ${missingTables.join(', ')}${rlsBlockedTables.length ? ` | RLS-protected: ${rlsBlockedTables.join('; ')}` : ''}`
          : rlsBlockedTables.length > 0
          ? `Tables exist; RLS restricts anon read on: ${rlsBlockedTables.map((s) => s.split(':')[0]).join(', ')}`
          : undefined,
      fixHint:
        missingTables.length > 0
          ? 'Open Supabase Dashboard -> SQL Editor -> paste and Run the entire supabase_schema.sql file.'
          : undefined,
    });

    // 3. Phone Lookup RPC
    const dummyHash = await hashPhoneE164('+10000000000');
    try {
      const res = await client.rpc('lookup_profile_by_phone', { p_phone_hash: dummyHash });
      const missing = Boolean(res.error && isSchemaMissingError(res.error.message, res.error.code));
      const authReq = Boolean(res.error && /authentication required/i.test(res.error.message));
      checks.push({
        id: 'rpc_phone',
        label: 'RPC: lookup_profile_by_phone',
        status: missing ? 'fail' : authReq ? 'warn' : res.error ? 'fail' : 'pass',
        summary: missing
          ? 'Function missing from PostgREST schema cache.'
          : authReq
          ? 'Function exists and enforces authenticated user check (sign in to run full query).'
          : res.error
          ? `RPC error: ${res.error.message}`
          : 'Function responded cleanly.',
        detail: res.error ? `${res.error.code || ''} ${res.error.message}`.trim() : undefined,
        fixHint: missing
          ? 'Run supabase_schema.sql in Supabase SQL Editor, including `grant execute on function public.lookup_profile_by_phone(text) to authenticated;` and `notify pgrst, \'reload schema\';`.'
          : undefined,
      });
    } catch (err) {
      checks.push({
        id: 'rpc_phone',
        label: 'RPC: lookup_profile_by_phone',
        status: 'fail',
        summary: 'Failed to call lookup_profile_by_phone RPC.',
        detail: err instanceof Error ? err.message : String(err),
      });
    }

    // 4. Username Lookup RPC
    try {
      const res = await client.rpc('lookup_profile_by_username', { p_username: 'nova_health_probe' });
      const missing = Boolean(res.error && isSchemaMissingError(res.error.message, res.error.code));
      const authReq = Boolean(res.error && /authentication required/i.test(res.error.message));
      checks.push({
        id: 'rpc_username',
        label: 'RPC: lookup_profile_by_username',
        status: missing ? 'fail' : authReq ? 'warn' : res.error ? 'fail' : 'pass',
        summary: missing
          ? 'Function missing from PostgREST schema cache.'
          : authReq
          ? 'Function exists and enforces authenticated user check (sign in to run full query).'
          : res.error
          ? `RPC error: ${res.error.message}`
          : 'Function responded cleanly.',
        detail: res.error ? `${res.error.code || ''} ${res.error.message}`.trim() : undefined,
        fixHint: missing
          ? 'Run supabase_schema.sql in Supabase SQL Editor, including `grant execute on function public.lookup_profile_by_username(text) to authenticated;` and `notify pgrst, \'reload schema\';`.'
          : undefined,
      });
    } catch (err) {
      checks.push({
        id: 'rpc_username',
        label: 'RPC: lookup_profile_by_username',
        status: 'fail',
        summary: 'Failed to call lookup_profile_by_username RPC.',
        detail: err instanceof Error ? err.message : String(err),
      });
    }

    // 5. Storage Buckets
    try {
      const { data: buckets, error: bucketErr } = await client.storage.listBuckets();
      if (bucketErr) {
        // Anon role cannot list all buckets directly; probe each bucket with a minimal list call
        const missingBuckets: string[] = [];
        for (const bucket of REQUIRED_BUCKETS) {
          const { error: probeErr } = await client.storage.from(bucket).list('', { limit: 1 });
          if (probeErr && /not found|does not exist/i.test(probeErr.message)) {
            missingBuckets.push(bucket);
          }
        }
        checks.push({
          id: 'storage_buckets',
          label: `Storage Buckets (${REQUIRED_BUCKETS.length})`,
          status: missingBuckets.length === 0 ? 'warn' : 'fail',
          summary:
            missingBuckets.length === 0
              ? 'Bucket listing requires service/admin role; bucket probes did not report missing buckets.'
              : `Missing storage buckets: ${missingBuckets.join(', ')}`,
          detail: bucketErr.message,
          fixHint:
            missingBuckets.length > 0
              ? 'Run the storage.buckets insert & storage.objects policies section of supabase_schema.sql.'
              : 'Sign in or verify buckets in Supabase Dashboard -> Storage.',
        });
      } else {
        const names = new Set((buckets ?? []).map((b) => b.id || b.name));
        const missing = REQUIRED_BUCKETS.filter((b) => !names.has(b));
        checks.push({
          id: 'storage_buckets',
          label: `Storage Buckets (${REQUIRED_BUCKETS.length})`,
          status: missing.length === 0 ? 'pass' : 'fail',
          summary:
            missing.length === 0
              ? 'All 4 private encrypted buckets exist (attachments, avatars, status-media, report-evidence).'
              : `Missing ${missing.length} bucket(s): ${missing.join(', ')}`,
          detail: buckets ? `Found buckets: ${Array.from(names).join(', ') || 'none'}` : undefined,
          fixHint:
            missing.length > 0
              ? 'Run the `insert into storage.buckets` block in supabase_schema.sql.'
              : undefined,
        });
      }
    } catch (err) {
      checks.push({
        id: 'storage_buckets',
        label: 'Storage Buckets',
        status: 'fail',
        summary: 'Storage bucket check threw an error.',
        detail: err instanceof Error ? err.message : String(err),
      });
    }

    // 6. Realtime Client Probe
    try {
      const ch = client.channel(`nova-diag-${Date.now()}`);
      const subResult = await new Promise<'SUBSCRIBED' | 'TIMEOUT' | string>((resolve) => {
        const timer = setTimeout(() => resolve('TIMEOUT'), 2500);
        ch.subscribe((status) => {
          if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            clearTimeout(timer);
            resolve(status);
          }
        });
      });
      await client.removeChannel(ch);
      checks.push({
        id: 'realtime',
        label: 'Supabase Realtime',
        status: subResult === 'SUBSCRIBED' ? 'pass' : reachable ? 'warn' : 'fail',
        summary:
          subResult === 'SUBSCRIBED'
            ? 'Realtime WebSocket channel subscribed successfully.'
            : `Realtime probe status: ${subResult}.`,
        fixHint:
          subResult !== 'SUBSCRIBED'
            ? 'Ensure Realtime is enabled in Supabase Project Settings and tables are added to supabase_realtime publication.'
            : undefined,
      });
    } catch (err) {
      checks.push({
        id: 'realtime',
        label: 'Supabase Realtime',
        status: 'warn',
        summary: 'Realtime socket check did not complete.',
        detail: err instanceof Error ? err.message : String(err),
      });
    }

    backendReady =
      missingTables.length === 0 &&
      !checks.some((c) => (c.id === 'rpc_phone' || c.id === 'rpc_username' || c.id === 'storage_buckets') && c.status === 'fail');
  }

  // 7. NOVA AI Worker Health
  const aiBase = FEATURE_FLAGS.AI_API_BASE;
  if (!FEATURE_FLAGS.ENABLE_AI_BACKEND || !aiBase) {
    checks.push({
      id: 'ai_backend',
      label: 'NOVA AI Worker',
      status: 'warn',
      summary: 'AI backend disabled or VITE_AI_API_BASE unset — Demo AI answers locally.',
      detail: `ENABLE_AI_BACKEND=${String(FEATURE_FLAGS.ENABLE_AI_BACKEND)}, AI_API_BASE=${aiBase || '(empty)'}`,
      fixHint: 'Deploy /worker with `wrangler deploy` and set VITE_ENABLE_AI_BACKEND=true and VITE_AI_API_BASE=https://<your-worker>.workers.dev.',
    });
  } else {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(`${aiBase}/api/ai/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const body = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          gatewayConfigured?: boolean;
          geminiConfigured?: boolean;
          model?: string;
        };
        aiBackendHealthy = Boolean(body.ok !== false && body.geminiConfigured !== false);
        checks.push({
          id: 'ai_backend',
          label: 'NOVA AI Worker',
          status: aiBackendHealthy ? 'pass' : 'warn',
          summary: aiBackendHealthy
            ? `Worker reachable at ${aiBase} (model: ${body.model || 'gemini-2.5-flash'}).`
            : `Worker responded at ${aiBase}, but Gemini/Gateway secrets are not configured yet.`,
          detail: JSON.stringify(body),
          fixHint: aiBackendHealthy
            ? undefined
            : 'Run `wrangler secret put GEMINI_API_KEY` and `wrangler secret put CF_AI_GATEWAY_URL` in /worker.',
        });
      } else {
        checks.push({
          id: 'ai_backend',
          label: 'NOVA AI Worker',
          status: 'fail',
          summary: `AI Worker returned HTTP ${res.status} from ${aiBase}/api/ai/health.`,
          detail: await res.text().catch(() => ''),
          fixHint: 'Deploy the Cloudflare Worker in /worker using `npx wrangler deploy` and verify the URL.',
        });
      }
    } catch (err) {
      checks.push({
        id: 'ai_backend',
        label: 'NOVA AI Worker',
        status: 'fail',
        summary: `AI Worker unreachable at ${aiBase}/api/ai/health — Demo AI fallback is active.`,
        detail: err instanceof Error ? err.message : String(err),
        fixHint: 'Deploy /worker (`cd worker && npx wrangler deploy`) and verify CORS `ALLOWED_ORIGIN` includes this app origin.',
      });
    }
  }

  return {
    checkedAt: new Date().toISOString(),
    supabaseConfigured: configured,
    backendReady,
    aiBackendConfigured: Boolean(FEATURE_FLAGS.ENABLE_AI_BACKEND && aiBase),
    aiBackendHealthy,
    checks,
  };
}
