import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { plans } from '@/db/schema';
import { SEED_PLANS } from '@/db/seed';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = await getDb();
    const rows = await db
      .select()
      .from(plans)
      .where(eq(plans.active, true))
      .orderBy(asc(plans.sortOrder));

    const list = rows.length > 0 ? rows : SEED_PLANS;
    return NextResponse.json({
      plans: list.map((p) => ({
        ...p,
        features: JSON.parse(p.featuresJson) as string[],
      })),
      mercadopagoConfigured: Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()),
    });
  } catch (err) {
    console.error('Aviso: usando SEED_PLANS em /api/billing/plans:', err);
    return NextResponse.json({
      plans: SEED_PLANS.map((p) => ({
        ...p,
        features: JSON.parse(p.featuresJson) as string[],
      })),
      mercadopagoConfigured: Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()),
      fallback: true,
    });
  }
}
