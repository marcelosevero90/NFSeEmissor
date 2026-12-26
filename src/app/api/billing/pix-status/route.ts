import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { subscriptions, payments } from '@/db/schema';
import { getAuthContext, logAudit } from '@/lib/auth';
import { fetchMercadoPagoPayment } from '@/lib/billing/mercadopago';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const subscriptionId = (searchParams.get('subscriptionId') ?? '').trim();
  if (!subscriptionId) {
    return NextResponse.json({ error: 'subscriptionId obrigatório.' }, { status: 400 });
  }

  const db = await getDb();
  const [sub] = await db
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.id, subscriptionId),
        eq(subscriptions.companyId, ctx.activeCompany.id)
      )
    )
    .limit(1);

  if (!sub) {
    return NextResponse.json({ error: 'Assinatura não encontrada.' }, { status: 404 });
  }

  if (sub.status === 'active') {
    return NextResponse.json({ status: 'active', paid: true });
  }

  if (sub.provider === 'mercadopago' && sub.externalId && sub.status === 'pending') {
    const mpPay = await fetchMercadoPagoPayment(sub.externalId).catch(() => null);
    if (mpPay && mpPay.status === 'approved') {
      const now = new Date();
      await db
        .update(subscriptions)
        .set({
          status: 'active',
          currentPeriodStart: now,
          currentPeriodEnd: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
          updatedAt: now,
        })
        .where(eq(subscriptions.id, sub.id));

      await db
        .update(payments)
        .set({
          status: 'paid',
          externalId: mpPay.id,
          paidAt: now,
          notes: `Mercado Pago Pix #${mpPay.id} — approved`,
        })
        .where(eq(payments.subscriptionId, sub.id));

      await logAudit({
        companyId: sub.companyId,
        userId: ctx.user.id,
        action: 'MERCADOPAGO_PIX_APPROVED',
        entity: 'payment',
        entityId: mpPay.id,
        metadata: { subscriptionId: sub.id, planId: sub.planId },
      });

      return NextResponse.json({ status: 'active', paid: true });
    }
    if (mpPay && ['rejected', 'cancelled', 'expired'].includes(mpPay.status)) {
      return NextResponse.json({ status: mpPay.status, paid: false, expired: true });
    }
  }

  return NextResponse.json({ status: sub.status, paid: false });
}
