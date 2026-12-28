import { NextResponse } from 'next/server';
import { eq, and, desc } from 'drizzle-orm';
import { getDb } from '@/db';
import { invoices, serviceOrders, appointments } from '@/db/schema';
import { getAuthContext, requireActiveSubscription } from '@/lib/auth';
import { emitInvoiceSchema } from '@/lib/validators';
import { issueCompanyInvoice, IssueInvoiceError } from '@/lib/fiscal/issue-invoice';

function getAppUrl(req: Request): string {
  const envUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (envUrl) return envUrl.replace(/\/$/, '');
  const origin = req.headers.get('origin');
  if (origin) return origin.replace(/\/$/, '');
  return 'http://localhost:3010';
}

export async function GET(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const comp = searchParams.get('competencia');
  const q = (searchParams.get('q') ?? '').trim().toLowerCase();

  const db = await getDb();
  const rows = await db
    .select({
      id: invoices.id,
      numero: invoices.numero,
      serie: invoices.serie,
      chaveAcesso: invoices.chaveAcesso,
      codigoVerificacao: invoices.codigoVerificacao,
      competencia: invoices.competencia,
      status: invoices.status,
      ambiente: invoices.ambiente,
      provedorFiscal: invoices.provedorFiscal,
      customerId: invoices.customerId,
      tomadorNome: invoices.tomadorNome,
      tomadorDocumento: invoices.tomadorDocumento,
      tomadorEmail: invoices.tomadorEmail,
      tomadorWhatsapp: invoices.tomadorWhatsapp,
      codigoLc116: invoices.codigoLc116,
      codigoNbs: invoices.codigoNbs,
      discriminacao: invoices.discriminacao,
      informacoesComplementares: invoices.informacoesComplementares,
      valorServicos: invoices.valorServicos,
      aliquotaIss: invoices.aliquotaIss,
      valorIss: invoices.valorIss,
      issRetido: invoices.issRetido,
      valorLiquido: invoices.valorLiquido,
      xmlStorageProvider: invoices.xmlStorageProvider,
      publicToken: invoices.publicToken,
      pixPayload: invoices.pixPayload,
      pagoEm: invoices.pagoEm,
      whatsappEnviadoEm: invoices.whatsappEnviadoEm,
      emailEnviadoEm: invoices.emailEnviadoEm,
      emitidoEm: invoices.emitidoEm,
      canceladoEm: invoices.canceladoEm,
      motivoCancelamento: invoices.motivoCancelamento,
    })
    .from(invoices)
    .where(
      comp
        ? and(eq(invoices.companyId, ctx.activeCompany.id), eq(invoices.competencia, comp))
        : eq(invoices.companyId, ctx.activeCompany.id)
    )
    .orderBy(desc(invoices.numero));

  const filtered = q
    ? rows.filter(
        (r) =>
          String(r.numero).includes(q) ||
          r.tomadorNome.toLowerCase().includes(q) ||
          r.tomadorDocumento.includes(q.replace(/\D/g, '') || q) ||
          r.discriminacao.toLowerCase().includes(q)
      )
    : rows;

  return NextResponse.json({ invoices: filtered });
}

export async function POST(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    const blocked = requireActiveSubscription(ctx);
    if (blocked) return blocked;

    const body = await req.json();
    const parsed = emitInvoiceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Dados da nota inválidos.' },
        { status: 400 }
      );
    }

    const invoice = await issueCompanyInvoice({
      company: ctx.activeCompany,
      userId: ctx.user.id,
      monthlyLimit: ctx.subscription!.monthlyLimit,
      baseUrl: getAppUrl(req),
      data: parsed.data,
    });

    const now = new Date();
    if (parsed.data.serviceOrderId) {
      await dbOrFallbackUpdateOs(parsed.data.serviceOrderId, ctx.activeCompany.id, invoice.id, now);
    }
    if (parsed.data.appointmentId) {
      await dbOrFallbackUpdateApt(parsed.data.appointmentId, ctx.activeCompany.id, invoice.id, now);
    }

    return NextResponse.json({ ok: true, invoice }, { status: 201 });
  } catch (err) {
    if (err instanceof IssueInvoiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error('Erro em POST /api/invoices:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao emitir NFS-e.' },
      { status: 500 }
    );
  }
}

async function dbOrFallbackUpdateOs(osId: string, companyId: string, invoiceId: string, now: Date) {
  try {
    const db = await getDb();
    await db
      .update(serviceOrders)
      .set({ status: 'faturada', invoiceId, concluidaEm: now, updatedAt: now })
      .where(and(eq(serviceOrders.id, osId), eq(serviceOrders.companyId, companyId)));
  } catch (err) {
    console.error('Aviso ao vincular NFS-e na OS:', err);
  }
}

async function dbOrFallbackUpdateApt(aptId: string, companyId: string, invoiceId: string, now: Date) {
  try {
    const db = await getDb();
    const [apt] = await db
      .select({ serviceOrderId: appointments.serviceOrderId })
      .from(appointments)
      .where(and(eq(appointments.id, aptId), eq(appointments.companyId, companyId)))
      .limit(1);
    await db
      .update(appointments)
      .set({ status: 'concluido', invoiceId, updatedAt: now })
      .where(and(eq(appointments.id, aptId), eq(appointments.companyId, companyId)));
    if (apt?.serviceOrderId) {
      await db
        .update(serviceOrders)
        .set({ status: 'faturada', invoiceId, concluidaEm: now, updatedAt: now })
        .where(
          and(eq(serviceOrders.id, apt.serviceOrderId), eq(serviceOrders.companyId, companyId))
        );
    }
  } catch (err) {
    console.error('Aviso ao vincular NFS-e no agendamento:', err);
  }
}
