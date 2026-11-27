-- NOVA Chat — Supabase / PostgreSQL Schema & Row-Level Security (RLS)
-- Security rules:
-- 1. RLS enabled on every table, deny by default.
-- 2. service_role key only in Edge Functions / Workers, never in frontend.
-- 3. Messages store ciphertext only; never store private keys or plaintext message content.

create extension if not exists pgcrypto;

-- ===== Identity =====
create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name text not null,
  avatar_path text,
  about text default 'Hey there! I am using NOVA.',
  phone_hash text unique,
  phone_verified boolean default false,
  email_verified boolean default false,
  language text default 'en' check (language in ('en','ur')),
  theme text default 'system' check (theme in ('light','dark','system')),
  status text default 'active' check (status in ('active','suspended','banned','deleted')),
  last_seen timestamptz,
  created_at timestamptz default now()
);

create table if not exists privacy_settings (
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

create table if not exists blocks (
  blocker_id uuid references profiles on delete cascade,
  blocked_id uuid references profiles on delete cascade,
  created_at timestamptz default now(),
  primary key (blocker_id, blocked_id)
);

create table if not exists contact_sync_consent (
  user_id uuid primary key references profiles on delete cascade,
  enabled boolean default false,
  consented_at timestamptz,
  revoked_at timestamptz
);

create table if not exists synced_contact_hashes (
  user_id uuid references profiles on delete cascade,
  contact_hash text not null,
  uploaded_at timestamptz default now(),
  primary key (user_id, contact_hash)
);

-- ===== E2EE key directory (public material only) =====
create table if not exists devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles on delete cascade,
  name text,
  platform text,
  identity_key text not null,
  signed_prekey jsonb not null,
  registration_id int not null,
  created_at timestamptz default now(),
  last_active timestamptz,
  revoked_at timestamptz
);

create table if not exists one_time_prekeys (
  id bigserial primary key,
  device_id uuid references devices on delete cascade,
  key_id int not null,
  public_key text not null,
  claimed boolean default false
);

-- ===== Conversations =====
create table if not exists conversations (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('direct','group')),
  title text,
  avatar_path text,
  invite_code text unique,
  created_by uuid references profiles,
  created_at timestamptz default now()
);

create table if not exists conversation_members (
  conversation_id uuid references conversations on delete cascade,
  user_id uuid references profiles on delete cascade,
  role text default 'member' check (role in ('owner','admin','member')),
  pinned boolean default false,
  archived boolean default false,
  muted_until timestamptz,
  last_read_message_id uuid,
  joined_at timestamptz default now(),
  primary key (conversation_id, user_id)
);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations on delete cascade,
  sender_id uuid not null references profiles,
  sender_device_id uuid references devices,
  kind text not null check (kind in ('text','image','video','document','voice','system')),
  ciphertext bytea not null,
  reply_to uuid references messages,
  forwarded boolean default false,
  edited_at timestamptz,
  deleted_for_all_at timestamptz,
  created_at timestamptz default now()
);
create index if not exists messages_conv_created_idx on messages (conversation_id, created_at desc);

create table if not exists message_envelopes (
  message_id uuid references messages on delete cascade,
  recipient_device_id uuid references devices on delete cascade,
  envelope bytea not null,
  primary key (message_id, recipient_device_id)
);

create table if not exists message_receipts (
  message_id uuid references messages on delete cascade,
  user_id uuid references profiles on delete cascade,
  delivered_at timestamptz,
  read_at timestamptz,
  primary key (message_id, user_id)
);

create table if not exists message_reactions (
  message_id uuid references messages on delete cascade,
  user_id uuid references profiles on delete cascade,
  reaction text not null,
  primary key (message_id, user_id)
);

create table if not exists attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid references messages on delete cascade,
  storage_path text not null,
  size_bytes bigint,
  mime_hint text
);

-- ===== Status (24h) =====
create table if not exists statuses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles on delete cascade,
  kind text check (kind in ('text','photo','video')),
  content_path text,
  caption text,
  bg_color text,
  audience text default 'contacts',
  created_at timestamptz default now(),
  expires_at timestamptz generated always as (created_at + interval '24 hours') stored
);

create table if not exists status_audience_members (
  status_id uuid references statuses on delete cascade,
  user_id uuid references profiles on delete cascade,
  mode text check (mode in ('include','exclude')),
  primary key (status_id, user_id)
);

create table if not exists status_views (
  status_id uuid references statuses on delete cascade,
  viewer_id uuid references profiles on delete cascade,
  viewed_at timestamptz default now(),
  primary key (status_id, viewer_id)
);

