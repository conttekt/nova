# NOVA Chat — 05 Backend Schema (Supabase / PostgreSQL)

**Security rules:** RLS enabled on every table, deny by default. `service_role` key only in Edge Functions/Workers, never in the frontend. Messages store **ciphertext only**. Do not store private keys or plaintext message content.

```sql
create extension if not exists pgcrypto;

-- ===== Identity =====
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name text not null,
  avatar_path text,
  about text default 'Hey there! I am using NOVA.',
  phone_hash text unique,          -- hash for discovery; raw phone stays in auth.users
  phone_verified boolean default false,
  email_verified boolean default false,
  language text default 'en' check (language in ('en','ur')),
  theme text default 'system' check (theme in ('light','dark','system')),
  status text default 'active' check (status in ('active','suspended','banned','deleted')),
  last_seen timestamptz,
  created_at timestamptz default now()
);

create table privacy_settings (
  user_id uuid primary key references profiles on delete cascade,
  last_seen text default 'contacts' check (last_seen in ('everyone','contacts','nobody')),
  online text default 'everyone',
  photo text default 'contacts',
  about text default 'contacts',
  status_audience text default 'contacts' check (status_audience in ('contacts','selected','hidden_from')),
  read_receipts boolean default true,
  discoverable_by_phone boolean default true,
  discoverable_by_username boolean default true,
  lock_screen_preview boolean default false
);

create table blocks (
  blocker_id uuid references profiles on delete cascade,
  blocked_id uuid references profiles on delete cascade,
  created_at timestamptz default now(),
  primary key (blocker_id, blocked_id)
);

create table contact_sync_consent (
  user_id uuid primary key references profiles on delete cascade,
  enabled boolean default false,
  consented_at timestamptz,
  revoked_at timestamptz
);
create table synced_contact_hashes (   -- hashed only, deletable
  user_id uuid references profiles on delete cascade,
  contact_hash text not null,
  uploaded_at timestamptz default now(),
  primary key (user_id, contact_hash)
);

-- ===== E2EE key directory (public material only) =====
create table devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles on delete cascade,
  name text, platform text,
  identity_key text not null,         -- public
  signed_prekey jsonb not null,       -- public + signature
  registration_id int not null,
  created_at timestamptz default now(),
  last_active timestamptz,
  revoked_at timestamptz
);
create table one_time_prekeys (
  id bigserial primary key,
  device_id uuid references devices on delete cascade,
  key_id int not null, public_key text not null,
  claimed boolean default false
);

-- ===== Conversations =====
create table conversations (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('direct','group')),
  title text, avatar_path text,
  invite_code text unique,
  created_by uuid references profiles,
  created_at timestamptz default now()
);
create table conversation_members (
  conversation_id uuid references conversations on delete cascade,
  user_id uuid references profiles on delete cascade,
  role text default 'member' check (role in ('owner','admin','member')),
  pinned boolean default false, archived boolean default false,
  muted_until timestamptz,
  last_read_message_id uuid,
  joined_at timestamptz default now(),
  primary key (conversation_id, user_id)
);

create table messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations on delete cascade,
  sender_id uuid not null references profiles,
  sender_device_id uuid references devices,
  kind text not null check (kind in ('text','image','video','document','voice','system')),
  ciphertext bytea not null,          -- E2EE payload (per-recipient envelopes below)
  reply_to uuid references messages,
  forwarded boolean default false,
  edited_at timestamptz,
  deleted_for_all_at timestamptz,
  created_at timestamptz default now()
);
create index on messages (conversation_id, created_at desc);

create table message_envelopes (       -- one encrypted copy per recipient device
  message_id uuid references messages on delete cascade,
  recipient_device_id uuid references devices on delete cascade,
  envelope bytea not null,
  primary key (message_id, recipient_device_id)
);
create table message_receipts (
  message_id uuid references messages on delete cascade,
  user_id uuid references profiles on delete cascade,
  delivered_at timestamptz, read_at timestamptz,
  primary key (message_id, user_id)
);
create table message_reactions (
  message_id uuid references messages on delete cascade,
  user_id uuid references profiles on delete cascade,
  reaction text not null,              -- emoji is not secret metadata in v1; may be moved inside E2EE
  primary key (message_id, user_id)
);
create table attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid references messages on delete cascade,
  storage_path text not null,          -- ciphertext blob in private bucket
  size_bytes bigint, mime_hint text
);

-- ===== Status (24h) =====
create table statuses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles on delete cascade,
  kind text check (kind in ('text','photo','video')),
  content_path text, caption text, bg_color text,
  audience text default 'contacts',
  created_at timestamptz default now(),
  expires_at timestamptz generated always as (created_at + interval '24 hours') stored
);
create table status_audience_members (
  status_id uuid references statuses on delete cascade,
  user_id uuid references profiles on delete cascade,
  mode text check (mode in ('include','exclude')),
  primary key (status_id, user_id)
);
create table status_views (
  status_id uuid references statuses on delete cascade,
  viewer_id uuid references profiles on delete cascade,
  viewed_at timestamptz default now(),
  primary key (status_id, viewer_id)
);
create table status_mutes (
  user_id uuid references profiles on delete cascade,
  muted_user_id uuid references profiles on delete cascade,
  primary key (user_id, muted_user_id)
);

-- ===== Calls =====
create table calls (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references conversations,
  initiator_id uuid references profiles,
  kind text check (kind in ('voice','video')),
  is_group boolean default false,
  state text check (state in ('ringing','active','ended','missed','declined','failed')),
  started_at timestamptz default now(), answered_at timestamptz, ended_at timestamptz
);
create table call_participants (
  call_id uuid references calls on delete cascade,
  user_id uuid references profiles on delete cascade,
  joined_at timestamptz, left_at timestamptz,
  primary key (call_id, user_id)
);

-- ===== Reports, moderation =====
create table reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references profiles,
  target_user_id uuid references profiles,
  target_conversation_id uuid references conversations,
  reason text not null,
  user_submitted_evidence jsonb,       -- only content the reporter explicitly attached (consent recorded)
  consent_recorded_at timestamptz not null,
  status text default 'open' check (status in ('open','in_review','resolved','dismissed','escalated')),
  assigned_to uuid, created_at timestamptz default now(), resolved_at timestamptz
);
create table moderation_actions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references reports,
  target_user_id uuid references profiles,
  action text check (action in ('warn','suspend','ban','dismiss','escalate','restore')),
  reason text not null, admin_id uuid not null, created_at timestamptz default now()
);
create table risk_signals (            -- fake account / spam detection, metadata only
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles on delete cascade,
  signal text, score int, created_at timestamptz default now(), reviewed boolean default false
);

-- ===== Admin =====
create table admin_users (
  user_id uuid primary key references auth.users,
  role text not null check (role in ('super_admin','moderator','support','analyst')),
  mfa_enrolled boolean default false, active boolean default true,
  created_at timestamptz default now()
);
create table admin_permissions (
  role text, permission text, primary key (role, permission)
);
create table audit_log (               -- append-only
  id bigserial primary key,
  admin_id uuid not null, action text not null,
  target_type text, target_id text, result text, ip inet,
  details jsonb, created_at timestamptz default now()
);
create table system_settings (key text primary key, value jsonb, updated_by uuid, updated_at timestamptz default now());

-- ===== AI =====
create table ai_settings (
  user_id uuid primary key references profiles on delete cascade,
  assistant_enabled boolean default true,
  smart_replies_enabled boolean default false,
  translation_enabled boolean default true,
  save_ai_history boolean default false
);
create table ai_usage (                -- no prompt text stored
  id bigserial primary key, user_id uuid, feature text,
  tokens_in int, tokens_out int, latency_ms int, error boolean default false,
  created_at timestamptz default now()
);
create table ai_action_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles, action_type text, summary text,
  status text default 'pending' check (status in ('pending','confirmed','cancelled','expired')),
  created_at timestamptz default now()
);
```

