import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { subscriptions } from '@/db/schema';
import { getAuthContext, logAudit } from '@/lib/auth';
import { newId } from '@/lib/crypto';

export async function POST() {
  const ctx = await getAuthContext();
  if (!ctx) {
    return NextResponse.json(
      { error: 'Faça login ou crie sua conta para ativar os 7 dias grátis.' },
      { status: 401 }
    );
  }

  const db = await getDb();
  const existingSubs = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.companyId, ctx.activeCompany.id));

  const alreadyUsedTrial = existingSubs.some((s) => s.status === 'trial');
  if (alreadyUsedTrial) {
    if (ctx.subscription?.status === 'trial' && !ctx.isSubscriptionExpired) {
      return NextResponse.json({
        ok: true,
        alreadyActive: true,
        redirectUrl: '/app',
      });
    }
    return NextResponse.json(
      { error: 'Esta empresa já utilizou o período de 7 dias grátis. Escolha um plano para continuar.' },
      { status: 409 }
    );
  }

  const now = new Date();
  const trialEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const id = newId('sub');

  await db.insert(subscriptions).values({
    id,
    companyId: ctx.activeCompany.id,
    planId: 'start',
    status: 'trial',
    provider: 'sandbox',
    monthlyLimit: 5,
    currentPeriodStart: now,
    currentPeriodEnd: trialEnd,
  });

  await logAudit({
    companyId: ctx.activeCompany.id,
    userId: ctx.user.id,
    action: 'ACTIVATE_TRIAL_7_DAYS',
    entity: 'subscription',
    entityId: id,
    metadata: { trialEnd: trialEnd.toISOString(), monthlyLimit: 5 },
  });

  return NextResponse.json({
    ok: true,
    status: 'trial',
    trialEnd: trialEnd.toISOString(),
    redirectUrl: '/app',
  });
}
