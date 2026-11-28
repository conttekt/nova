import { FEATURE_FLAGS } from '@/src/lib/flags';
import type { AiActionProposal, AiChatMessage, Message, PrivacySettings } from '@/src/types/nova';
import type { StoreContext } from './storeContext';

export type NovaAiMode = 'assistant' | 'translate' | 'summarize' | 'smart_reply';

const ENDPOINT_MAP: Record<NovaAiMode, string> = {
  assistant: '/api/ai/assistant',
  smart_reply: '/api/ai/smart-reply',
  translate: '/api/ai/translate',
  summarize: '/api/ai/summarize',
};

const EN_UR_GLOSSARY: Array<[RegExp, string]> = [
  [/\bhello\b|\bhi\b|\bhey\b/gi, 'السلام علیکم'],
  [/\bthank you\b|\bthanks\b/gi, 'شکریہ'],
  [/\bhow are you\b/gi, 'آپ کیسے ہیں؟'],
  [/\bplease\b/gi, 'براہ کرم'],
  [/\btoday\b/gi, 'آج'],
  [/\btomorrow\b/gi, 'کل'],
  [/\bmeeting\b/gi, 'میٹنگ'],
  [/\bsecurity\b/gi, 'سیکیورٹی'],
  [/\bready\b/gi, 'تیار'],
  [/\bupdate\b/gi, 'اپ ڈیٹ'],
  [/\bgood\b|\bnice\b|\bgreat\b/gi, 'بہت اچھا'],
  [/\byes\b/gi, 'جی ہاں'],
  [/\bno\b/gi, 'نہیں'],
  [/\bokay\b|\bok\b/gi, 'ٹھیک ہے'],
];

const UR_EN_GLOSSARY: Array<[RegExp, string]> = [
  [/السلام علیکم/g, 'Hello'],
  [/شکریہ/g, 'Thank you'],
  [/جی بالکل|جی ہاں/g, 'Yes certainly'],
  [/نہیں/g, 'No'],
  [/ٹھیک ہے/g, 'Okay'],
  [/اردو/g, 'Urdu'],
  [/ترجمہ/g, 'translation'],
  [/سیکیورٹی/g, 'security'],
  [/میٹنگ/g, 'meeting'],
  [/شام (\d+) بجے/g, '$1 PM'],
  [/صبح (\d+) بجے/g, '$1 AM'],
];

function buildLocalTranslation(sourceText: string): {
  translated: string;
  targetLang: 'en' | 'ur';
} {
  const clean = sourceText.trim();
  const isUrduInput = /[\u0600-\u06FF]/.test(clean);
  if (isUrduInput) {
    if (clean.includes('اردو ترجمہ چیک')) {
      return {
        translated: 'Yes certainly, I will review the Urdu layout and translations by 5 PM today.',
        targetLang: 'en',
      };
    }
    if (clean.includes('فون نمبر')) {
      return {
        translated: 'Phone numbers now appear properly aligned in the Urdu RTL layout.',
        targetLang: 'en',
      };
    }
    let out = clean;
    for (const [pat, rep] of UR_EN_GLOSSARY) {
      out = out.replace(pat, rep);
    }
    return {
      translated:
        out !== clean
          ? `Approximate English translation: "${out}"`
          : `English summary translation of Urdu text: "${clean}" (connect the NOVA AI Worker for full neural translation).`,
      targetLang: 'en',
    };
  }

  let out = clean;
  let matched = false;
  for (const [pat, rep] of EN_UR_GLOSSARY) {
    if (pat.test(out)) {
      matched = true;
      out = out.replace(pat, rep);
    }
  }
  if (matched) {
    return {
      translated: out,
      targetLang: 'ur',
    };
  }
  return {
    translated: `اردو ترجمہ (ڈیمو): "${clean}" — مکمل خودکار ترجمے کے لیے لائیو AI ورکر جوڑیں۔`,
    targetLang: 'ur',
  };
}

