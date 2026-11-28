interface Env {
  GEMINI_API_KEY: string;
  CF_AI_GATEWAY_URL: string;
  SUPABASE_JWT_SECRET?: string;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  ALLOWED_ORIGIN: string;
  GEMINI_MODEL?: string;
}

interface AiRequestBody {
  prompt?: string;
  language?: 'en' | 'ur';
  mode?: 'assistant' | 'translate' | 'summarize' | 'smart_reply';
  selectedMessages?: Array<{ sender?: string; text?: string }>;
}

const MAX_BODY_BYTES = 32_768;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQ = 20;
const userBuckets = new Map<string, number[]>();

function parseAllowedOrigins(raw: string): string[] {
  return (raw || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function resolveCorsOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get('Origin')?.replace(/\/+$/, '');
  if (!origin) return null;
  const allowed = parseAllowedOrigins(env.ALLOWED_ORIGIN);
  if (allowed.includes(origin)) return origin;
  return null;
}

function corsHeaders(allowedOrigin: string | null, isPublicHealth = false): Record<string, string> {
  const headers: Record<string, string> = {
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
  };
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
  } else if (isPublicHealth) {
    headers['Access-Control-Allow-Origin'] = '*';
  }
  return headers;
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function verifySupabaseJwt(
  token: string,
  env: Env
): Promise<{ valid: boolean; userId?: string; reason?: string }> {
  if (env.SUPABASE_JWT_SECRET) {
    const parts = token.split('.');
    if (parts.length !== 3) return { valid: false, reason: 'malformed_jwt' };
    const [headerB64, payloadB64, sigB64] = parts;
    try {
      const header = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(headerB64))) as {
        alg?: string;
      };
      if (header.alg !== 'HS256') {
        return { valid: false, reason: 'unsupported_jwt_alg' };
      }
      const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(env.SUPABASE_JWT_SECRET),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['verify']
      );
      const signedInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
      const sigRaw = base64UrlToUint8Array(sigB64);
      const sigBytes = new Uint8Array(sigRaw.byteLength);
      sigBytes.set(sigRaw);
      const verified = await crypto.subtle.verify('HMAC', key, sigBytes, signedInput);
      if (!verified) return { valid: false, reason: 'invalid_signature' };

      const payload = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(payloadB64))) as {
        sub?: string;
        exp?: number;
        role?: string;
      };
      if (!payload.sub) return { valid: false, reason: 'missing_sub' };
      if (payload.exp && Date.now() / 1000 > payload.exp) {
        return { valid: false, reason: 'token_expired' };
      }
      return { valid: true, userId: payload.sub };
    } catch {
      return { valid: false, reason: 'jwt_parse_failed' };
    }
  }

  if (env.SUPABASE_URL && env.SUPABASE_ANON_KEY) {
    try {
      const res = await fetch(`${env.SUPABASE_URL.replace(/\/+$/, '')}/auth/v1/user`, {
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: env.SUPABASE_ANON_KEY,
        },
      });
      if (!res.ok) return { valid: false, reason: 'supabase_auth_rejected' };
      const user = (await res.json()) as { id?: string };
      if (!user.id) return { valid: false, reason: 'supabase_user_missing' };
      return { valid: true, userId: user.id };
    } catch {
      return { valid: false, reason: 'supabase_auth_unreachable' };
    }
  }

  return { valid: false, reason: 'auth_verifier_not_configured' };
}

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const prev = (userBuckets.get(userId) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (prev.length >= RATE_LIMIT_MAX_REQ) {
    userBuckets.set(userId, prev);
    return false;
  }
  prev.push(now);
  userBuckets.set(userId, prev);
  return true;
}

