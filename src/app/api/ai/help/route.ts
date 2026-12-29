import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { platformSettings } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { decryptSecret } from '@/lib/crypto';
import { buildSeloHelpSystemPrompt } from '@/lib/ai/selo-knowledge';
import { SUPPORT_WHATSAPP_DISPLAY, SUPPORT_EMAIL } from '@/lib/support';

export const dynamic = 'force-dynamic';

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 20;
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const prev = (rateBuckets.get(userId) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(userId, prev);
    return false;
  }
  prev.push(now);
  rateBuckets.set(userId, prev);
  return true;
}

const bodySchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(600),
      })
    )
    .min(1)
    .max(10),
  currentPath: z.string().trim().max(120).optional(),
});

export async function POST(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Sessão expirada. Entre novamente.' }, { status: 401 });
  }

  if (!checkRateLimit(ctx.user.id)) {
    return NextResponse.json(
      {
        error: `Muitas perguntas em sequência. Aguarde alguns minutos ou fale com o suporte no WhatsApp ${SUPPORT_WHATSAPP_DISPLAY}.`,
      },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Mensagem inválida.' },
      { status: 400 }
    );
  }

  const db = await getDb();
  const [pset] = await db
    .select({
      aiHelpEnabled: platformSettings.aiHelpEnabled,
      deepseekApiKeyEnc: platformSettings.deepseekApiKeyEnc,
      deepseekModel: platformSettings.deepseekModel,
    })
    .from(platformSettings)
    .where(eq(platformSettings.id, 'default'))
    .limit(1);

  if (!pset?.aiHelpEnabled || !pset?.deepseekApiKeyEnc) {
    return NextResponse.json(
      {
        error: `O assistente automático está indisponível no momento. Fale com nosso suporte no WhatsApp ${SUPPORT_WHATSAPP_DISPLAY} ou e-mail ${SUPPORT_EMAIL}.`,
      },
      { status: 503 }
    );
  }

  let apiKey: string;
  try {
    apiKey = decryptSecret(pset.deepseekApiKeyEnc);
  } catch {
    return NextResponse.json(
      {
        error: `O assistente automático precisa ser reconfigurado pelo administrador. Fale com nosso suporte no WhatsApp ${SUPPORT_WHATSAPP_DISPLAY}.`,
      },
      { status: 503 }
    );
  }

  const systemPrompt = buildSeloHelpSystemPrompt({
    currentPath: parsed.data.currentPath,
    ambienteFiscal: ctx.activeCompany.ambienteFiscal,
    hasOsAgenda: ctx.hasOsAgenda,
    isReadOnly: ctx.isReadOnly,
  });

  const model = pset.deepseekModel || 'deepseek-chat';

  try {
    const res = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          ...parsed.data.messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        ],
        temperature: 0.2,
        max_tokens: 650,
      }),
      signal: AbortSignal.timeout(25000),
    });

    if (!res.ok) {
      if (res.status === 429) {
        return NextResponse.json(
          { error: 'O assistente está temporariamente sobrecarregado. Tente novamente em instantes.' },
          { status: 429 }
        );
      }
      return NextResponse.json(
        {
          error: `Não foi possível consultar o assistente agora. Se precisar, fale com o suporte no WhatsApp ${SUPPORT_WHATSAPP_DISPLAY}.`,
        },
        { status: 502 }
      );
    }

    const data = await res.json();
    const reply = String(data?.choices?.[0]?.message?.content ?? '').trim();
    if (!reply) {
      return NextResponse.json(
        { error: 'Não recebi uma resposta do assistente. Tente reformular sua pergunta.' },
        { status: 502 }
      );
    }

    return NextResponse.json({ reply });
  } catch {
    return NextResponse.json(
      {
        error: `Tempo esgotado ao consultar o assistente. Tente novamente ou chame no WhatsApp ${SUPPORT_WHATSAPP_DISPLAY}.`,
      },
      { status: 504 }
    );
  }
}
