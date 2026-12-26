import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { users, companyMembers, accountants } from '@/db/schema';
import { verifyPassword, createSessionCookie, logAudit } from '@/lib/auth';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Informe um e-mail válido.'),
  password: z.string().min(1, 'Informe sua senha.'),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }, { status: 400 });
    }

    const db = await getDb();
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, parsed.data.email))
      .limit(1);

    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return NextResponse.json({ error: 'E-mail ou senha incorretos.' }, { status: 401 });
    }

    if (user.blockedAt) {
      return NextResponse.json(
        { error: 'Seu acesso está temporariamente bloqueado. Entre em contato com o suporte.' },
        { status: 403 }
      );
    }

    const [[membership], [accountant]] = await Promise.all([
      db
        .select()
        .from(companyMembers)
        .where(eq(companyMembers.userId, user.id))
        .limit(1),
      db
        .select({ id: accountants.id })
        .from(accountants)
        .where(eq(accountants.userId, user.id))
        .limit(1),
    ]);

    if (!membership && !accountant) {
      return NextResponse.json(
        { error: 'Nenhuma empresa ou escritório contábil vinculado a este usuário.' },
        { status: 403 }
      );
    }

    await createSessionCookie({
      userId: user.id,
      activeCompanyId: membership?.companyId ?? '',
      email: user.email,
    });

    await logAudit({
      companyId: membership?.companyId ?? null,
      userId: user.id,
      action: 'LOGIN',
      entity: 'user',
      entityId: user.id,
    });

    return NextResponse.json({
      ok: true,
      emailVerified: Boolean(user.emailVerifiedAt),
      isAccountant: Boolean(accountant),
      redirectTo: membership ? '/app' : '/contador',
    });
  } catch (err) {
    console.error('Erro em /api/auth/login:', err);
    return NextResponse.json({ error: 'Erro interno ao autenticar.' }, { status: 500 });
  }
}
