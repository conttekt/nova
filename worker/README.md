# NOVA AI Cloudflare Worker

Proxies authenticated NOVA Chat AI requests (`/api/ai/assistant`, `/api/ai/smart-reply`, `/api/ai/translate`, `/api/ai/summarize`) to **Gemini** through **Cloudflare AI Gateway**.

## Prerequisites
- Cloudflare account + AI Gateway configured (`https://gateway.ai.cloudflare.com/v1/<ACCOUNT_ID>/<GATEWAY_ID>/google-ai-studio`)
- Google Gemini API key (stored as a Worker secret, never committed or exposed in frontend)
- Supabase JWT secret (from Supabase Project Settings -> API -> JWT Secret) or `SUPABASE_URL` + `SUPABASE_ANON_KEY`

## Setup & Deployment

```bash
cd worker
npm install

# Required secrets
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put CF_AI_GATEWAY_URL
npx wrangler secret put SUPABASE_JWT_SECRET

# Update ALLOWED_ORIGIN in wrangler.jsonc to include your Cloudflare Pages domain
# e.g. "https://nova-chat.pages.dev,https://your-custom-domain.com"

# Verify TypeScript
npm run typecheck

# Deploy to Cloudflare Workers
npm run deploy
```

## Frontend Environment Variables

Once deployed, set these variables in Cloudflare Pages (and `.env.local` for local testing):

```env
VITE_ENABLE_AI_BACKEND=true
VITE_AI_API_BASE=https://nova-ai-worker.<your-subdomain>.workers.dev
```

Verify health:

```bash
curl https://nova-ai-worker.<your-subdomain>.workers.dev/api/ai/health
```
