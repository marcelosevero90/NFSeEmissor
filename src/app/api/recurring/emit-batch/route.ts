import { NextResponse } from 'next/server';
import { eq, and, inArray } from 'drizzle-orm';
import { getDb } from '@/db';
import { recurringInvoices } from '@/db/schema';
import { getAuthContext, requireActiveSubscription } from '@/lib/auth';
import { issueCompanyInvoice, IssueInvoiceError } from '@/lib/fiscal/issue-invoice';

const MONTHS_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function applyTokens(text: string, competencia: string): string {
  const [yr, mo] = competencia.split('-');
  const monthLabel = `${MONTHS_PT[Math.max(0, Math.min(11, Number(mo) - 1))]}/${yr}`;
  return text
    .replace(/\{MES\}/gi, monthLabel)
    .replace(/\{COMPETENCIA\}/gi, competencia);
}

export async function POST(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;

  const body = (await req.json().catch(() => ({}))) as { ids?: string[] };
  const competencia = ctx.competencia;
  const db = await getDb();

  const conditions = [
    eq(recurringInvoices.companyId, ctx.activeCompany.id),
    eq(recurringInvoices.ativo, true),
  ];
  if (Array.isArray(body.ids) && body.ids.length > 0) {
    conditions.push(inArray(recurringInvoices.id, body.ids));
  }

  const allRows = await db
    .select()
    .from(recurringInvoices)
    .where(and(...conditions));

  // Quando ids não é passado explicitamente, emite apenas as pendentes desta competência
  const targets =
    Array.isArray(body.ids) && body.ids.length > 0
      ? allRows
      : allRows.filter((r) => r.ultimaCompetenciaEmitida !== competencia);

  if (targets.length === 0) {
    return NextResponse.json(
      { error: 'Nenhuma nota recorrente pendente para emissão nesta competência.' },
      { status: 400 }
    );
  }

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, '') ||
    req.headers.get('origin')?.replace(/\/$/, '') ||
    'http://localhost:3010';

  const results: Array<{
    id: string;
    titulo: string;
    ok: boolean;
    numero?: number;
    publicUrl?: string;
    error?: string;
  }> = [];

  for (const item of targets) {
    try {
      const emitted = await issueCompanyInvoice({
        company: ctx.activeCompany,
        userId: ctx.user.id,
        monthlyLimit: ctx.subscription!.monthlyLimit,
        baseUrl,
        data: {
          customerId: item.customerId,
          servicePresetId: item.servicePresetId,
          codigoLc116: item.codigoLc116,
          codigoNbs: item.codigoNbs,
          discriminacao: applyTokens(item.discriminacao, competencia),
          informacoesComplementares: item.informacoesComplementares
            ? applyTokens(item.informacoesComplementares, competencia)
            : null,
          valorServicos: item.valorServicos,
          aliquotaIss: item.aliquotaIss,
          issRetido: item.issRetido,
          aliquotaIr: item.aliquotaIr,
          aliquotaPis: item.aliquotaPis,
          aliquotaCofins: item.aliquotaCofins,
          aliquotaCsll: item.aliquotaCsll,
          aliquotaInss: item.aliquotaInss,
          competencia,
          incluirPix: item.incluirPix,
          enviarEmail: item.enviarEmail,
          enviarWhatsapp: item.enviarWhatsapp,
        },
      });

      await db
        .update(recurringInvoices)
        .set({ ultimaCompetenciaEmitida: competencia, updatedAt: new Date() })
        .where(eq(recurringInvoices.id, item.id));

      results.push({
        id: item.id,
        titulo: item.titulo,
        ok: true,
        numero: emitted.numero,
        publicUrl: emitted.publicUrl,
      });
    } catch (err) {
      results.push({
        id: item.id,
        titulo: item.titulo,
        ok: false,
        error:
          err instanceof IssueInvoiceError || err instanceof Error
            ? err.message
            : 'Erro ao emitir nota.',
      });
    }
  }

  const emittedCount = results.filter((r) => r.ok).length;
  const failedCount = results.length - emittedCount;

  return NextResponse.json({
    ok: failedCount === 0,
    competencia,
    emittedCount,
    failedCount,
    results,
  });
}
