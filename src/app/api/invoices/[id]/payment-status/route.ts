import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { invoices } from '@/db/schema';
import { getAuthContext, logAudit, requireActiveSubscription } from '@/lib/auth';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;

  const { id } = await context.params;
  const body = (await req.json().catch(() => ({}))) as { paid?: boolean };
  const paid = Boolean(body.paid);

  const db = await getDb();
  const [inv] = await db
    .select({ id: invoices.id, status: invoices.status })
    .from(invoices)
    .where(and(eq(invoices.id, id), eq(invoices.companyId, ctx.activeCompany.id)))
    .limit(1);

  if (!inv) return NextResponse.json({ error: 'Nota não encontrada.' }, { status: 404 });
  if (inv.status === 'cancelada') {
    return NextResponse.json({ error: 'Não é possível marcar uma nota cancelada como paga.' }, { status: 400 });
  }

  const pagoEm = paid ? new Date() : null;
  await db
    .update(invoices)
    .set({ pagoEm })
    .where(eq(invoices.id, inv.id));

  await logAudit({
    companyId: ctx.activeCompany.id,
    userId: ctx.user.id,
    action: paid ? 'MARK_INVOICE_PAID' : 'UNMARK_INVOICE_PAID',
    entity: 'invoice',
    entityId: inv.id,
  });

  return NextResponse.json({ ok: true, pagoEm: pagoEm ? pagoEm.toISOString() : null });
}