## RLS policy outline
| Table | Policy |
|---|---|
| profiles | read: authenticated, limited columns via view; update: own row |
| privacy_settings, ai_settings, contact_sync_* | own row only |
| messages, envelopes, receipts, attachments | member of conversation (and recipient device for envelopes) |
| conversation_members | members read; owner/admin modify roles |
| statuses | owner, or viewer allowed by audience rules, and `expires_at > now()` |
| reports | reporter inserts/reads own; moderators read via admin function |
| audit_log | insert via function only; select for super_admin; no update/delete |
| admin_* | no direct client access; Edge Functions with service role + role check |

## Storage buckets (all private)
`avatars`, `attachments` (ciphertext), `status-media`, `report-evidence`. Signed URLs with short expiry. Path convention: `{user_id}/{uuid}`.

## Jobs and functions
- `pg_cron`: delete expired statuses + objects every 15 min; purge old `synced_contact_hashes` per retention.
- RPC `lookup_by_username(text)`, `match_contact_hashes(text[])`: rate limited, return minimal fields only.
- Edge Functions: `claim_prekey`, `revoke_device`, `submit_report`, `admin_action`, `delete_account`, `export_data`.
- Realtime: broadcast channels per conversation; presence for typing/online.

## Metadata minimization
Store only what routing needs: sender, conversation, timestamp, size. Document unavoidable metadata (who talks to whom, when) in the privacy policy.
