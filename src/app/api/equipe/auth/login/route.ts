import { NextResponse } from 'next/server';
import { eq, and, desc } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { staffMembers, companies, subscriptions } from '@/db/schema';
import { verifyPassword, createStaffSessionCookie } from '@/lib/auth';

const loginSchema = z.object({
  email: z.string().trim().email('Informe um e-mail válido.'),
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

    const email = parsed.data.email.toLowerCase();
    const db = await getDb();
    const rows = await db
      .select()
      .from(staffMembers)
      .where(and(eq(staffMembers.email, email), eq(staffMembers.portalEnabled, true)));

    const match = rows.find(
      (r) => r.passwordHash && verifyPassword(parsed.data.password, r.passwordHash)
    );

    if (!match) {
      return NextResponse.json(
        { error: 'E-mail ou senha inválidos, ou acesso ainda não liberado pela empresa.' },
        { status: 401 }
      );
    }

    if (!match.ativo) {
      return NextResponse.json(
        { error: 'Seu acesso foi desativado pelo administrador da empresa.' },
        { status: 403 }
      );
    }

    const [company] = await db
      .select()
      .from(companies)
      .where(eq(companies.id, match.companyId))
      .limit(1);

    if (!company || company.blockedAt) {
      return NextResponse.json(
        { error: 'A empresa vinculada está temporariamente indisponível.' },
        { status: 403 }
      );
    }

    const subRows = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.companyId, company.id))
      .orderBy(desc(subscriptions.createdAt))
      .limit(10);

    const now = Date.now();
    const hasActiveModule = subRows.some(
      (s) =>
        (s.status === 'active' || s.status === 'trial') &&
        new Date(s.currentPeriodEnd).getTime() > now &&
        (s.includeOsAgenda || s.status === 'trial')
    );

    if (!hasActiveModule) {
      return NextResponse.json(
        { error: 'O módulo de Agenda da empresa não está ativo no momento.' },
        { status: 402 }
      );
    }

    await createStaffSessionCookie({
      staffId: match.id,
      companyId: match.companyId,
      email: match.email!,
    });

    return NextResponse.json({
      ok: true,
      staff: {
        id: match.id,
        nome: match.nome,
        empresa: company.nomeFantasia || company.razaoSocial,
      },
    });
  } catch (err) {
    console.error('Erro em POST /api/equipe/auth/login:', err);
    return NextResponse.json({ error: 'Erro ao realizar login.' }, { status: 500 });
  }
}
