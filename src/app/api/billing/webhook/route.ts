import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { subscriptions, payments, plans } from '@/db/schema';
import { fetchMercadoPagoPreapproval } from '@/lib/billing/mercadopago';
import { logAudit } from '@/lib/auth';
import { newId } from '@/lib/crypto';

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      type?: string;
      action?: string;
      data?: { id?: string };
    };

    const preapprovalId = body.data?.id;
    if (!preapprovalId) {
      return NextResponse.json({ received: true });
    }

    const mpSub = await fetchMercadoPagoPreapproval(String(preapprovalId));
    if (!mpSub) {
      return NextResponse.json({ received: true });
    }

    const statusMap: Record<string, string> = {
      authorized: 'active',
      pending: 'pending',
      paused: 'past_due',
      cancelled: 'cancelled',
    };
    const nextStatus = statusMap[mpSub.status] ?? 'pending';

    const db = await getDb();
    const now = new Date();
    const [sub] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.externalId, mpSub.id))
      .limit(1);

    await db
      .update(subscriptions)
      .set({
        status: nextStatus,
        currentPeriodEnd:
          nextStatus === 'active'
            ? new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
            : undefined,
        updatedAt: now,
      })
      .where(eq(subscriptions.externalId, mpSub.id));

    if (nextStatus === 'active' && sub) {
      const existingPayments = await db
        .select()
        .from(payments)
        .where(eq(payments.externalId, mpSub.id))
        .limit(1);
      if (existingPayments.length > 0 && existingPayments[0].status !== 'paid') {
        await db
          .update(payments)
          .set({ status: 'paid', paidAt: now })
          .where(eq(payments.id, existingPayments[0].id));
      } else if (existingPayments.length === 0) {
        const [plan] = await db.select().from(plans).where(eq(plans.id, sub.planId)).limit(1);
        await db.insert(payments).values({
          id: newId('pay'),
          companyId: sub.companyId,
          subscriptionId: sub.id,
          planId: sub.planId,
          amountCents: plan?.priceCents ?? 0,
          status: 'paid',
          provider: 'mercadopago',
          externalId: mpSub.id,
          dueDate: now,
          paidAt: now,
          notes: 'Confirmado via Webhook Mercado Pago',
        });
      }
    }

    await logAudit({
      action: 'MERCADOPAGO_WEBHOOK',
      entity: 'subscription',
      entityId: mpSub.id,
      metadata: { mpStatus: mpSub.status, mapped: nextStatus },
    });

    return NextResponse.json({ ok: true, status: nextStatus });
  } catch (err) {
    console.error('Erro em POST /api/billing/webhook:', err);
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
