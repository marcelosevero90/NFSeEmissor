import { eq, desc, and } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { getDb } from '@/db';
import { invoices, recurringInvoices } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { DashboardClient } from '@/components/DashboardClient';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect('/login');

  const db = await getDb();
  const [rows, recRows] = await Promise.all([
    db
      .select({
        id: invoices.id,
        numero: invoices.numero,
        competencia: invoices.competencia,
        status: invoices.status,
        ambiente: invoices.ambiente,
        tomadorNome: invoices.tomadorNome,
        tomadorDocumento: invoices.tomadorDocumento,
        tomadorEmail: invoices.tomadorEmail,
        tomadorWhatsapp: invoices.tomadorWhatsapp,
        customerId: invoices.customerId,
        codigoLc116: invoices.codigoLc116,
        discriminacao: invoices.discriminacao,
        valorServicos: invoices.valorServicos,
        valorIss: invoices.valorIss,
        valorLiquido: invoices.valorLiquido,
        xmlStorageProvider: invoices.xmlStorageProvider,
        publicToken: invoices.publicToken,
        pixPayload: invoices.pixPayload,
        pagoEm: invoices.pagoEm,
        emitidoEm: invoices.emitidoEm,
      })
      .from(invoices)
      .where(eq(invoices.companyId, ctx.activeCompany.id))
      .orderBy(desc(invoices.numero))
      .limit(ctx.isReadOnly ? 500 : 100),
    ctx.isReadOnly
      ? Promise.resolve([])
      : db
          .select({
            id: recurringInvoices.id,
            ultimaCompetenciaEmitida: recurringInvoices.ultimaCompetenciaEmitida,
          })
          .from(recurringInvoices)
          .where(
            and(
              eq(recurringInvoices.companyId, ctx.activeCompany.id),
              eq(recurringInvoices.ativo, true)
            )
          ),
  ]);

  const monthRows = rows.filter((r) => r.competencia === ctx.competencia && r.status === 'autorizada');
  const faturamentoMes = monthRows.reduce((acc, r) => acc + r.valorServicos, 0);
  const issMes = monthRows.reduce((acc, r) => acc + r.valorIss, 0);
  const ticketMedio = monthRows.length > 0 ? faturamentoMes / monthRows.length : 0;

  // Termômetro anual (faturamento autorizado no ano corrente)
  const currentYear = ctx.competencia.slice(0, 4);
  const totalYear = rows
    .filter((r) => r.status === 'autorizada' && r.competencia.startsWith(`${currentYear}-`))
    .reduce((acc, r) => acc + r.valorServicos, 0);
  const regime = ctx.activeCompany.regimeTributario;
  const customLimit = ctx.activeCompany.limiteAnualCustom;
  const limitValue =
    customLimit && customLimit > 0
      ? customLimit
      : regime === 'mei'
      ? 81000
      : regime === 'simples_nacional'
      ? 180000
      : 360000;
  const limitLabel =
    customLimit && customLimit > 0
      ? 'Meta anual definida'
      : regime === 'mei'
      ? 'Teto anual MEI'
      : regime === 'simples_nacional'
      ? '1ª faixa Simples Nacional'
      : 'Referência anual';

  const pendingRecurringCount = recRows.filter(
    (r) => r.ultimaCompetenciaEmitida !== ctx.competencia
  ).length;

  return (
    <DashboardClient
      companyName={ctx.activeCompany.nomeFantasia || ctx.activeCompany.razaoSocial}
      contadorEmail={ctx.activeCompany.contadorEmail}
      competencia={ctx.competencia}
      usageThisMonth={ctx.usageThisMonth}
      monthlyLimit={ctx.subscription?.monthlyLimit ?? 5}
      planName={ctx.subscription?.planName ?? 'Teste grátis'}
      subscriptionStatus={ctx.subscription?.status ?? 'trial'}
      ambienteFiscal={ctx.activeCompany.ambienteFiscal}
      isReadOnly={ctx.isReadOnly}
      pendingRecurringCount={pendingRecurringCount}
      annualStats={{
        year: currentYear,
        totalYear,
        limitValue,
        limitLabel,
      }}
      metrics={{
        faturamentoMes,
        issMes,
        ticketMedio,
        notasMes: monthRows.length,
      }}
      initialInvoices={rows.map((r) => ({
        ...r,
        pagoEm: r.pagoEm ? r.pagoEm.toISOString() : null,
        emitidoEm: r.emitidoEm.toISOString(),
      }))}
    />
  );
}
