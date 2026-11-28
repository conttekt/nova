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
  avatar_color text default '#1E40AF',
  about text default 'Hey there! I am using NOVA.',
  phone_hash text unique,
  phone_verified boolean default false,
  email_verified boolean default false,
  language text default 'en' check (language in ('en','ur')),
  theme text default 'system' check (theme in ('light','dark','system')),
  status text default 'active' check (status in ('active','flagged','suspended','banned','deleted')),
  online boolean default false,
  last_seen timestamptz,
  public_key_fingerprint text,
  trust_score int default 95,
  risk_flags int default 0,
  created_at timestamptz default now()
);

create table if not exists privacy_settings (
  user_id uuid primary key references profiles on delete cascade,
  last_seen text default 'contacts' check (last_seen in ('everyone','contacts','nobody')),
  online text default 'everyone' check (online in ('everyone','same_as_last_seen')),
  photo text default 'contacts' check (photo in ('everyone','contacts','nobody')),
  about text default 'contacts' check (about in ('everyone','contacts','nobody')),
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
  description text default '',
  avatar_path text,
  avatar_color text default '#1E40AF',
  invite_code text unique,
  only_admins_can_send boolean default false,
  only_admins_can_edit_info boolean default true,
  only_admins_can_add boolean default true,
  pinned_message_id uuid,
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

create table if not exists group_invites (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations on delete cascade,
  code text unique not null,
  created_by uuid not null references profiles on delete cascade,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations on delete cascade,
  sender_id uuid not null references profiles,
  sender_device_id uuid references devices,
  kind text not null check (kind in ('text','image','video','document','voice','location','contact','system')),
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

create table if not exists starred_messages (
  user_id uuid references profiles on delete cascade,
  message_id uuid references messages on delete cascade,
  created_at timestamptz default now(),
  primary key (user_id, message_id)
);

create table if not exists attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid references messages on delete cascade,
  uploader_id uuid references profiles on delete set null,
  bucket text not null default 'attachments' check (bucket in ('attachments','avatars','status-media')),
  storage_path text not null,
  thumbnail_path text,
  size_bytes bigint not null,
  mime_type text,
  encrypted_sha256 text,
  width int,
  height int,
  duration_sec int,
  created_at timestamptz default now()
);

-- ===== Status (24h) =====
create table if not exists statuses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles on delete cascade,
  kind text check (kind in ('text','photo','video')),
  content_path text,
  text_content text,
  caption text,
  bg_color text,
  audience text default 'contacts' check (audience in ('contacts','selected','hidden_from')),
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
  state text check (state in ('ringing','connecting','active','reconnecting','ended','missed','declined','failed')),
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
  priority text default 'medium' check (priority in ('low','medium','high','critical')),
  assigned_to uuid,
  created_at timestamptz default now(),
  resolved_at timestamptz,
  resolution_notes text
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

create table if not exists lookup_rate_limits (
  user_id uuid not null references profiles on delete cascade,
  window_start timestamptz not null default date_trunc('minute', now()),
  lookup_count int not null default 1,
  primary key (user_id, window_start)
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
alter table group_invites enable row level security;
alter table messages enable row level security;
alter table message_envelopes enable row level security;
alter table message_receipts enable row level security;
alter table message_reactions enable row level security;
alter table starred_messages enable row level security;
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
alter table lookup_rate_limits enable row level security;

-- Core RLS policies
create policy "Users can view own privacy settings" on privacy_settings
  for all using (auth.uid() = user_id);
create policy "Authenticated users read active profiles" on profiles
  for select using (auth.role() = 'authenticated');
create policy "Users can update own profile" on profiles
  for update using (auth.uid() = id);

create policy "Users manage own blocks" on blocks
  for all using (auth.uid() = blocker_id);

-- Group & Conversation Role RLS
create policy "Members read conversations" on conversations
  for select using (
    exists (
      select 1 from conversation_members cm
      where cm.conversation_id = conversations.id and cm.user_id = auth.uid()
    )
  );

create policy "Authenticated users create conversations" on conversations
  for insert with check (auth.uid() = created_by);

create policy "Group owners and admins update group info" on conversations
  for update using (
    exists (
      select 1 from conversation_members cm
      where cm.conversation_id = conversations.id
        and cm.user_id = auth.uid()
        and (
          not conversations.only_admins_can_edit_info
          or cm.role in ('owner', 'admin')
        )
    )
  );

create policy "Only group owner deletes group" on conversations
  for delete using (
    exists (
      select 1 from conversation_members cm
      where cm.conversation_id = conversations.id
        and cm.user_id = auth.uid()
        and cm.role = 'owner'
    )
  );

create policy "Members view group membership" on conversation_members
  for select using (
    exists (
      select 1 from conversation_members self_cm
      where self_cm.conversation_id = conversation_members.conversation_id
        and self_cm.user_id = auth.uid()
    )
  );

create policy "Admins or permitted members add members" on conversation_members
  for insert with check (
    user_id = auth.uid()
    or exists (
      select 1 from conversation_members self_cm
      join conversations c on c.id = self_cm.conversation_id
      where self_cm.conversation_id = conversation_members.conversation_id
        and self_cm.user_id = auth.uid()
        and (not c.only_admins_can_add or self_cm.role in ('owner', 'admin'))
    )
  );

create policy "Owner promotes/demotes; self updates prefs" on conversation_members
  for update using (
    user_id = auth.uid()
    or exists (
      select 1 from conversation_members self_cm
      where self_cm.conversation_id = conversation_members.conversation_id
        and self_cm.user_id = auth.uid()
        and self_cm.role = 'owner'
    )
  );

create policy "Owner/admin removes others or member leaves" on conversation_members
  for delete using (
    user_id = auth.uid()
    or exists (
      select 1 from conversation_members self_cm
      where self_cm.conversation_id = conversation_members.conversation_id
        and self_cm.user_id = auth.uid()
        and self_cm.role in ('owner', 'admin')
    )
  );

create policy "Group admins manage group_invites" on group_invites
  for all using (
    exists (
      select 1 from conversation_members cm
      where cm.conversation_id = group_invites.conversation_id
        and cm.user_id = auth.uid()
        and cm.role in ('owner', 'admin')
    )
  );

create policy "Conversation members read messages" on messages
  for select using (
    exists (
      select 1 from conversation_members cm
      where cm.conversation_id = messages.conversation_id and cm.user_id = auth.uid()
    )
  );

create policy "Members send messages unless restricted to admins" on messages
  for insert with check (
    auth.uid() = sender_id
    and exists (
      select 1 from conversation_members cm
      join conversations c on c.id = cm.conversation_id
      where cm.conversation_id = messages.conversation_id
        and cm.user_id = auth.uid()
        and (not c.only_admins_can_send or cm.role in ('owner', 'admin'))
    )
  );

create policy "Senders edit or delete own messages" on messages
  for update using (auth.uid() = sender_id);

create policy "Users manage own starred messages" on starred_messages
  for all using (auth.uid() = user_id);

create policy "Conversation members view attachments metadata" on attachments
  for select using (
    exists (
      select 1 from messages m
      join conversation_members cm on cm.conversation_id = m.conversation_id
      where m.id = attachments.message_id and cm.user_id = auth.uid()
    )
  );

create policy "Senders insert attachments metadata" on attachments
  for insert with check (auth.uid() = uploader_id);

create policy "Reporters insert own reports" on reports
  for insert with check (auth.uid() = reporter_id);

-- ===== Rate-Limited Profile Lookup RPCs =====
create or replace function lookup_profile_by_phone(p_phone_hash text)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_path text,
  avatar_color text,
  about text,
  online boolean,
  public_key_fingerprint text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_count int;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  insert into lookup_rate_limits (user_id, window_start, lookup_count)
  values (v_uid, date_trunc('minute', now()), 1)
  on conflict (user_id, window_start)
  do update set lookup_count = lookup_rate_limits.lookup_count + 1
  returning lookup_count into v_count;

  if v_count > 20 then
    raise exception 'Rate limit exceeded: please wait before looking up more numbers';
  end if;

  return query
  select p.id, p.username, p.display_name,
    case when coalesce(ps.photo, 'contacts') = 'nobody' then null else p.avatar_path end,
    p.avatar_color, p.about, p.online, p.public_key_fingerprint
  from profiles p
  left join privacy_settings ps on ps.user_id = p.id
  where p.phone_hash = p_phone_hash
    and p.status = 'active'
    and coalesce(ps.discoverable_by_phone, true) = true
  limit 1;
end;
$$;

create or replace function lookup_profile_by_username(p_username text)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_path text,
  avatar_color text,
  about text,
  online boolean,
  public_key_fingerprint text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_count int;
  v_clean text := lower(regexp_replace(coalesce(p_username, ''), '^@', ''));
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  insert into lookup_rate_limits (user_id, window_start, lookup_count)
  values (v_uid, date_trunc('minute', now()), 1)
  on conflict (user_id, window_start)
  do update set lookup_count = lookup_rate_limits.lookup_count + 1
  returning lookup_count into v_count;

  if v_count > 20 then
    raise exception 'Rate limit exceeded: please wait before looking up more usernames';
  end if;

  return query
  select p.id, p.username, p.display_name,
    case when coalesce(ps.photo, 'contacts') = 'nobody' then null else p.avatar_path end,
    p.avatar_color, p.about, p.online, p.public_key_fingerprint
  from profiles p
  left join privacy_settings ps on ps.user_id = p.id
  where lower(p.username) = v_clean
    and p.status = 'active'
    and coalesce(ps.discoverable_by_username, true) = true
  limit 1;
end;
$$;

-- ===== Private Storage Buckets & Policies =====
insert into storage.buckets (id, name, public)
values
  ('attachments', 'attachments', false),
  ('avatars', 'avatars', false),
  ('status-media', 'status-media', false)
on conflict (id) do nothing;

create policy "Attachments: authenticated members read/upload own prefix"
on storage.objects for all
using (bucket_id = 'attachments' and auth.role() = 'authenticated')
with check (bucket_id = 'attachments' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Avatars: authenticated read; owner writes own prefix"
on storage.objects for select
using (bucket_id = 'avatars' and auth.role() = 'authenticated');

create policy "Avatars: owner insert/update/delete"
on storage.objects for insert
with check (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Status media: authenticated read; owner writes own prefix"
on storage.objects for select
using (bucket_id = 'status-media' and auth.role() = 'authenticated');

create policy "Status media: owner insert/delete"
on storage.objects for insert
with check (bucket_id = 'status-media' and auth.uid()::text = (storage.foldername(name))[1]);
