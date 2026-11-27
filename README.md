# NOVA Chat

Responsive, WhatsApp-style real-time messaging web app with Royal Blue & Obsidian Signal themes, English (LTR) & Urdu (RTL) support, 24-hour Status stories, 1:1 & group WebRTC call UI, optional NOVA AI copilot, and a separate role-guarded Admin Console (`/admin/*`).

## Architecture Overview

- **Frontend Stack:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Zustand, TanStack Query, i18next, Lucide Icons.
- **Service Layer (`src/lib/services`):** All data access is abstracted behind `NovaDataStore`. Runs with deterministic local-storage persistence out of the box, and wires into `@supabase/supabase-js` when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured.
- **E2EE Boundary (`src/lib/crypto/e2ee.ts`):** All message sends/reads route through `E2EECipher.encrypt()` and `decrypt()`. Currently uses `PlaceholderSignalCipher` (clearly marked for replacement by an audited `libsignal` PQ-XDH + Double Ratchet Web Worker implementation before production launch).
- **Security Guarantees:**
  - Zero secret keys (`service_role`, Gemini API keys, TURN secrets) in frontend code.
  - AI calls route exclusively to `VITE_AI_API_BASE` (Cloudflare Worker proxy), operate only on user-selected messages, label outputs `"AI-generated"`, and require an explicit Confirmation Card before executing actions.
  - Voice/video calls are never labeled end-to-end encrypted until insertable-streams E2EE is implemented.
  - Admins cannot read E2EE message plaintext (`"Content unavailable — end-to-end encrypted. Only user-submitted reports are reviewable."`).

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and optionally populate public variables:
   ```env
   VITE_SUPABASE_URL=
   VITE_SUPABASE_ANON_KEY=
   VITE_AI_API_BASE=
   VITE_ENABLE_REAL_E2EE=false
   VITE_ENABLE_GROUP_SFU=false
   VITE_ENABLE_AI_BACKEND=false
   ```
3. Run development server:
   ```bash
   npm run dev
   ```
4. Run tests and build:
   ```bash
   npx --yes tsx --test src/lib/crypto/e2ee.test.ts src/lib/services/logic.test.ts
   npm run lint
   npm run build
   ```

## Supabase Setup

1. Create a Supabase project and run `supabase_schema.sql` in the SQL Editor.
2. Create private Storage buckets: `avatars`, `attachments`, `status-media`, `report-evidence`.
3. Enable Phone (with Twilio/MessageBird) and Email OTP in Supabase Auth.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in your Cloudflare Pages environment.

## Cloudflare Pages Deploy

- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **SPA Routing:** Add a `_redirects` rule (`/* /index.html 200`) or Cloudflare Pages SPA fallback so deep links like `/chats/conv-elena` and `/admin/reports` resolve cleanly.

## Production Readiness Checklist (Remaining Backend / Crypto Work)

- **Real E2EE:** Replace `PlaceholderSignalCipher` with `@privacyresearch/libsignal-protocol-typescript` (PQ-XDH + Double Ratchet + Sender Keys) inside a Web Worker + external security audit.
- **Group Call SFU:** Provision Cloudflare Calls / LiveKit SFU room tokens and TURN credentials server-side (`VITE_ENABLE_GROUP_SFU=true`).
- **AI Cloudflare Worker:** Deploy `VITE_AI_API_BASE` Cloudflare Worker backed by Cloudflare AI Gateway + Gemini with Supabase JWT verification.
- **Supabase Edge Functions & Cron:** Deploy `claim_prekey`, `revoke_device`, `submit_report`, `admin_action`, `delete_account`, `export_data`, and `pg_cron` 24h status cleanup.
