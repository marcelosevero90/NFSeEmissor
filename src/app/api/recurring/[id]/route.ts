import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { recurringInvoices, customers } from '@/db/schema';
import { getAuthContext, logAudit, requireActiveSubscription } from '@/lib/auth';
import { recurringInvoiceSchema } from '@/lib/validators';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;

  const { id } = await context.params;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const db = await getDb();

  // Atalho rápido apenas para pausar/reativar
  if (Object.keys(body).length === 1 && 'ativo' in body) {
    const [updated] = await db
      .update(recurringInvoices)
      .set({ ativo: Boolean(body.ativo), updatedAt: new Date() })
      .where(and(eq(recurringInvoices.id, id), eq(recurringInvoices.companyId, ctx.activeCompany.id)))
      .returning();
    if (!updated) return NextResponse.json({ error: 'Recorrência não encontrada.' }, { status: 404 });
    return NextResponse.json({ ok: true, item: updated });
  }

  const parsed = recurringInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const [cust] = await db
    .select({ id: customers.id, nome: customers.nome, documento: customers.documento })
    .from(customers)
    .where(and(eq(customers.id, d.customerId), eq(customers.companyId, ctx.activeCompany.id)))
    .limit(1);

  if (!cust) {
    return NextResponse.json({ error: 'Cliente não encontrado.' }, { status: 404 });
  }

  const [updated] = await db
    .update(recurringInvoices)
    .set({
      customerId: d.customerId,
      servicePresetId: d.servicePresetId || null,
      titulo: d.titulo,
      diaEmissao: d.diaEmissao,
      codigoLc116: d.codigoLc116,
      codigoNbs: d.codigoNbs || null,
      discriminacao: d.discriminacao,
      informacoesComplementares: d.informacoesComplementares || null,
      valorServicos: d.valorServicos,
      aliquotaIss: d.aliquotaIss,
      issRetido: d.issRetido,
      aliquotaIr: d.aliquotaIr,
      aliquotaPis: d.aliquotaPis,
      aliquotaCofins: d.aliquotaCofins,
      aliquotaCsll: d.aliquotaCsll,
      aliquotaInss: d.aliquotaInss,
      incluirPix: d.incluirPix,
      enviarEmail: d.enviarEmail,
      enviarWhatsapp: d.enviarWhatsapp,
      ativo: d.ativo,
      updatedAt: new Date(),
    })
    .where(and(eq(recurringInvoices.id, id), eq(recurringInvoices.companyId, ctx.activeCompany.id)))
    .returning();

  if (!updated) return NextResponse.json({ error: 'Recorrência não encontrada.' }, { status: 404 });

  await logAudit({
    companyId: ctx.activeCompany.id,
    userId: ctx.user.id,
    action: 'UPDATE_RECURRING_INVOICE',
    entity: 'recurring_invoice',
    entityId: id,
  });

  return NextResponse.json({
    ok: true,
    item: {
      ...updated,
      customerName: cust.nome,
      customerDoc: cust.documento,
    },
  });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;

  const { id } = await context.params;
  const db = await getDb();
  await db
    .delete(recurringInvoices)
    .where(and(eq(recurringInvoices.id, id), eq(recurringInvoices.companyId, ctx.activeCompany.id)));

  await logAudit({
    companyId: ctx.activeCompany.id,
    userId: ctx.user.id,
    action: 'DELETE_RECURRING_INVOICE',
    entity: 'recurring_invoice',
    entityId: id,
  });

  return NextResponse.json({ ok: true });
}
