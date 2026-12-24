import { NextResponse } from 'next/server';
import { eq, and, isNull, gt } from 'drizzle-orm';
import { getDb } from '@/db';
import { authTokens, users } from '@/db/schema';
import { sha256Hex } from '@/lib/crypto';
import { getSession, logAudit } from '@/lib/auth';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { token?: string; code?: string };
    const db = await getDb();
    const now = new Date();

    let tokenRow: typeof authTokens.$inferSelect | undefined;

    if (body.token) {
      const [row] = await db
        .select()
        .from(authTokens)
        .where(
          and(
            eq(authTokens.type, 'email_verify'),
            eq(authTokens.tokenHash, sha256Hex(body.token.trim())),
            isNull(authTokens.usedAt),
            gt(authTokens.expiresAt, now)
          )
        )
        .limit(1);
      tokenRow = row;
    } else if (body.code) {
      const session = await getSession();
      if (!session) {
        return NextResponse.json(
          { error: 'Faça login ou use o link recebido no e-mail para validar sua conta.' },
          { status: 401 }
        );
      }
      const [row] = await db
        .select()
        .from(authTokens)
        .where(
          and(
            eq(authTokens.userId, session.userId),
            eq(authTokens.type, 'email_verify'),
            eq(authTokens.code, body.code.trim()),
            isNull(authTokens.usedAt),
            gt(authTokens.expiresAt, now)
          )
        )
        .limit(1);
      tokenRow = row;
    } else {
      return NextResponse.json({ error: 'Informe o código de 6 dígitos ou o link de confirmação.' }, { status: 400 });
    }

    if (!tokenRow) {
      return NextResponse.json({ error: 'Código ou link inválido ou expirado.' }, { status: 400 });
    }

    await db
      .update(users)
      .set({ emailVerifiedAt: now, updatedAt: now })
      .where(eq(users.id, tokenRow.userId));

    await db
      .update(authTokens)
      .set({ usedAt: now })
      .where(eq(authTokens.id, tokenRow.id));

    await logAudit({
      userId: tokenRow.userId,
      action: 'EMAIL_VERIFIED',
      entity: 'user',
      entityId: tokenRow.userId,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Erro em /api/auth/verify-email:', err);
    return NextResponse.json({ error: 'Erro interno ao validar e-mail.' }, { status: 500 });
  }
}
