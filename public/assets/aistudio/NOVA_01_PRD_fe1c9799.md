# NOVA Chat — 01 Product Requirements Document (PRD)

**Version:** 1.0 | **Design source of truth:** Stitch UI ZIP (Royal Blue #1E40AF + Yellow #FACC15, Light + Dark, English + Urdu RTL)

## 1. Product summary
NOVA Chat is a responsive, WhatsApp-style real-time messaging web app (mobile-first, tablet, desktop) with original NOVA branding. It adds optional AI features and a separate Admin dashboard.

## 2. Users and roles
| Role | Description |
|---|---|
| User | Registers by phone OTP or email, chats, calls, posts status |
| Super Admin | Full admin access, role management, system settings |
| Moderator | Reports queue, user/group actions |
| Support | Read-only user profile (no message content), help cases |
| Analyst | Analytics and statistics only |

Admin routes are separate from user routes; normal users never see admin navigation.

## 3. Functional requirements
### 3.1 Authentication and onboarding
- FR-A1 Sign up/in with **phone number + OTP** (country code selector, resend timer, error states).
- FR-A2 Sign up/in with **email** (magic link/OTP verification).
- FR-A3 Each method verified independently; user can link the second method later.
- FR-A4 Profile setup: display name, unique username, optional photo.
- FR-A5 Privacy/permissions onboarding explains optional contact sync before asking; "Not now" always available.
- FR-A6 New-device confirmation screen.

### 3.2 Discovery and contacts
- FR-D1 Find people by **phone number or username**.
- FR-D2 **Optional** contact sync with explicit permission, matching results, revoke and delete-uploaded-data controls.
- FR-D3 Block and report users.

### 3.3 Messaging
- FR-M1 One-to-one and group chats.
- FR-M2 Text, images, video, documents, voice messages, emoji.
- FR-M3 Reactions, reply, forward, copy, edit (own messages, "Edited" label), delete, message info.
- FR-M4 States: sending, sent, delivered, read, failed + retry (always text label, not color only).
- FR-M5 Typing indicator, online/last-seen (controlled by privacy settings).
- FR-M6 Pinned, archived chats, unread indicators, unread divider, date separators.
- FR-M7 Search messages and users; media/links/docs gallery per chat.
- FR-M8 Groups: avatar/name, members, roles, add/remove, invite link (copy/share/QR/reset), settings, notification controls.

### 3.4 Status (24 hours)
- FR-S1 Text, photo, video status; auto-expire after 24 hours.
- FR-S2 Viewer with progress bars, reply, privacy context.
- FR-S3 Audience: contacts / selected contacts / hide-from list. Mute statuses; viewers list.

### 3.5 Calls
- FR-C1 One-to-one voice and video: outgoing, incoming, active, call details, history (missed/incoming/outgoing).
- FR-C2 **Group voice and video calls** (active group voice and active group video screens exist in UI): participants grid, active speaker, add person, participants list, leave, reconnecting banner.
- FR-C3 Calls must **not** be labelled end-to-end encrypted unless implemented and verified (see TRD).

### 3.6 NOVA AI (all optional, user-invoked)
- FR-AI1 AI assistant chat (dedicated conversation + entry from chats).
- FR-AI2 Smart reply suggestions, editable before sending.
- FR-AI3 Urdu ↔ English translation of selected messages.
- FR-AI4 AI spam detection (metadata, rate limits, reports only).
- FR-AI5 AI content moderation (only on user-reported or user-consented content).
- FR-AI6 Response states: generating, stopped, retry, unavailable, error; every AI message labelled "AI-generated".
- FR-AI7 Action confirmation card before any consequential action. AI never sends, deletes or changes settings silently.
- FR-AI8 AI privacy settings: what is shared, controls, retention disclosure.

### 3.7 Privacy, security, account
- FR-P1 Personal and group **E2EE** with indicators and explanations.
- FR-P2 Safety number / QR verification screen.
- FR-P3 Linked devices / active sessions with revoke.
- FR-P4 Two-step verification and recovery (explain when old encrypted history may be unrecoverable).
- FR-P5 Privacy settings: last seen/online, photo, about, status audience, read receipts, blocked users.
- FR-P6 Notifications (hide content on lock screen option), appearance (Light/Dark), language (English/Urdu), storage.
- FR-P7 Help, support, report a problem, data export, account deletion.

### 3.8 Admin dashboard
Sign-in (email + password + MFA), overview metrics, users and user detail, reports queue and report detail, groups moderation, fake-account detection, AI configuration and usage, analytics, audit log, roles and system settings, confirmation dialogs.
Admins **cannot** read E2EE message content; only user-submitted report content is reviewable.

## 4. Non-functional requirements
- Performance: chat list first paint < 2 s on mid-range Android over 4G; message delivery p95 < 1 s.
- Accessibility: WCAG 2.1 AA contrast, 48 px touch targets, labels on icon buttons, state never by color alone.
- i18n: English LTR + Urdu RTL (Noto Nastaliq Urdu headings, Noto Naskh Arabic body); phone numbers, usernames, times stay LTR.
- Theming: Light and Dark following the Stitch tokens.
- Security: see TRD. Rate limiting on OTP, login, discovery, messaging, calls, AI, reports.
- Availability: graceful offline, reconnect and error states (screens exist).

## 5. Out of scope (v1)
Payments, channels/communities, stickers store, web push marketing, desktop native apps, call recording.

## 6. Success metrics
D1/D7 retention, messages per active user, OTP success rate, call connection rate, report resolution time, AI opt-in rate.

## 7. Open decisions (owner to confirm)
1. **Color theme:** Stitch ZIP is Blue/Yellow; original requirement said WhatsApp Green. This plan follows the ZIP. A re-theme prompt exists in `01_stitch_fix_prompts.md` Section 0 if green is wanted.
2. Group call max participants (suggested 8 for v1).
3. SMS OTP provider (Supabase phone auth needs Twilio/MessageBird/Vonage).
4. Message edit/delete window and "delete for everyone" time limit.
5. Encrypted backup: off by default in v1.
