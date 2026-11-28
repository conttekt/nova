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

create table if not exists lookup_daily_limits (
  user_id uuid not null references profiles on delete cascade,
  day_start date not null default (now() at time zone 'utc')::date,
  lookup_count int not null default 1,
  primary key (user_id, day_start)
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
alter table lookup_daily_limits enable row level security;

-- ===== Security Definer Helpers (never expose to anon) =====
create or replace function public.is_conversation_member(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversation_members cm
    where cm.conversation_id = p_conversation_id
      and cm.user_id = auth.uid()
  );
$$;

create or replace function public.shares_conversation_with(p_other_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversation_members cm1
    join public.conversation_members cm2 on cm1.conversation_id = cm2.conversation_id
    where cm1.user_id = auth.uid()
      and cm2.user_id = p_other_user_id
  );
$$;

create or replace function public.can_view_status_media(p_owner_id uuid, p_object_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.statuses s
    where s.user_id = p_owner_id
      and s.expires_at > now()
      and (
        s.content_path = p_object_name
        or s.id::text = regexp_replace(split_part(p_object_name, '/', 2), '\.[^.]+$', '')
      )
      and (
        auth.uid() = p_owner_id
        or (
          auth.uid() is not null
          and not exists (
            select 1 from public.blocks b
            where b.blocker_id = p_owner_id and b.blocked_id = auth.uid()
          )
          and (
            (s.audience = 'contacts' and public.shares_conversation_with(p_owner_id))
            or (
              s.audience = 'selected'
              and exists (
                select 1 from public.status_audience_members sam
                where sam.status_id = s.id and sam.user_id = auth.uid() and sam.mode = 'include'
              )
            )
            or (
              s.audience = 'hidden_from'
              and public.shares_conversation_with(p_owner_id)
              and not exists (
                select 1 from public.status_audience_members sam
                where sam.status_id = s.id and sam.user_id = auth.uid() and sam.mode = 'exclude'
              )
            )
          )
        )
      )
  );
$$;

-- Core RLS policies
drop policy if exists "Users can view own privacy settings" on privacy_settings;
create policy "Users can view own privacy settings" on privacy_settings
  for all using (auth.uid() = user_id);

-- Profiles restricted strictly to own row or peers in shared conversations
drop policy if exists "Users read own profile or shared conversation peers" on profiles;
create policy "Users read own profile or shared conversation peers" on profiles
  for select using (
    auth.uid() = id
    or public.shares_conversation_with(id)
  );
drop policy if exists "Users can insert own profile" on profiles;
create policy "Users can insert own profile" on profiles
  for insert with check (auth.uid() = id);
drop policy if exists "Users can update own profile" on profiles;
create policy "Users can update own profile" on profiles
  for update using (auth.uid() = id);

-- Auto-create profile + privacy_settings row on auth.users signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_base_username text;
  v_display_name text;
begin
  v_base_username := lower(
    regexp_replace(
      coalesce(
        new.raw_user_meta_data ->> 'username',
        split_part(coalesce(new.email, ''), '@', 1),
        'nova_' || left(replace(new.id::text, '-', ''), 8)
      ),
      '[^a-z0-9_]',
      '_',
      'g'
    )
  );
  if length(v_base_username) < 3 then
    v_base_username := 'nova_' || left(replace(new.id::text, '-', ''), 8);
  end if;
  v_base_username := left(v_base_username, 22) || '_' || left(replace(new.id::text, '-', ''), 6);
  v_display_name := coalesce(
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'NOVA User'
  );

  insert into public.profiles (
    id,
    username,
    display_name,
    phone_verified,
    email_verified
  )
  values (
    new.id,
    v_base_username,
    v_display_name,
    new.phone is not null,
    new.email is not null
  )
  on conflict (id) do nothing;

  insert into public.privacy_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Safe public directory view (no phone_hash, email, or moderation status)
create or replace view public.public_profiles as
select
  p.id,
  p.username,
  p.display_name,
  case
    when auth.uid() = p.id then p.avatar_path
    when coalesce(ps.photo, 'contacts') = 'everyone' then p.avatar_path
    when coalesce(ps.photo, 'contacts') = 'contacts' and public.shares_conversation_with(p.id) then p.avatar_path
    else null
  end as avatar_path
from public.profiles p
left join public.privacy_settings ps on ps.user_id = p.id
where p.status = 'active';

revoke all on public.public_profiles from anon;
grant select on public.public_profiles to authenticated;

drop policy if exists "Users manage own blocks" on blocks;
create policy "Users manage own blocks" on blocks
  for all using (auth.uid() = blocker_id);

-- Group & Conversation Role RLS
drop policy if exists "Members read conversations" on conversations;
create policy "Members read conversations" on conversations
  for select using (
    exists (
      select 1 from conversation_members cm
      where cm.conversation_id = conversations.id and cm.user_id = auth.uid()
    )
  );

drop policy if exists "Authenticated users create conversations" on conversations;
create policy "Authenticated users create conversations" on conversations
  for insert with check (auth.uid() = created_by);

drop policy if exists "Group owners and admins update group info" on conversations;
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

drop policy if exists "Only group owner deletes group" on conversations;
create policy "Only group owner deletes group" on conversations
  for delete using (
    exists (
      select 1 from conversation_members cm
      where cm.conversation_id = conversations.id
        and cm.user_id = auth.uid()
        and cm.role = 'owner'
    )
  );

drop policy if exists "Members view group membership" on conversation_members;
create policy "Members view group membership" on conversation_members
  for select using (
    exists (
      select 1 from conversation_members self_cm
      where self_cm.conversation_id = conversation_members.conversation_id
        and self_cm.user_id = auth.uid()
    )
  );

drop policy if exists "Admins or permitted members add members" on conversation_members;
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

drop policy if exists "Owner promotes/demotes; self updates prefs" on conversation_members;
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

drop policy if exists "Owner/admin removes others or member leaves" on conversation_members;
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

drop policy if exists "Group admins manage group_invites" on group_invites;
create policy "Group admins manage group_invites" on group_invites
  for all using (
    exists (
      select 1 from conversation_members cm
      where cm.conversation_id = group_invites.conversation_id
        and cm.user_id = auth.uid()
        and cm.role in ('owner', 'admin')
    )
  );

drop policy if exists "Conversation members read messages" on messages;
create policy "Conversation members read messages" on messages
  for select using (
    exists (
      select 1 from conversation_members cm
      where cm.conversation_id = messages.conversation_id and cm.user_id = auth.uid()
    )
  );

drop policy if exists "Members send messages unless restricted to admins" on messages;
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

drop policy if exists "Senders edit or delete own messages" on messages;
create policy "Senders edit or delete own messages" on messages
  for update using (auth.uid() = sender_id);

drop policy if exists "Users manage own starred messages" on starred_messages;
create policy "Users manage own starred messages" on starred_messages
  for all using (auth.uid() = user_id);

drop policy if exists "Conversation members view attachments metadata" on attachments;
create policy "Conversation members view attachments metadata" on attachments
  for select using (
    exists (
      select 1 from messages m
      join conversation_members cm on cm.conversation_id = m.conversation_id
      where m.id = attachments.message_id and cm.user_id = auth.uid()
    )
  );

drop policy if exists "Senders insert attachments metadata" on attachments;
create policy "Senders insert attachments metadata" on attachments
  for insert with check (auth.uid() = uploader_id);

drop policy if exists "Reporters insert own reports" on reports;
create policy "Reporters insert own reports" on reports
  for insert with check (auth.uid() = reporter_id);

drop policy if exists "Users view non-expired allowed statuses" on statuses;
create policy "Users view non-expired allowed statuses" on statuses
  for select using (
    expires_at > now()
    and (
      user_id = auth.uid()
      or (
        not exists (
          select 1 from blocks b
          where b.blocker_id = statuses.user_id and b.blocked_id = auth.uid()
        )
        and (
          (audience = 'contacts' and public.shares_conversation_with(statuses.user_id))
          or (
            audience = 'selected'
            and exists (
              select 1 from status_audience_members sam
              where sam.status_id = statuses.id and sam.user_id = auth.uid() and sam.mode = 'include'
            )
          )
          or (
            audience = 'hidden_from'
            and public.shares_conversation_with(statuses.user_id)
            and not exists (
              select 1 from status_audience_members sam
              where sam.status_id = statuses.id and sam.user_id = auth.uid() and sam.mode = 'exclude'
            )
          )
        )
      )
    )
  );

drop policy if exists "Owners insert/delete own statuses" on statuses;
create policy "Owners insert/delete own statuses" on statuses
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ===== Rate-Limited Profile Lookup RPCs (20/min AND 200/day per user) =====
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
  v_min_count int;
  v_day_count int;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  insert into lookup_rate_limits (user_id, window_start, lookup_count)
  values (v_uid, date_trunc('minute', now()), 1)
  on conflict (user_id, window_start)
  do update set lookup_count = lookup_rate_limits.lookup_count + 1
  returning lookup_count into v_min_count;

  if v_min_count > 20 then
    raise exception 'Rate limit exceeded: max 20 lookups per minute';
  end if;

  insert into lookup_daily_limits (user_id, day_start, lookup_count)
  values (v_uid, (now() at time zone 'utc')::date, 1)
  on conflict (user_id, day_start)
  do update set lookup_count = lookup_daily_limits.lookup_count + 1
  returning lookup_count into v_day_count;

  if v_day_count > 200 then
    raise exception 'Daily lookup cap exceeded: max 200 lookups per day';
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
  v_min_count int;
  v_day_count int;
  v_clean text := lower(regexp_replace(coalesce(p_username, ''), '^@', ''));
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  insert into lookup_rate_limits (user_id, window_start, lookup_count)
  values (v_uid, date_trunc('minute', now()), 1)
  on conflict (user_id, window_start)
  do update set lookup_count = lookup_rate_limits.lookup_count + 1
  returning lookup_count into v_min_count;

  if v_min_count > 20 then
    raise exception 'Rate limit exceeded: max 20 lookups per minute';
  end if;

  insert into lookup_daily_limits (user_id, day_start, lookup_count)
  values (v_uid, (now() at time zone 'utc')::date, 1)
  on conflict (user_id, day_start)
  do update set lookup_count = lookup_daily_limits.lookup_count + 1
  returning lookup_count into v_day_count;

  if v_day_count > 200 then
    raise exception 'Daily lookup cap exceeded: max 200 lookups per day';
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

revoke all on function public.lookup_profile_by_phone(text) from public;
grant execute on function public.lookup_profile_by_phone(text) to authenticated;

revoke all on function public.lookup_profile_by_username(text) from public;
grant execute on function public.lookup_profile_by_username(text) to authenticated;

grant execute on function public.is_conversation_member(uuid) to authenticated;
grant execute on function public.shares_conversation_with(uuid) to authenticated;
grant execute on function public.can_view_status_media(uuid, text) to authenticated;

-- ===== Private Storage Buckets & Strict Path Policies =====
insert into storage.buckets (id, name, public)
values
  ('attachments', 'attachments', false),
  ('avatars', 'avatars', false),
  ('status-media', 'status-media', false),
  ('report-evidence', 'report-evidence', false)
on conflict (id) do nothing;

-- Attachments: path {uploader_id}/{conversation_id}/{file}.enc (no UPDATE allowed)
drop policy if exists "Attachments: authenticated members read/upload own prefix" on storage.objects;
drop policy if exists "Attachments: uploader insert for member conversation" on storage.objects;
drop policy if exists "Attachments: conversation members select" on storage.objects;
drop policy if exists "Attachments: uploader delete own object" on storage.objects;

create policy "Attachments: uploader insert for member conversation"
on storage.objects for insert
with check (
  bucket_id = 'attachments'
  and auth.uid()::text = (storage.foldername(name))[1]
  and (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and public.is_conversation_member(((storage.foldername(name))[2])::uuid)
);

create policy "Attachments: conversation members select"
on storage.objects for select
using (
  bucket_id = 'attachments'
  and (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and public.is_conversation_member(((storage.foldername(name))[2])::uuid)
);

create policy "Attachments: uploader delete own object"
on storage.objects for delete
using (
  bucket_id = 'attachments'
  and auth.uid()::text = (storage.foldername(name))[1]
);

-- Avatars: SELECT for authenticated; INSERT/UPDATE/DELETE only for own folder {user_id}/...
drop policy if exists "Avatars: authenticated read; owner writes own prefix" on storage.objects;
drop policy if exists "Avatars: owner insert/update/delete" on storage.objects;
drop policy if exists "Avatars: authenticated select" on storage.objects;
drop policy if exists "Avatars: owner insert" on storage.objects;
drop policy if exists "Avatars: owner update" on storage.objects;
drop policy if exists "Avatars: owner delete" on storage.objects;

create policy "Avatars: authenticated select"
on storage.objects for select
using (bucket_id = 'avatars' and auth.role() = 'authenticated');

create policy "Avatars: owner insert"
on storage.objects for insert
with check (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Avatars: owner update"
on storage.objects for update
using (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1])
with check (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Avatars: owner delete"
on storage.objects for delete
using (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]);

-- Status media: path {owner_id}/{status_id}, SELECT only for owner or audience while unexpired; INSERT/DELETE own folder
drop policy if exists "Status media: authenticated read; owner writes own prefix" on storage.objects;
drop policy if exists "Status media: owner insert/delete" on storage.objects;
drop policy if exists "Status media: audience select non-expired" on storage.objects;
drop policy if exists "Status media: owner insert" on storage.objects;
drop policy if exists "Status media: owner delete" on storage.objects;

create policy "Status media: audience select non-expired"
on storage.objects for select
using (
  bucket_id = 'status-media'
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and public.can_view_status_media(((storage.foldername(name))[1])::uuid, name)
);

create policy "Status media: owner insert"
on storage.objects for insert
with check (bucket_id = 'status-media' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Status media: owner delete"
on storage.objects for delete
using (bucket_id = 'status-media' and auth.uid()::text = (storage.foldername(name))[1]);

-- Report evidence (private): reporter inserts own prefix; select only via active admin or service_role
drop policy if exists "Report evidence: reporter insert" on storage.objects;
drop policy if exists "Report evidence: admin select" on storage.objects;

create policy "Report evidence: reporter insert"
on storage.objects for insert
with check (bucket_id = 'report-evidence' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Report evidence: admin select"
on storage.objects for select
using (
  bucket_id = 'report-evidence'
  and exists (
    select 1 from public.admin_users au
    where au.user_id = auth.uid() and au.active = true
  )
);

-- ===== Security Verification Test Block (run in psql / pgTAP against test DB) =====
/*
begin;
  -- 1. Seed three test users: user_a (sender/member), user_b (member), user_c (non-member)
  insert into auth.users (id, email) values
    ('11111111-1111-1111-1111-111111111111', 'alice@test.local'),
    ('22222222-2222-2222-2222-222222222222', 'bob@test.local'),
    ('33333333-3333-3333-3333-333333333333', 'eve@test.local');

  insert into public.profiles (id, username, display_name) values
    ('11111111-1111-1111-1111-111111111111', 'alice_test', 'Alice'),
    ('22222222-2222-2222-2222-222222222222', 'bob_test', 'Bob'),
    ('33333333-3333-3333-3333-333333333333', 'eve_test', 'Eve');

  insert into public.conversations (id, type, title, created_by) values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'direct', 'Alice & Bob', '11111111-1111-1111-1111-111111111111');

  insert into public.conversation_members (conversation_id, user_id, role) values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'member'),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'member');

  insert into storage.objects (bucket_id, name, owner) values (
    'attachments',
    '11111111-1111-1111-1111-111111111111/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/secret.enc',
    '11111111-1111-1111-1111-111111111111'
  );

  -- 2. Act as Eve (non-member)
  set local role authenticated;
  set local request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';

  do $$
  declare
    v_read_count int;
    v_del_count int;
  begin
    select count(*) into v_read_count
    from storage.objects
    where bucket_id = 'attachments'
      and name = '11111111-1111-1111-1111-111111111111/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/secret.enc';
    if v_read_count <> 0 then
      raise exception 'SECURITY TEST FAILED: non-member could SELECT another conversation attachment';
    end if;

    with deleted as (
      delete from storage.objects
      where bucket_id = 'attachments'
        and name = '11111111-1111-1111-1111-111111111111/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/secret.enc'
      returning id
    )
    select count(*) into v_del_count from deleted;
    if v_del_count <> 0 then
      raise exception 'SECURITY TEST FAILED: non-member could DELETE another conversation attachment';
    end if;
  end $$;
rollback;
*/

-- ===== Optional Sample Directory Seed SQL (Run manually in SQL Editor for QA) =====
/*
-- Creates sample auth.users + profiles with matching SHA-256 E.164 phone hashes.
-- Update emails/UUIDs before running in a non-production project.
insert into auth.users (id, email, encrypted_password, email_confirmed_at, raw_user_meta_data)
values
  ('10000000-0000-4000-8000-000000000001', 'elena.seed@nova.local', crypt('DemoSeedPass123!', gen_salt('bf')), now(), '{"username":"elena_rostova","display_name":"Elena Rostova"}'::jsonb),
  ('10000000-0000-4000-8000-000000000002', 'david.seed@nova.local', crypt('DemoSeedPass123!', gen_salt('bf')), now(), '{"username":"david_kim","display_name":"David Kim"}'::jsonb),
  ('10000000-0000-4000-8000-000000000003', 'zainab.seed@nova.local', crypt('DemoSeedPass123!', gen_salt('bf')), now(), '{"username":"zainab_ali","display_name":"Zainab Ali"}'::jsonb)
on conflict (id) do nothing;

update public.profiles
set phone_hash = encode(digest('+14155550142', 'sha256'), 'hex'), phone_verified = true
where id = '10000000-0000-4000-8000-000000000001';

update public.profiles
set phone_hash = encode(digest('+12065550174', 'sha256'), 'hex'), phone_verified = true
where id = '10000000-0000-4000-8000-000000000002';

update public.profiles
set phone_hash = encode(digest('+923215550118', 'sha256'), 'hex'), phone_verified = true
where id = '10000000-0000-4000-8000-000000000003';
*/

-- Force PostgREST schema cache reload after applying migrations/functions
notify pgrst, 'reload schema';
