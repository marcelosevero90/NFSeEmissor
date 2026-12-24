import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { users, authTokens } from '@/db/schema';
import { newId, randomToken, sha256Hex } from '@/lib/crypto';
import { sendEmail, buildResetPasswordEmailHtml } from '@/lib/notifications/email';

const schema = z.object({
  email: z.string().trim().toLowerCase().email('Informe um e-mail válido.'),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'E-mail inválido.' }, { status: 400 });
    }

    const db = await getDb();
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, parsed.data.email))
      .limit(1);

    let devResetUrl: string | undefined;
    if (user) {
      const rawToken = randomToken(24);
      await db.insert(authTokens).values({
        id: newId('tok'),
        userId: user.id,
        type: 'password_reset',
        tokenHash: sha256Hex(rawToken),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      });

      const baseUrl =
        process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, '') ||
        req.headers.get('origin')?.replace(/\/$/, '') ||
        'http://localhost:3010';
      const resetUrl = `${baseUrl}/redefinir-senha?token=${encodeURIComponent(rawToken)}`;

      const emailRes = await sendEmail({
        to: user.email,
        subject: 'NotaClara — Recuperação de senha',
        html: buildResetPasswordEmailHtml(user.name, resetUrl),
        text: `Para redefinir sua senha NotaClara, acesse: ${resetUrl}`,
        devHint: resetUrl,
      });

      if (emailRes.provider === 'dev_log') {
        devResetUrl = resetUrl;
      }
    }

    // Sempre responde ok para não vazar se o e-mail existe (boa prática LGPD/segurança)
    return NextResponse.json({
      ok: true,
      message: 'Se este e-mail estiver cadastrado, enviamos um link de redefinição.',
      devResetUrl,
    });
  } catch (err) {
    console.error('Erro em /api/auth/forgot-password:', err);
    return NextResponse.json({ error: 'Erro interno ao processar pedido.' }, { status: 500 });
  }
}