function buildSystemInstruction(language: 'en' | 'ur', mode: string): string {
  const langRule =
    language === 'ur'
      ? 'Respond clearly in Urdu (اردو) unless the user asks for English translation.'
      : 'Respond in English unless the user writes in Urdu or requests Urdu translation.';
  return [
    'You are NOVA AI, the privacy-preserving assistant inside NOVA Chat.',
    'Important boundary: you only see messages the user explicitly selected or typed into this prompt—you never access private chat history.',
    `Current mode: ${mode}.`,
    langRule,
    'Never claim an external action (sending messages or changing settings) already ran; keep responses concise, accurate, and helpful.',
  ].join(' ');
}

function formatUserPrompt(mode: string, body: AiRequestBody): string {
  const contextLines = (body.selectedMessages ?? [])
    .slice(0, 12)
    .map((m) => `- ${m.sender || 'Contact'}: ${m.text || ''}`)
    .join('\n');

  if (mode === 'smart-reply') {
    return [
      'Generate 3 concise, natural, editable reply options for the conversation below.',
      'Return ONLY a JSON array of 3 strings (no markdown code fence).',
      contextLines ? `Selected messages:\n${contextLines}` : '',
      body.prompt ? `User instruction: ${body.prompt}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  if (mode === 'translate') {
    return [
      'Translate the provided text accurately between English and Urdu (preserving names, numbers, and tone).',
      contextLines ? `Selected messages:\n${contextLines}` : '',
      body.prompt ? `Request / text: ${body.prompt}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  if (mode === 'summarize') {
    return [
      'Summarize the selected messages into concise bullet points and clear next steps.',
      contextLines ? `Selected messages:\n${contextLines}` : '',
      body.prompt ? `Additional request: ${body.prompt}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  return [
    contextLines ? `Selected chat context:\n${contextLines}` : '',
    `User prompt:\n${body.prompt || ''}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '');
    const isHealth = path === '/api/ai/health' || path === '/health';
    const allowedOrigin = resolveCorsOrigin(request, env);

    if (request.method === 'OPTIONS') {
      if (!allowedOrigin && !isHealth) {
        return new Response('Origin not allowed', { status: 403 });
      }
      return new Response(null, { status: 204, headers: corsHeaders(allowedOrigin, isHealth) });
    }

    if (isHealth && request.method === 'GET') {
      return Response.json(
        {
          ok: true,
          gatewayConfigured: Boolean(env.CF_AI_GATEWAY_URL),
          geminiConfigured: Boolean(env.GEMINI_API_KEY),
          authConfigured: Boolean(env.SUPABASE_JWT_SECRET || (env.SUPABASE_URL && env.SUPABASE_ANON_KEY)),
          model: env.GEMINI_MODEL || 'gemini-2.5-flash',
        },
        { headers: corsHeaders(allowedOrigin, true) }
      );
    }

    const modeMap: Record<string, 'assistant' | 'smart-reply' | 'translate' | 'summarize'> = {
      '/api/ai/assistant': 'assistant',
      '/api/ai/smart-reply': 'smart-reply',
      '/api/ai/translate': 'translate',
      '/api/ai/summarize': 'summarize',
    };
    const mode = modeMap[path];
    if (!mode || request.method !== 'POST') {
      return Response.json(
        { error: 'Not found' },
        { status: 404, headers: corsHeaders(allowedOrigin, false) }
      );
    }

    // Strict origin check when Origin header is present on authenticated AI routes
    if (request.headers.has('Origin') && !allowedOrigin) {
      return Response.json(
        { error: 'CORS origin denied' },
        { status: 403, headers: corsHeaders(null, false) }
      );
    }

    const authHeader = request.headers.get('Authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return Response.json(
        { error: 'Missing Authorization Bearer token' },
        { status: 401, headers: corsHeaders(allowedOrigin, false) }
      );
    }

    const authCheck = await verifySupabaseJwt(token, env);
    if (!authCheck.valid || !authCheck.userId) {
      return Response.json(
        { error: 'Unauthorized', reason: authCheck.reason },
        { status: 401, headers: corsHeaders(allowedOrigin, false) }
      );
    }

    if (!checkRateLimit(authCheck.userId)) {
      return Response.json(
        { error: 'Rate limit exceeded: max 20 AI requests per minute.' },
        { status: 429, headers: corsHeaders(allowedOrigin, false) }
      );
    }

    const rawText = await request.text();
    if (new TextEncoder().encode(rawText).byteLength > MAX_BODY_BYTES) {
      return Response.json(
        { error: 'Payload exceeds 32 KB limit.' },
        { status: 413, headers: corsHeaders(allowedOrigin, false) }
      );
    }

    let body: AiRequestBody;
    try {
      body = JSON.parse(rawText) as AiRequestBody;
    } catch {
      return Response.json(
        { error: 'Invalid JSON request body.' },
        { status: 400, headers: corsHeaders(allowedOrigin, false) }
      );
    }

    if (!env.GEMINI_API_KEY || !env.CF_AI_GATEWAY_URL) {
      return Response.json(
        { error: 'AI Worker secrets GEMINI_API_KEY or CF_AI_GATEWAY_URL are not configured.' },
        { status: 503, headers: corsHeaders(allowedOrigin, false) }
      );
    }

    const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
    const gatewayBase = env.CF_AI_GATEWAY_URL.replace(/\/+$/, '');
    const geminiEndpoint = `${gatewayBase}/v1beta/models/${model}:streamGenerateContent?alt=sse`;

    const geminiPayload = {
      systemInstruction: {
        parts: [{ text: buildSystemInstruction(body.language === 'ur' ? 'ur' : 'en', mode) }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: formatUserPrompt(mode, body) }],
        },
      ],
      generationConfig: {
        temperature: mode === 'translate' ? 0.2 : 0.6,
        maxOutputTokens: 1024,
      },
    };

    const upstream = await fetch(geminiEndpoint, {
      method: 'POST',
      signal: request.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.GEMINI_API_KEY,
      },
      body: JSON.stringify(geminiPayload),
    });

    if (!upstream.ok || !upstream.body) {
      const detail = await upstream.text().catch(() => '');
      return Response.json(
        { error: `Gemini AI Gateway error (${upstream.status})`, detail: detail.slice(0, 300) },
        { status: 502, headers: corsHeaders(allowedOrigin, false) }
      );
    }

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const reader = upstream.body.getReader();

    const stream = new ReadableStream({
      async start(controller) {
        let buffer = '';
        let accumulated = '';
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';
            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line.startsWith('data:')) continue;
              const jsonStr = line.slice(5).trim();
              if (!jsonStr || jsonStr === '[DONE]') continue;
              try {
                const chunk = JSON.parse(jsonStr) as {
                  candidates?: Array<{
                    content?: { parts?: Array<{ text?: string }> };
                  }>;
                };
                const delta =
                  chunk.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
                if (delta) {
                  accumulated += delta;
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ delta })}\n\n`));
                }
              } catch {
                // ignore partial/non-json lines
              }
            }
          }

          let suggestions: string[] | undefined;
          if (mode === 'smart-reply') {
            try {
              const cleaned = accumulated.replace(/```json|```/g, '').trim();
              const parsed = JSON.parse(cleaned);
              if (Array.isArray(parsed)) {
                suggestions = parsed.map((s) => String(s)).slice(0, 3);
              }
            } catch {
              suggestions = accumulated
                .split('\n')
                .map((l) => l.replace(/^\d+[.)]\s*/, '').trim())
                .filter(Boolean)
                .slice(0, 3);
            }
          }

          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                done: true,
                reply: accumulated.trim(),
                suggestions,
              })}\n\n`
            )
          );
          controller.close();
        } catch (err) {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                error: err instanceof Error ? err.message : 'Stream interrupted',
              })}\n\n`
            )
          );
          controller.close();
        }
      },
      cancel() {
        void reader.cancel();
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        ...corsHeaders(allowedOrigin, false),
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
      },
    });
  },
};
