import { NextResponse } from 'next/server';
import { eq, desc } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { payments, plans, subscriptions, companies } from '@/db/schema';
import { requireSuperAdmin, logAudit } from '@/lib/auth';
import { newId } from '@/lib/crypto';

const schema = z.object({
  companyId: z.string().min(1),
  planId: z.enum(['start', 'pro', 'business', 'corporativo', 'teste_1_real']),
  amountCents: z.coerce.number().int().min(100, 'Informe um valor válido.'),
  status: z.enum(['paid', 'pending', 'overdue', 'refunded']).default('paid'),
  provider: z.enum(['pix_manual', 'mercadopago', 'boleto', 'sandbox']).default('pix_manual'),
  notes: z.string().max(300).optional(),
  activateSubscription: z.boolean().default(true),
});

export async function POST(req: Request) {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito ao administrador.' }, { status: 403 });
  }

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados de pagamento inválidos.' },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = await getDb();
  const [company] = await db.select().from(companies).where(eq(companies.id, d.companyId)).limit(1);
  if (!company) {
    return NextResponse.json({ error: 'Empresa não encontrada.' }, { status: 404 });
  }
  const [plan] = await db.select().from(plans).where(eq(plans.id, d.planId)).limit(1);
  if (!plan) {
    return NextResponse.json({ error: 'Plano não encontrado.' }, { status: 404 });
  }

  const now = new Date();
  const [latestSub] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.companyId, d.companyId))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1);

  let subscriptionId = latestSub?.id ?? null;

  if (d.activateSubscription && d.status === 'paid') {
    const nextEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    if (latestSub) {
      await db
        .update(subscriptions)
        .set({
          planId: plan.id,
          status: 'active',
          provider: d.provider,
          monthlyLimit: plan.monthlyLimit,
          currentPeriodStart: now,
          currentPeriodEnd: nextEnd,
          updatedAt: now,
        })
        .where(eq(subscriptions.id, latestSub.id));
    } else {
      subscriptionId = newId('sub');
      await db.insert(subscriptions).values({
        id: subscriptionId,
        companyId: d.companyId,
        planId: plan.id,
        status: 'active',
        provider: d.provider,
        monthlyLimit: plan.monthlyLimit,
        currentPeriodStart: now,
        currentPeriodEnd: nextEnd,
      });
    }
  }

  const payId = newId('pay');
  await db.insert(payments).values({
    id: payId,
    companyId: d.companyId,
    subscriptionId,
    planId: plan.id,
    amountCents: d.amountCents,
    status: d.status,
    provider: d.provider,
    dueDate: now,
    paidAt: d.status === 'paid' ? now : null,
    notes: d.notes || null,
  });

  await logAudit({
    companyId: d.companyId,
    userId: ctx.user.id,
    action: 'ADMIN_CREATE_PAYMENT',
    entity: 'payment',
    entityId: payId,
    metadata: { amountCents: d.amountCents, status: d.status, provider: d.provider },
  });

  return NextResponse.json({ ok: true, id: payId }, { status: 201 });
}
