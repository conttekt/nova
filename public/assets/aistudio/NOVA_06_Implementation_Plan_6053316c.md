# NOVA Chat — 06 Implementation Plan

Follow this order. Match the Stitch ZIP for every screen. Never put secret keys in frontend code or GitHub.

## Phase 0 — Setup
1. Vite + React 19 + TypeScript + Tailwind + i18next + Zustand + TanStack Query + React Router.
2. Design tokens as CSS variables (light/dark), fonts, `dir` handling, theme store.
3. Folder layout: `components/{common,chat,calls,status,ai,admin}`, `layouts/{MobileShell,DesktopShell,AdminShell}`, `pages`, `hooks`, `lib`, `store`, `i18n/{en,ur}.json`.
4. Env: only `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_AI_API_BASE`. No service keys.

## Phase 1 — Shared UI kit and shells
Build the component inventory from the UI/UX Brief. Mobile bottom nav, desktop rail, admin shell. Skeleton, empty, offline, error, permission-denied states.

## Phase 2 — Auth and onboarding
Welcome, phone, OTP, email, magic link, profile setup (username availability), permissions onboarding, new-device. Route guards. Mock data layer first, then real Supabase Auth.

## Phase 3 — Chats (core)
Inbox (search, pinned, archived, unread), conversation view, composer, attachments, voice notes, message actions, reactions, reply/forward/edit/delete, message info, delivery states, search, media gallery. Realtime via Supabase; optimistic send with retry. Typing + presence.
Desktop two-panel workspace.

## Phase 4 — E2EE
Integrate a reviewed Signal-protocol library. Device key generation, prekey upload, session setup, encrypt/decrypt in a Web Worker, encrypted attachments, safety number + QR, linked devices, group sender-key/MLS with rotation. Add crypto tests. **Schedule an external security review before launch.**
(Build chat with a clear `encrypt()/decrypt()` interface in Phase 3 so Phase 4 slots in without UI rewrites.)

## Phase 5 — Groups and discovery
Group create, info, members/roles, invite link/QR, add/remove, notification settings. New chat: username/phone search; optional contact sync with hashed matching and revoke/delete.

## Phase 6 — Status
Create (text/photo/video), audience settings, viewer with progress, replies, muted, viewers list, 24 h expiry job.

## Phase 7 — Calls
1:1 WebRTC + signalling + STUN/TURN; incoming ring, active controls, call details, history. Group calls via SFU: grid, active speaker, participants, add person, reconnect banner. Do not label calls E2EE.

## Phase 8 — NOVA AI
Cloudflare Worker + AI Gateway + Gemini (secrets in Cloudflare). Assistant chat with streaming, stop, retry, unavailable, error. Smart replies and summaries from user-selected messages only; translation ur<->en; confirmation card for actions; AI settings screen. Spam scoring from metadata; moderation only on reported/consented content.

## Phase 9 — Settings and account
Settings home, profile/account, privacy, security center, two-step/recovery, notifications, appearance, language (en/ur), storage, help/report, data export, account deletion.

## Phase 10 — Admin
Admin auth + MFA, RBAC, overview, users, user detail, reports + detail, groups, fake accounts, AI usage, analytics, audit log, roles/settings, confirmation dialogs. Every action writes `audit_log`. Mobile card layouts for tables.

## Phase 11 — i18n/RTL
Complete Urdu translations for all screens, logical CSS properties, LTR islands for numbers/usernames, font loading.

## Phase 12 — QA and launch
- Unit, e2e (the 10 journeys in the App Flow), RLS tests, axe accessibility, performance budgets.
- Rate-limit verification, CSP, dependency audit, privacy policy and retention rules, account-deletion test.
- Cloudflare Pages: build `npm run build`, output `dist`, set env vars; Workers for AI. Staging -> production.

## Definition of done
- Every screen in the Stitch ZIP has a working route (see App Flow).
- Light/Dark and English/Urdu work everywhere.
- No secrets in repo, RLS on all tables, admins cannot read E2EE content.
- AI never acts without confirmation. Contact sync is optional and revocable.

## Suggested build order for AI Studio passes
- Pass 1 ("Follow the plan"): Phases 0–3 + 5 (UI-complete app with mock/Supabase data).
- Pass 2 (compare against Zip): fix design differences, add Phases 6–11 UI wiring.
- Then GitHub export -> ChatGPT creates Supabase DB from `NOVA_05_Backend_Schema.md` -> Cloudflare deploy.
- Phase 4 (real E2EE), group-call SFU and the AI Worker need real engineering and review; ship them behind feature flags.
