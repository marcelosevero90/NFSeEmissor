import { NextResponse } from 'next/server';
import { eq, and, isNull, gt } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { authTokens, users } from '@/db/schema';
import { sha256Hex } from '@/lib/crypto';
import { hashPassword, logAudit } from '@/lib/auth';

const schema = z.object({
  token: z.string().min(10, 'Token inválido.'),
  password: z.string().min(8, 'A nova senha precisa ter pelo menos 8 caracteres.'),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }, { status: 400 });
    }

    const db = await getDb();
    const now = new Date();
    const [tokenRow] = await db
      .select()
      .from(authTokens)
      .where(
        and(
          eq(authTokens.type, 'password_reset'),
          eq(authTokens.tokenHash, sha256Hex(parsed.data.token)),
          isNull(authTokens.usedAt),
          gt(authTokens.expiresAt, now)
        )
      )
      .limit(1);

    if (!tokenRow) {
      return NextResponse.json({ error: 'Link expirado ou já utilizado. Solicite um novo.' }, { status: 400 });
    }

    await db
      .update(users)
      .set({ passwordHash: hashPassword(parsed.data.password), updatedAt: now })
      .where(eq(users.id, tokenRow.userId));

    await db
      .update(authTokens)
      .set({ usedAt: now })
      .where(eq(authTokens.id, tokenRow.id));

    await logAudit({
      userId: tokenRow.userId,
      action: 'PASSWORD_RESET',
      entity: 'user',
      entityId: tokenRow.userId,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Erro em /api/auth/reset-password:', err);
    return NextResponse.json({ error: 'Erro interno ao redefinir senha.' }, { status: 500 });
  }
}
