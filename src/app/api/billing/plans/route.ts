import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { plans } from '@/db/schema';
import { SEED_PLANS } from '@/db/seed';
import { getAuthContext } from '@/lib/auth';
import { canAccessTestPlan, TEST_PLAN_ID } from '@/lib/billing/test-plan';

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
          isTestOnly: true,
          features: JSON.parse(testPlan.featuresJson) as string[],
        });
      }
    }

    return NextResponse.json({
      plans: mapped,
      mercadopagoConfigured: Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()),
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
    return NextResponse.json({
      plans: fallbackList.map((p) => ({
        ...p,
        isTestOnly: p.id === TEST_PLAN_ID,
        features: JSON.parse(p.featuresJson) as string[],
      })),
      mercadopagoConfigured: Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()),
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