create table if not exists status_mutes (
  user_id uuid references profiles on delete cascade,
  muted_user_id uuid references profiles on delete cascade,
  primary key (user_id, muted_user_id)
);

-- ===== Calls =====
create table if not exists calls (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references conversations,
  initiator_id uuid references profiles,
  kind text check (kind in ('voice','video')),
  is_group boolean default false,
  state text check (state in ('ringing','active','ended','missed','declined','failed')),
  started_at timestamptz default now(),
  answered_at timestamptz,
  ended_at timestamptz
);

create table if not exists call_participants (
  call_id uuid references calls on delete cascade,
  user_id uuid references profiles on delete cascade,
  joined_at timestamptz,
  left_at timestamptz,
  primary key (call_id, user_id)
);

-- ===== Reports & Moderation =====
create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references profiles,
  target_user_id uuid references profiles,
  target_conversation_id uuid references conversations,
  reason text not null,
  user_submitted_evidence jsonb,
  consent_recorded_at timestamptz not null,
  status text default 'open' check (status in ('open','in_review','resolved','dismissed','escalated')),
  assigned_to uuid,
  created_at timestamptz default now(),
  resolved_at timestamptz
);

create table if not exists moderation_actions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references reports,
  target_user_id uuid references profiles,
  action text check (action in ('warn','suspend','ban','dismiss','escalate','restore')),
  reason text not null,
  admin_id uuid not null,
  created_at timestamptz default now()
);

create table if not exists risk_signals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles on delete cascade,
  signal text,
  score int,
  created_at timestamptz default now(),
  reviewed boolean default false
);

-- ===== Admin =====
create table if not exists admin_users (
  user_id uuid primary key references auth.users,
  role text not null check (role in ('super_admin','moderator','support','analyst')),
  mfa_enrolled boolean default false,
  active boolean default true,
  created_at timestamptz default now()
);

create table if not exists admin_permissions (
  role text,
  permission text,
  primary key (role, permission)
);

create table if not exists audit_log (
  id bigserial primary key,
  admin_id uuid not null,
  action text not null,
  target_type text,
  target_id text,
  result text,
  ip inet,
  details jsonb,
  created_at timestamptz default now()
);

create table if not exists system_settings (
  key text primary key,
  value jsonb,
  updated_by uuid,
  updated_at timestamptz default now()
);

-- ===== AI =====
create table if not exists ai_settings (
  user_id uuid primary key references profiles on delete cascade,
  assistant_enabled boolean default true,
  smart_replies_enabled boolean default false,
  translation_enabled boolean default true,
  save_ai_history boolean default false
);

create table if not exists ai_usage (
  id bigserial primary key,
  user_id uuid,
  feature text,
  tokens_in int,
  tokens_out int,
  latency_ms int,
  error boolean default false,
  created_at timestamptz default now()
);

create table if not exists ai_action_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles,
  action_type text,
  summary text,
  status text default 'pending' check (status in ('pending','confirmed','cancelled','expired')),
  created_at timestamptz default now()
);

-- Enable RLS across all tables
alter table profiles enable row level security;
alter table privacy_settings enable row level security;
alter table blocks enable row level security;
alter table contact_sync_consent enable row level security;
alter table synced_contact_hashes enable row level security;
alter table devices enable row level security;
alter table one_time_prekeys enable row level security;
alter table conversations enable row level security;
alter table conversation_members enable row level security;
alter table messages enable row level security;
alter table message_envelopes enable row level security;
alter table message_receipts enable row level security;
alter table message_reactions enable row level security;
alter table attachments enable row level security;
alter table statuses enable row level security;
alter table status_audience_members enable row level security;
alter table status_views enable row level security;
alter table status_mutes enable row level security;
alter table calls enable row level security;
alter table call_participants enable row level security;
alter table reports enable row level security;
alter table moderation_actions enable row level security;
alter table risk_signals enable row level security;
alter table admin_users enable row level security;
alter table admin_permissions enable row level security;
alter table audit_log enable row level security;
alter table system_settings enable row level security;
alter table ai_settings enable row level security;
alter table ai_usage enable row level security;
alter table ai_action_proposals enable row level security;

-- Core RLS examples (extend with Edge Function service_role handlers for admin routes)
create policy "Users can view own privacy settings" on privacy_settings
  for all using (auth.uid() = user_id);
create policy "Users can update own profile" on profiles
  for update using (auth.uid() = id);
create policy "Conversation members read messages" on messages
  for select using (
    exists (
      select 1 from conversation_members cm
      where cm.conversation_id = messages.conversation_id and cm.user_id = auth.uid()
    )
  );
create policy "Reporters insert own reports" on reports
  for insert with check (auth.uid() = reporter_id);