function buildDemoAssistantReply(params: {
  prompt: string;
  mode: NovaAiMode;
  selected: Message[];
  conversationTitle?: string;
  targetConversationId?: string;
  uid: () => string;
}): {
  replyText: string;
  proposal?: AiActionProposal;
  suggestions?: string[];
} {
  const { prompt, mode, selected, conversationTitle, targetConversationId, uid } = params;
  const lower = prompt.toLowerCase();
  const isUrduPrompt = /[\u0600-\u06FF]/.test(prompt);

  if (mode === 'smart_reply') {
    const lastPeer = [...selected].reverse().find((m) => m.text?.trim()) ?? selected[0];
    const lastText = (lastPeer?.text || prompt).toLowerCase();
    const isUrdu = /[\u0600-\u06FF]/.test(lastPeer?.text || prompt);
    let suggestions: string[];
    if (isUrdu) {
      suggestions = [
        'جی بالکل، میں ابھی دیکھ کر جواب دیتا ہوں۔',
        'شکریہ، اپ ڈیٹ بالکل واضح ہے۔',
        'کیا ہم شام 5 بجے مختصر کال پر بات کر سکتے ہیں؟',
      ];
    } else if (/review|check|look|qr|rtl|layout/i.test(lastText)) {
      suggestions = [
        'Reviewed and verified — spacing and contrast look clean!',
        'Checking it right now; I will share notes in 10 minutes.',
        'Looks solid. Ready for the next verification pass.',
      ];
    } else if (/call|meet|time|schedule|latency|relay/i.test(lastText)) {
      suggestions = [
        'Latency looks steady here. Ready whenever you want to hop on a call.',
        'Can we sync in 15 minutes?',
        'Got it — thanks for sharing the update!',
      ];
    } else {
      suggestions = [
        'Thanks for the update! Let me check and get back to you.',
        'Sounds good — I am aligned with this.',
        'Could you share any extra details or files when ready?',
      ];
    }
    return {
      replyText: suggestions.map((s, idx) => `${idx + 1}. ${s}`).join('\n'),
      suggestions,
    };
  }

  if (mode === 'translate' || /\btranslate\b|ترجمہ|in urdu|into urdu|in english|into english/i.test(lower)) {
    const quotedMatch = prompt.match(/["“']([^"”']+)["”']/);
    const sourceText =
      selected.length > 0
        ? selected.map((m) => m.text).join('\n')
        : quotedMatch?.[1] ||
          prompt
            .replace(/^(please\s+)?translate(\s+this|\s+to\s+urdu|\s+into\s+urdu|\s+to\s+english|\s+into\s+english)?[:\s-]*/i, '')
            .trim() ||
          prompt;

    const { translated, targetLang } = buildLocalTranslation(sourceText);
    const replyText =
      targetLang === 'en'
        ? `English translation (selected/provided text):\n"${translated}"`
        : `اردو ترجمہ:\n"${translated}"`;

    const proposal: AiActionProposal | undefined = targetConversationId
      ? {
          id: `prop-${uid()}`,
          actionType: 'translate_and_send',
          title: 'Send Translated Reply?',
          summary: 'Send translated message to conversation',
          targetLabel: conversationTitle ?? 'Selected Chat',
          payload: {
            conversationId: targetConversationId,
            text: translated,
          },
          status: 'pending',
          createdAt: new Date().toISOString(),
        }
      : undefined;

    return { replyText, proposal };
  }

  if (mode === 'summarize' || /\bsummarize\b|\bsummary\b|خلاصہ/i.test(lower) || selected.length > 0) {
    const lines = selected.length
      ? selected.slice(0, 6).map((m) => `• ${m.senderName}: ${m.text}`).join('\n')
      : '• No specific chat messages were selected. Select 1 or more bubbles in a chat and tap "Ask NOVA" to summarize that exact thread.';
    return {
      replyText: selected.length
        ? `Summary of ${selected.length} selected message${selected.length === 1 ? '' : 's'}:\n${lines}\n\nNext step: Confirm any open action items directly in the thread.`
        : lines,
    };
  }

  if (/\bsend\b|\bdraft\b|\breply\b|\bwrite a message\b/i.test(lower)) {
    const convId = targetConversationId ?? 'conv-elena';
    const label = conversationTitle ?? 'Elena Rostova';
    const draft = isUrduPrompt
      ? 'اپ ڈیٹ کا شکریہ! میں نے تفصیلات دیکھ لی ہیں اور سب کچھ تیار ہے۔'
      : 'Thanks for the update! I reviewed everything and it looks ready from my side.';
    return {
      replyText: isUrduPrompt
        ? `یہ مجوزہ جواب ہے — بھیجنے سے پہلے نیچے تصدیق کریں:\n\n"${draft}"`
        : `Here is a draft reply you can review or confirm before sending:\n\n"${draft}"`,
      proposal: {
        id: `prop-${uid()}`,
        actionType: 'send_message',
        title: 'Confirm Sending Draft Message',
        summary: `Send this AI-drafted reply to ${label}`,
        targetLabel: label,
        payload: {
          conversationId: convId,
          text: draft,
        },
        status: 'pending',
        createdAt: new Date().toISOString(),
      },
    };
  }

  if (/privacy|read receipt|last seen|discoverable/i.test(lower)) {
    return {
      replyText:
        'I can prepare a privacy setting change for you, which requires your explicit confirmation below before applying.',
      proposal: {
        id: `prop-${uid()}`,
        actionType: 'update_privacy',
        title: 'Update Read Receipts Setting?',
        summary: 'Turn off Read Receipts across your account',
        targetLabel: 'Privacy Settings',
        payload: { readReceipts: false },
        status: 'pending',
        createdAt: new Date().toISOString(),
      },
    };
  }

  // General Q&A (English & Urdu)
  if (/^(hi|hello|hey|salam|assalam|السلام)/i.test(lower.trim())) {
    return {
      replyText: isUrduPrompt
        ? 'وعلیکم السلام! میں نووا AI ہوں۔ میں صرف وہی پیغامات پڑھتا ہوں جو آپ خود یہاں منتخب یا پیسٹ کرتے ہیں۔ آپ مجھ سے چیٹ کا خلاصہ، اردو/انگلش ترجمہ، جواب کا مسودہ یا نووا چیٹ کے فیچرز کے بارے میں پوچھ سکتے ہیں۔'
        : 'Hello! I am NOVA AI. I only see the questions or chat messages you explicitly send or select here. Ask me to summarize messages, translate between English and Urdu, draft replies, or explain NOVA Chat features (encryption, groups, calls, voice notes, or system status).',
    };
  }

  if (/e2ee|encrypt|safety number|key|pq-?xdh|signal|privacy|انکرپشن|خفیہ/i.test(lower)) {
    return {
      replyText: isUrduPrompt
        ? 'نووا چیٹ میں 1-on-1 اور گروپ پیغامات کلائنٹ پر انکرپٹ ہوتے ہیں، اور سیفٹی نمبر QR کے ذریعے آپ اپنے رابطے کی شناختی کی کی تصدیق کر سکتے ہیں۔ موجودہ ڈیمو بلڈ میں لوکل/پلیس ہولڈر سائفر واضح لیبل کے ساتھ دکھایا گیا ہے۔'
        : 'NOVA Chat isolates message payloads client-side and includes 60-digit Safety Number QR verification in Security Center & Contact Info. When running offline in Demo Mode, the placeholder cipher notice stays visible until an audited libsignal build is enabled.',
    };
  }

  if (/group|member|admin|invite|گروپ/i.test(lower)) {
    return {
      replyText: isUrduPrompt
        ? 'نیا گروپ بنانے کے لیے چیٹس میں "+" یا "نیا گروپ" پر جائیں۔ ایڈمنز صرف ایڈمن پیغامات، گروپ کی معلومات، اراکین کو شامل/خارج کرنا، اور دعوتی لنک ری سیٹ کرنا کنٹرول کر سکتے ہیں۔'
        : 'To create a group, open Chats -> New Group, pick members, set the group title/photo, and create it. Owners and admins can promote/demote members, restrict who can send or add members, and reset invite QR links in Group Info.',
    };
  }

  if (/voice|mic|microphone|audio|photo|video|document|file|وائس|فائل/i.test(lower)) {
    return {
      replyText: isUrduPrompt
        ? 'آپ چیٹ کمپوزر میں مائیکروفون آئیکن سے وائس نوٹ ریکارڈ کر سکتے ہیں یا کلپ آئیکن سے تصویر، ویڈیو اور دستاویزات بھیج سکتے ہیں۔ اگر براؤزر میں مائیک کی اجازت بند ہو تو "Retry Mic" یا "Demo Voice Clip" کا اختیار استعمال کریں۔'
        : 'Use the paperclip button in any chat to attach encrypted photos, videos, or documents (PDF, DOCX, etc.), or tap the microphone icon to record a voice note. If microphone permission is blocked in your browser, you can grant permission and tap Retry Mic or send a Demo Voice Clip.',
    };
  }

  if (/what is nova|about nova|features|نووا کیا ہے/i.test(lower)) {
    return {
      replyText: isUrduPrompt
        ? 'نووا چیٹ (NOVA Chat) ایک محفوظ، واٹس ایپ طرز کی میسجنگ ایپ ہے جو انگریزی اور اردو (RTL نستعلیق) دونوں زبانوں، گروپس، وائس/ویڈیو کالز، 24 گھنٹے کے اسٹیٹس، اور صارف کے اختیار کردہ AI معاونت کی سہولت دیتی ہے۔'
        : 'NOVA Chat is a WhatsApp-style messaging workspace featuring English & Urdu (RTL) support, direct & group chats with role permissions, encrypted attachments & voice notes, 24-hour status stories, calling, and opt-in AI assistance.',
    };
  }

  return {
    replyText: isUrduPrompt
      ? `آپ کا سوال موصول ہوا: "${prompt}"\n\nڈیمو AI اس وقت آف لائن چل رہا ہے۔ اگر آپ چاہتے ہیں تو میں منتخب پیغامات کا خلاصہ کر سکتا ہوں، انگریزی اور اردو کے درمیان ترجمہ کر سکتا ہوں، یا جواب کا مسودہ تیار کر سکتا ہوں۔ حقیقی Gemini جوابات کے لیے System Status میں AI Worker کنیکٹ کریں۔`
      : `I received your question: "${prompt}"\n\nDemo AI is answering locally right now. I can summarize selected chat messages, translate between English & Urdu, suggest editable replies, or draft a message for you to confirm. Deploy and connect the Cloudflare AI Worker for live Gemini responses on any general topic.`,
  };
}

