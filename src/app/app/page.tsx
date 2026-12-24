import { eq, desc } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { getDb } from '@/db';
import { invoices } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { DashboardClient } from '@/components/DashboardClient';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect('/login');

  const db = await getDb();
  const rows = await db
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
      emitidoEm: invoices.emitidoEm,
    })
    .from(invoices)
    .where(eq(invoices.companyId, ctx.activeCompany.id))
    .orderBy(desc(invoices.numero))
    .limit(ctx.isReadOnly ? 500 : 100);

  const monthRows = rows.filter((r) => r.competencia === ctx.competencia && r.status === 'autorizada');
  const faturamentoMes = monthRows.reduce((acc, r) => acc + r.valorServicos, 0);
  const issMes = monthRows.reduce((acc, r) => acc + r.valorIss, 0);
  const ticketMedio = monthRows.length > 0 ? faturamentoMes / monthRows.length : 0;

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
      metrics={{
        faturamentoMes,
        issMes,
        ticketMedio,
        notasMes: monthRows.length,
      }}
      initialInvoices={rows.map((r) => ({
        ...r,
        emitidoEm: r.emitidoEm.toISOString(),
      }))}
    />
  );
}
