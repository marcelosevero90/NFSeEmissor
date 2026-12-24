import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { payments, subscriptions, plans } from '@/db/schema';
import { requireSuperAdmin, logAudit } from '@/lib/auth';

const schema = z.object({
  status: z.enum(['paid', 'pending', 'overdue', 'refunded']),
  activateSubscription: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito ao administrador.' }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Status inválido.' }, { status: 400 });
  }

  const db = await getDb();
  const [pay] = await db.select().from(payments).where(eq(payments.id, id)).limit(1);
  if (!pay) {
    return NextResponse.json({ error: 'Pagamento não encontrado.' }, { status: 404 });
  }

  const now = new Date();
  await db
    .update(payments)
    .set({
      status: parsed.data.status,
      paidAt: parsed.data.status === 'paid' ? pay.paidAt ?? now : pay.paidAt,
    })
    .where(eq(payments.id, id));

  if (parsed.data.status === 'paid' && parsed.data.activateSubscription && pay.subscriptionId) {
    const [plan] = await db.select().from(plans).where(eq(plans.id, pay.planId)).limit(1);
    await db
      .update(subscriptions)
      .set({
        status: 'active',
        monthlyLimit: plan?.monthlyLimit ?? undefined,
        currentPeriodEnd: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
        updatedAt: now,
      })
      .where(eq(subscriptions.id, pay.subscriptionId));
  }

  await logAudit({
    companyId: pay.companyId,
    userId: ctx.user.id,
    action: 'ADMIN_UPDATE_PAYMENT',
    entity: 'payment',
    entityId: id,
    metadata: { status: parsed.data.status },
  });

  return NextResponse.json({ ok: true });
}