export function createAiService(
  ctx: StoreContext,
  deps: {
    sendMessage: (params: { conversationId: string; text: string }) => Promise<Message>;
    updatePrivacy: (patch: Partial<PrivacySettings>) => PrivacySettings;
  }
) {
  return {
    async askNovaAi(params: {
      prompt: string;
      selectedMessages?: Message[];
      mode?: NovaAiMode;
      targetConversationId?: string;
      signal?: AbortSignal;
      onDelta?: (partialText: string) => void;
    }): Promise<AiChatMessage> {
      const db = ctx.getDb();
      const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const mode: NovaAiMode = params.mode ?? 'assistant';
      const selected = params.selectedMessages ?? [];
      const targetConv = params.targetConversationId
        ? db.conversations.find((c) => c.id === params.targetConversationId)
        : db.conversations[0];

      const userMsg: AiChatMessage = {
        id: `ai-u-${uid()}`,
        role: 'user',
        text: params.prompt,
        selectedContextCount: selected.length,
        state: 'complete',
        createdAt: new Date().toISOString(),
      };
      db.aiMessages.push(userMsg);
      ctx.persist();

      let backendFailureDetail: string | undefined;

      if (FEATURE_FLAGS.ENABLE_AI_BACKEND && FEATURE_FLAGS.AI_API_BASE) {
        try {
          const { configured, client } = ctx.getRawSupabaseClient();
          let token: string | undefined;
          if (configured && client) {
            const { data } = await client.auth.getSession();
            token = data.session?.access_token;
          }

          const endpoint = `${FEATURE_FLAGS.AI_API_BASE}${ENDPOINT_MAP[mode]}`;
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
          };
          if (token) {
            headers.Authorization = `Bearer ${token}`;
          }

          const res = await fetch(endpoint, {
            method: 'POST',
            headers,
            signal: params.signal,
            body: JSON.stringify({
              prompt: params.prompt,
              language: db.me.language,
              mode,
              selectedMessages: selected.map((m) => ({
                sender: m.senderName,
                text: m.text,
              })),
            }),
          });

          if (res.ok) {
            const contentType = res.headers.get('content-type') || '';
            if (contentType.includes('text/event-stream') && res.body) {
              const reader = res.body.getReader();
              const decoder = new TextDecoder();
              let buffer = '';
              let fullText = '';
              let finalSuggestions: string[] | undefined;
              let finalProposal: AiActionProposal | undefined;

              while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() ?? '';
                for (const rawLine of lines) {
                  const line = rawLine.trim();
                  if (!line.startsWith('data:')) continue;
                  const payloadStr = line.slice(5).trim();
                  if (!payloadStr || payloadStr === '[DONE]') continue;
                  try {
                    const parsed = JSON.parse(payloadStr) as {
                      delta?: string;
                      reply?: string;
                      suggestions?: string[];
                      proposal?: AiActionProposal;
                      error?: string;
                    };
                    if (parsed.error) {
                      throw new Error(parsed.error);
                    }
                    if (parsed.delta) {
                      fullText += parsed.delta;
                      params.onDelta?.(fullText);
                    }
                    if (parsed.reply) {
                      fullText = parsed.reply;
                      params.onDelta?.(fullText);
                    }
                    if (parsed.suggestions) finalSuggestions = parsed.suggestions;
                    if (parsed.proposal) finalProposal = parsed.proposal;
                  } catch {
                    // Ignore malformed non-JSON SSE lines
                  }
                }
              }

              if (fullText.trim()) {
                const assistantMsg: AiChatMessage = {
                  id: `ai-a-${uid()}`,
                  role: 'assistant',
                  text: fullText.trim(),
                  aiGenerated: true,
                  isDemoFallback: false,
                  suggestions: finalSuggestions,
                  proposal: finalProposal,
                  selectedContextCount: selected.length,
                  state: 'complete',
                  createdAt: new Date().toISOString(),
                };
                db.aiMessages.push(assistantMsg);
                ctx.persist();
                return assistantMsg;
              }
            } else {
              const data = (await res.json()) as {
                reply?: string;
                suggestions?: string[];
                proposal?: AiActionProposal;
              };
              if (data.reply) {
                const assistantMsg: AiChatMessage = {
                  id: `ai-a-${uid()}`,
                  role: 'assistant',
                  text: data.reply,
                  aiGenerated: true,
                  isDemoFallback: false,
                  suggestions: data.suggestions,
                  proposal: data.proposal,
                  selectedContextCount: selected.length,
                  state: 'complete',
                  createdAt: new Date().toISOString(),
                };
                db.aiMessages.push(assistantMsg);
                ctx.persist();
                return assistantMsg;
              }
            }
          } else {
            const errBody = await res.text().catch(() => '');
            backendFailureDetail = `HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 140)}` : ''}`;
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            const stoppedMsg: AiChatMessage = {
              id: `ai-a-${uid()}`,
              role: 'assistant',
              text: 'Generation stopped.',
              aiGenerated: true,
              state: 'stopped',
              createdAt: new Date().toISOString(),
            };
            db.aiMessages.push(stoppedMsg);
            ctx.persist();
            return stoppedMsg;
          }
          backendFailureDetail = err instanceof Error ? err.message : String(err);
        }
      }

      if (params.signal?.aborted) {
        const stoppedMsg: AiChatMessage = {
          id: `ai-a-${uid()}`,
          role: 'assistant',
          text: 'Generation stopped.',
          aiGenerated: true,
          isDemoFallback: true,
          state: 'stopped',
          createdAt: new Date().toISOString(),
        };
        db.aiMessages.push(stoppedMsg);
        ctx.persist();
        return stoppedMsg;
      }

      const demo = buildDemoAssistantReply({
        prompt: params.prompt,
        mode,
        selected,
        conversationTitle: targetConv?.title,
        targetConversationId: targetConv?.id,
        uid,
      });

      const assistantMsg: AiChatMessage = {
        id: `ai-a-${uid()}`,
        role: 'assistant',
        text: demo.replyText,
        aiGenerated: true,
        isDemoFallback: true,
        errorDetail: backendFailureDetail,
        suggestions: demo.suggestions,
        selectedContextCount: selected.length,
        proposal: demo.proposal,
        state: 'complete',
        createdAt: new Date().toISOString(),
      };
      db.aiMessages.push(assistantMsg);
      ctx.persist();
      return assistantMsg;
    },

    async resolveAiProposal(
      messageId: string,
      decision: 'confirmed' | 'cancelled'
    ): Promise<{ executed: boolean; proposal?: AiActionProposal }> {
      const db = ctx.getDb();
      const msg = db.aiMessages.find((m) => m.id === messageId);
      if (!msg?.proposal || msg.proposal.status !== 'pending') {
        return { executed: false };
      }
      msg.proposal.status = decision;
      if (decision === 'confirmed') {
        const p = msg.proposal;
        if (p.actionType === 'send_message' || p.actionType === 'translate_and_send') {
          const convId = String(p.payload.conversationId || 'conv-elena');
          const text = String(p.payload.text || '');
          if (text) {
            await deps.sendMessage({ conversationId: convId, text });
          }
        } else if (p.actionType === 'update_privacy') {
          if (typeof p.payload.readReceipts === 'boolean') {
            deps.updatePrivacy({ readReceipts: p.payload.readReceipts });
          }
        }
        ctx.persist();
        return { executed: true, proposal: msg.proposal };
      }
      ctx.persist();
      return { executed: false, proposal: msg.proposal };
    },

    clearAiHistory(): void {
      const db = ctx.getDb();
      db.aiMessages = db.aiMessages.slice(0, 1);
      ctx.persist();
    },
  };
}
