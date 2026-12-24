import { NextResponse } from 'next/server';
import { getAuthContext, createSessionCookie } from '@/lib/auth';

export async function POST(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const { companyId } = (await req.json()) as { companyId?: string };
  const target = ctx.companies.find((c) => c.id === companyId);
  if (!target) {
    return NextResponse.json({ error: 'Empresa não encontrada para este usuário.' }, { status: 404 });
  }

  await createSessionCookie({
    userId: ctx.user.id,
    activeCompanyId: target.id,
    email: ctx.user.email,
  });

  return NextResponse.json({ ok: true, activeCompanyId: target.id });
}
