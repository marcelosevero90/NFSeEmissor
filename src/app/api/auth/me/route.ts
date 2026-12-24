import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth';

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }
  return NextResponse.json({
    user: ctx.user,
    companies: ctx.companies,
    activeCompany: {
      ...ctx.activeCompany,
      certificadoPfxEnc: undefined,
      certificadoSenhaEnc: undefined,
      temCertificado: Boolean(ctx.activeCompany.certificadoPfxEnc),
    },
    activeRole: ctx.activeRole,
    subscription: ctx.subscription,
    trialDaysRemaining: ctx.trialDaysRemaining,
    isSubscriptionExpired: ctx.isSubscriptionExpired,
    usageThisMonth: ctx.usageThisMonth,
    competencia: ctx.competencia,
  });
}
