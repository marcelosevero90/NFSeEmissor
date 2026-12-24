import { NextResponse } from 'next/server';
import { asc, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { plans } from '@/db/schema';

export async function GET() {
  const db = await getDb();
  const rows = await db
    .select()
    .from(plans)
    .where(eq(plans.active, true))
    .orderBy(asc(plans.sortOrder));

  return NextResponse.json({
    plans: rows.map((p) => ({
      ...p,
      features: JSON.parse(p.featuresJson) as string[],
    })),
    mercadopagoConfigured: Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim()),
  });
}
