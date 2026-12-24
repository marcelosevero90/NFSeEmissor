import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { authTokens } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { newId, randomSixDigitCode, randomToken, sha256Hex } from '@/lib/crypto';
import { sendEmail, buildVerificationEmailHtml } from '@/lib/notifications/email';

export async function POST(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const db = await getDb();
  const code = randomSixDigitCode();
  const rawToken = randomToken(24);
  await db.insert(authTokens).values({
    id: newId('tok'),
    userId: ctx.user.id,
    type: 'email_verify',
    tokenHash: sha256Hex(rawToken),
    code,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, '') ||
    req.headers.get('origin')?.replace(/\/$/, '') ||
    'http://localhost:3010';
  const verifyUrl = `${baseUrl}/verificar-email?token=${encodeURIComponent(rawToken)}`;

  const emailRes = await sendEmail({
    to: ctx.user.email,
    subject: 'NotaClara — Novo código de confirmação',
    html: buildVerificationEmailHtml(ctx.user.name, code, verifyUrl),
    text: `Seu código NotaClara: ${code}. Link: ${verifyUrl}`,
    devHint: `Código: ${code} | Link: ${verifyUrl}`,
  });

  return NextResponse.json({
    ok: true,
    emailProvider: emailRes.provider,
    devCode: emailRes.provider === 'dev_log' ? code : undefined,
  });
}
