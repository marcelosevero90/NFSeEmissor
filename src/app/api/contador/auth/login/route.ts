import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { accountants } from '@/db/schema';
import { verifyPassword, createAccountantSessionCookie, logAudit } from '@/lib/auth';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Informe um e-mail válido.'),
  password: z.string().min(1, 'Informe sua senha.'),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
        { status: 400 }
      );
    }

    const db = await getDb();
    const [accountant] = await db
      .select()
      .from(accountants)
      .where(eq(accountants.email, parsed.data.email))
      .limit(1);

    if (!accountant) {
      return NextResponse.json(
        {
          error:
            'Nenhuma conta de contador encontrada com este e-mail. Crie seu cadastro gratuito de contador abaixo (você pode usar o mesmo e-mail da sua conta de cliente).',
        },
        { status: 401 }
      );
    }

    if (!accountant.ativo) {
      return NextResponse.json(
        { error: 'Esta conta de contador está temporariamente inativa.' },
        { status: 403 }
      );
    }

    if (!accountant.passwordHash || !verifyPassword(parsed.data.password, accountant.passwordHash)) {
      return NextResponse.json({ error: 'E-mail ou senha incorretos.' }, { status: 401 });
    }

    await createAccountantSessionCookie({
      accountantId: accountant.id,
      email: accountant.email,
    });

    await logAudit({
      action: 'LOGIN_ACCOUNTANT',
      entity: 'accountant',
      entityId: accountant.id,
      metadata: { codigo: accountant.codigo },
    });

    return NextResponse.json({
      ok: true,
      codigo: accountant.codigo,
      redirectTo: '/contador',
    });
  } catch (err) {
    console.error('Erro em POST /api/contador/auth/login:', err);
    return NextResponse.json({ error: 'Erro interno ao autenticar.' }, { status: 500 });
  }
}
