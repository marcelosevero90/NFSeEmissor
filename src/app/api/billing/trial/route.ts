import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { subscriptions } from '@/db/schema';
import { getAuthContext, logAudit } from '@/lib/auth';
import { checkTrialEligibility } from '@/lib/billing/trial-eligibility';
import { newId } from '@/lib/crypto';

export async function POST() {
  const ctx = await getAuthContext();
  if (!ctx) {
    return NextResponse.json(
      { error: 'Faça login ou crie sua conta para ativar os 7 dias grátis.' },
      { status: 401 }
    );
  }

  if (ctx.subscription?.status === 'trial' && !ctx.isSubscriptionExpired) {
    return NextResponse.json({
      ok: true,
      alreadyActive: true,
      redirectUrl: '/app',
    });
  }

  const trialCheck = await checkTrialEligibility({
    userId: ctx.user.id,
    cnpj: ctx.activeCompany.cnpj,
  });

  if (!trialCheck.eligible) {
    return NextResponse.json({ error: trialCheck.message }, { status: 409 });
  }

  const db = await getDb();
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
    includeOsAgenda: true,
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
