import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { plans } from '@/db/schema';
import { SEED_PLANS } from '@/db/seed';
import { getAuthContext } from '@/lib/auth';
import { canAccessTestPlan, TEST_PLAN_ID } from '@/lib/billing/test-plan';
import { checkTrialEligibility } from '@/lib/billing/trial-eligibility';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ctx = await getAuthContext().catch(() => null);
  const allowTestPlan = canAccessTestPlan(ctx?.user.email);

  try {
    const db = await getDb();
    const publicRows = await db
      .select()
      .from(plans)
      .where(eq(plans.active, true))
      .orderBy(asc(plans.sortOrder));

    const list =
      publicRows.length > 0
        ? publicRows
        : SEED_PLANS.filter((p) => p.active);

    const mapped = list.map((p) => ({
      ...p,
      osAgendaAddonCents: p.osAgendaAddonCents ?? 0,
      isTestOnly: false,
      features: JSON.parse(p.featuresJson) as string[],
    }));

    if (allowTestPlan) {
      const [testRow] = await db
        .select()
        .from(plans)
        .where(eq(plans.id, TEST_PLAN_ID))
        .limit(1);
      const testPlan = testRow ?? SEED_PLANS.find((p) => p.id === TEST_PLAN_ID);
      if (testPlan) {
        mapped.unshift({
          ...testPlan,
          osAgendaAddonCents: testPlan.osAgendaAddonCents ?? 0,
          isTestOnly: true,
          features: JSON.parse(testPlan.featuresJson) as string[],
        });
      }
    }

    const currentSubscription = ctx?.subscription
      ? {
          planId: ctx.subscription.planId,
          planName: ctx.subscription.planName,
          status: ctx.subscription.status,
          monthlyLimit: ctx.subscription.monthlyLimit,
          includeOsAgenda: Boolean(ctx.subscription.includeOsAgenda || ctx.subscription.status === 'trial'),
          priceCents: ctx.subscription.priceCents,
          currentPeriodEnd: new Date(ctx.subscription.currentPeriodEnd).toISOString(),
          isExpired: ctx.isSubscriptionExpired,
          trialDaysRemaining: ctx.trialDaysRemaining,
        }
      : null;

    let hasUsedTrial = ctx?.hasUsedTrial ?? false;
    if (ctx && !hasUsedTrial) {
      const eligibility = await checkTrialEligibility({
        userId: ctx.user.id,
        cnpj: ctx.activeCompany.cnpj,
      }).catch(() => ({ eligible: true as const }));
      if (!eligibility.eligible) {
        hasUsedTrial = true;
      }
    }

    return NextResponse.json({
      plans: mapped,
      mercadopagoConfigured: Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()),
      hasUsedTrial,
      currentSubscription,
      activeCompany: ctx
        ? {
            razaoSocial: ctx.activeCompany.razaoSocial,
            cidade: ctx.activeCompany.cidade,
            uf: ctx.activeCompany.uf,
            codIbge: ctx.activeCompany.codIbge,
          }
        : null,
    });
  } catch (err) {
    console.error('Aviso: usando SEED_PLANS em /api/billing/plans:', err);
    const fallbackList = SEED_PLANS.filter(
      (p) => p.active || (allowTestPlan && p.id === TEST_PLAN_ID)
    );
    const currentSubscription = ctx?.subscription
      ? {
          planId: ctx.subscription.planId,
          planName: ctx.subscription.planName,
          status: ctx.subscription.status,
          monthlyLimit: ctx.subscription.monthlyLimit,
          includeOsAgenda: Boolean(ctx.subscription.includeOsAgenda || ctx.subscription.status === 'trial'),
          priceCents: ctx.subscription.priceCents,
          currentPeriodEnd: new Date(ctx.subscription.currentPeriodEnd).toISOString(),
          isExpired: ctx.isSubscriptionExpired,
          trialDaysRemaining: ctx.trialDaysRemaining,
        }
      : null;
    return NextResponse.json({
      plans: fallbackList.map((p) => ({
        ...p,
        osAgendaAddonCents: p.osAgendaAddonCents ?? 0,
        isTestOnly: p.id === TEST_PLAN_ID,
        features: JSON.parse(p.featuresJson) as string[],
      })),
      mercadopagoConfigured: Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()),
      hasUsedTrial: ctx?.hasUsedTrial ?? false,
      currentSubscription,
      activeCompany: ctx
        ? {
            razaoSocial: ctx.activeCompany.razaoSocial,
            cidade: ctx.activeCompany.cidade,
            uf: ctx.activeCompany.uf,
            codIbge: ctx.activeCompany.codIbge,
          }
        : null,
      fallback: true,
    });
  }
}
