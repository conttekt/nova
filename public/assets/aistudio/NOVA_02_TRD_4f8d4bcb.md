# NOVA Chat — 02 Technical Requirements Document (TRD)

## 1. Stack
| Layer | Choice |
|---|---|
| Frontend | React 19 + TypeScript + Vite + Tailwind CSS |
| State / data | Zustand, TanStack Query |
| i18n | i18next (en, ur) with RTL via `dir` attribute |
| Backend | Supabase: Auth, Postgres, Realtime, Storage, Edge Functions |
| Calls | WebRTC; 1:1 peer-to-peer with STUN/TURN; group via SFU |
| AI | Cloudflare Worker -> Cloudflare AI Gateway -> Gemini |
| Hosting | Cloudflare Pages (frontend) + Workers (AI/API helpers) |
| Source control | GitHub, `main` branch deploys to Cloudflare |

## 2. Architecture
```
Browser (React PWA)
 ├─ Supabase Auth / Realtime / Storage / Postgres (RLS)
 ├─ Libsignal-based E2EE module (client only)
 ├─ WebRTC (1:1) / SFU client (group)
 └─ Cloudflare Worker  ->  AI Gateway  ->  Gemini
Admin app (same repo, separate route tree /admin/*, separate auth guard + MFA)
```

## 3. Authentication
- Supabase Auth: phone OTP (SMS provider required) and email (magic link/OTP).
- Identity linking: verified phone and email attach to one `profiles` row; resolve duplicates by requiring verification of both before merge.
- Admin: separate `admin_users` table, role claims, **mandatory MFA (TOTP)**, short sessions, IP/audit logging.
- Rate limits on OTP send/verify, login, username/phone lookup.

## 4. End-to-end encryption
**Rule: do not invent cryptography.** Use a reviewed Signal-protocol implementation (e.g. libsignal) for 1:1 chats (X3DH/PQXDH + Double Ratchet) and an audited group scheme (sender keys or MLS) with key rotation on membership change.
- Client generates identity key, signed prekey, one-time prekeys; only **public** keys are uploaded.
- Private keys stay on device (IndexedDB, wrapped with a non-extractable WebCrypto key / user passphrase). Never stored in plaintext on server.
- Server stores ciphertext + minimal metadata only.
- Multi-device: each device has its own identity; linking requires confirmation on an existing device (new-device screen).
- Safety number = fingerprint of both identity keys; QR + numeric code screen.
- Recovery must not silently weaken E2EE: show "old encrypted history may be unrecoverable".
- Attachments: encrypt file client-side with random key, upload ciphertext to private Storage, send key inside the E2EE message.
- Note: the design spec sheet mentions Kyber-1024; treat that as a *goal* to use through libsignal PQ support, not custom code.
- Independent security review required before production launch.

## 5. Realtime messaging
- Supabase Realtime (Postgres changes / broadcast) per conversation channel.
- Presence channel for online status and typing (broadcast, not persisted); respect privacy settings.
- Delivery states stored in `message_receipts` (delivered_at, read_at); client sends receipts; read receipts honour user setting.
- Offline: queue outgoing messages locally, retry with backoff, show failed + "Tap to retry".

## 6. Calls
- 1:1: WebRTC with signalling over Supabase Realtime broadcast; STUN + TURN (managed TURN, e.g. Cloudflare Calls TURN).
- Group: SFU (Cloudflare Calls/RealtimeKit or LiveKit). Max 8 participants v1.
- Incoming-call notification via Web Push + realtime.
- UI copy: "NOVA voice/video call" only. Do not claim E2EE for calls until insertable-streams E2EE is implemented and reviewed.

## 7. Status
- `statuses` rows with `expires_at = created_at + 24h`; pg_cron job deletes expired rows and Storage objects.
- Audience enforced by RLS using `status_audience` + hidden-from list.

## 8. AI service design
- Browser never holds provider keys. Calls go to `POST /api/ai/*` on a Cloudflare Worker with Supabase JWT verification.
- Secrets (Gemini key) live only in Cloudflare environment secrets.
- Cloudflare AI Gateway gives logging, caching, rate limits, spend caps.
- Because chats are E2EE, AI sees **only content the user explicitly selects/shares**. Client decrypts locally, sends the selected text, shows "Only selected messages were shared".
- Endpoints: `/assistant`, `/smart-reply`, `/translate` (ur<->en), `/spam-score` (metadata only), `/moderate` (reported/consented content only).
- Every action suggestion returns a structured proposal; client shows confirmation card; nothing executes without user tap.
- Streaming responses with stop/retry; timeouts map to "unavailable" and "error" UI states.

## 9. Admin and moderation
- RBAC via `admin_roles` + `admin_permissions`; Postgres RLS + Edge Function checks.
- No decryption capability, no backdoor. Reports contain only content the reporter chose to submit (client decrypts and attaches, with consent text shown).
- All admin actions write to immutable `audit_log`. Sensitive actions (suspend, delete content, role change) require reason + MFA re-entry.
- Dashboards never show passwords, OTPs, keys, or secrets.

## 10. Security checklist
- RLS on every table; deny by default.
- Private Storage buckets with signed URLs.
- Rate limiting (Supabase + Cloudflare WAF rules) on OTP, login, discovery, messaging, calls, AI, reports.
- Contact sync: client hashes numbers (salted/peppered), server matches hashes, no raw address book stored, retention limit, delete endpoint.
- CSP, HSTS, no inline secrets, Dependabot, `service_role` key only in Edge Functions/Workers.
- Notifications: no message text on lock screen by default.
- Account deletion + data export implemented per retention rules.

## 11. Performance and PWA
Code-split by route group (auth, chat, status, calls, settings, admin). Virtualized message list. Service worker for offline shell and push. Image/video thumbnails generated client-side.

## 12. Testing
Vitest unit tests, Playwright e2e for the 8 journeys in the App Flow, RLS policy tests (pgTAP), accessibility checks (axe), crypto test vectors, load test for realtime.

## 13. Environments
`dev` (Supabase dev project), `staging`, `prod`. Cloudflare preview deploys per PR; production from `main`.
