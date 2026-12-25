import { NextResponse } from 'next/server';
import { eq, desc, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { recurringInvoices, customers } from '@/db/schema';
import { getAuthContext, logAudit, requireActiveSubscription } from '@/lib/auth';
import { newId } from '@/lib/crypto';
import { recurringInvoiceSchema } from '@/lib/validators';

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const db = await getDb();
  const rows = await db
    .select({
      recurring: recurringInvoices,
      customerName: customers.nome,
      customerDoc: customers.documento,
    })
    .from(recurringInvoices)
    .innerJoin(customers, eq(recurringInvoices.customerId, customers.id))
    .where(eq(recurringInvoices.companyId, ctx.activeCompany.id))
    .orderBy(desc(recurringInvoices.ativo), desc(recurringInvoices.createdAt));

  return NextResponse.json({
    items: rows.map((r) => ({
      ...r.recurring,
      customerName: r.customerName,
      customerDoc: r.customerDoc,
    })),
    competencia: ctx.competencia,
  });
}

export async function POST(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;

  const body = await req.json();
  const parsed = recurringInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = await getDb();
  const [cust] = await db
    .select({ id: customers.id, nome: customers.nome, documento: customers.documento })
    .from(customers)
    .where(and(eq(customers.id, d.customerId), eq(customers.companyId, ctx.activeCompany.id)))
    .limit(1);

  if (!cust) {
    return NextResponse.json({ error: 'Cliente não encontrado.' }, { status: 404 });
  }

  const id = newId('rec');
  const [created] = await db
    .insert(recurringInvoices)
    .values({
      id,
      companyId: ctx.activeCompany.id,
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
    })
    .returning();

  await logAudit({
    companyId: ctx.activeCompany.id,
    userId: ctx.user.id,
    action: 'CREATE_RECURRING_INVOICE',
    entity: 'recurring_invoice',
    entityId: id,
  });

  return NextResponse.json(
    {
      ok: true,
      item: {
        ...created,
        customerName: cust.nome,
        customerDoc: cust.documento,
      },
    },
    { status: 201 }
  );
}
