import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { platformSettings } from '@/db/schema';
import { requireSuperAdmin } from '@/lib/auth';
import { decryptSecret } from '@/lib/crypto';

export const dynamic = 'force-dynamic';

const schema = z.object({
  apiKey: z.string().trim().max(300).optional(),
  model: z.enum(['deepseek-chat', 'deepseek-reasoner']).optional(),
});

export async function POST(req: Request) {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito ao administrador.' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 400 }
    );
  }

  const db = await getDb();
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, 'default'))
    .limit(1);

  let apiKey = parsed.data.apiKey?.trim() || '';
  if (!apiKey) {
    if (!row?.deepseekApiKeyEnc) {
      return NextResponse.json(
        { ok: false, error: 'Informe uma chave DeepSeek ou salve uma chave antes de testar.' },
        { status: 400 }
      );
    }
    try {
      apiKey = decryptSecret(row.deepseekApiKeyEnc);
    } catch {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Não foi possível descriptografar a chave salva (verifique ENCRYPTION_KEY). Cole a chave novamente e salve.',
        },
        { status: 400 }
      );
    }
  }

  const model = parsed.data.model || row?.deepseekModel || 'deepseek-chat';
  const startedAt = Date.now();

  try {
    const res = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'Responda apenas: OK' }],
        max_tokens: 12,
        temperature: 0,
      }),
      signal: AbortSignal.timeout(15000),
    });

    const latencyMs = Date.now() - startedAt;

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      if (res.status === 401) detail = 'Chave API inválida ou revogada (HTTP 401).';
      else if (res.status === 402) detail = 'Saldo insuficiente na conta DeepSeek (HTTP 402).';
      else if (res.status === 429) detail = 'Limite de requisições atingido no DeepSeek (HTTP 429).';
      return NextResponse.json({ ok: false, error: detail, latencyMs }, { status: 400 });
    }

    return NextResponse.json({ ok: true, model, latencyMs });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Falha de conexão ou timeout ao consultar a API da DeepSeek.' },
      { status: 502 }
    );
  }
}
