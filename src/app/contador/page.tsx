import { redirect } from 'next/navigation';
import { eq, inArray, desc } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies, invoices } from '@/db/schema';
import { getAccountantContext } from '@/lib/auth';
import { currentCompetencia } from '@/lib/validators';
import { ContadorPortalClient } from '@/components/ContadorPortalClient';

export const dynamic = 'force-dynamic';

function buildLastSixMonths(now: Date): string[] {
  const list: string[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    list.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return list;
}

export default async function ContadorPortalHomePage({
  searchParams,
}: {
  searchParams: Promise<{ competencia?: string }>;
}) {
  const ctx = await getAccountantContext();
  if (!ctx) redirect('/contador/entrar');

  const sp = await searchParams;
  const now = new Date();
  const defaultComp = currentCompetencia();
  const selectedComp = /^\d{4}-\d{2}$/.test(sp.competencia ?? '')
    ? sp.competencia!
    : defaultComp;
  const currentYear = selectedComp.slice(0, 4);

  const db = await getDb();
  const clientCompanies = await db
    .select({
      id: companies.id,
      cnpj: companies.cnpj,
      razaoSocial: companies.razaoSocial,
      nomeFantasia: companies.nomeFantasia,
      cidade: companies.cidade,
      uf: companies.uf,
      regimeTributario: companies.regimeTributario,
      ambienteFiscal: companies.ambienteFiscal,
      certificadoValidade: companies.certificadoValidade,
      limiteAnualCustom: companies.limiteAnualCustom,
    })
    .from(companies)
    .where(eq(companies.accountantId, ctx.accountant.id))
    .orderBy(desc(companies.createdAt));

  const companyIds = clientCompanies.map((c) => c.id);
  const allInvoices =
    companyIds.length > 0
      ? await db
          .select({
            id: invoices.id,
            companyId: invoices.companyId,
            competencia: invoices.competencia,
            status: invoices.status,
            valorServicos: invoices.valorServicos,
            valorIss: invoices.valorIss,
            valorIr: invoices.valorIr,
            valorPis: invoices.valorPis,
            valorCofins: invoices.valorCofins,
            valorCsll: invoices.valorCsll,
            valorInss: invoices.valorInss,
          })
          .from(invoices)
          .where(inArray(invoices.companyId, companyIds))
      : [];

  const availableCompsSet = new Set<string>([defaultComp, selectedComp]);
  const sixMonths = buildLastSixMonths(now);
  for (const m of sixMonths) availableCompsSet.add(m);
  for (const inv of allInvoices) availableCompsSet.add(inv.competencia);
  const availableCompetencias = Array.from(availableCompsSet).sort((a, b) =>
    b.localeCompare(a)
  );

  // Evolução últimos 6 meses
  const monthlySeries = sixMonths.map((comp) => {
    const mRows = allInvoices.filter(
      (i) => i.competencia === comp && i.status === 'autorizada'
    );
    return {
      competencia: comp,
      notas: mRows.length,
      valor: mRows.reduce((acc, r) => acc + r.valorServicos, 0),
    };
  });

  // Dados agregados por empresa
  const clientsData = clientCompanies.map((cmp) => {
    const cmpInvs = allInvoices.filter((i) => i.companyId === cmp.id);
    const compRows = cmpInvs.filter((i) => i.competencia === selectedComp);
    const compAuth = compRows.filter((i) => i.status === 'autorizada');
    const compCancel = compRows.filter((i) => i.status === 'cancelada');
    const yearAuth = cmpInvs.filter(
      (i) => i.status === 'autorizada' && i.competencia.startsWith(`${currentYear}-`)
    );

    const limitValue =
      cmp.limiteAnualCustom && cmp.limiteAnualCustom > 0
        ? cmp.limiteAnualCustom
        : cmp.regimeTributario === 'mei'
        ? 81000
        : cmp.regimeTributario === 'simples_nacional'
        ? 180000
        : 360000;

    const totalYear = yearAuth.reduce((acc, r) => acc + r.valorServicos, 0);
    const annualPct = Math.round((totalYear / limitValue) * 100);
    const certDaysLeft = cmp.certificadoValidade
      ? Math.ceil((new Date(cmp.certificadoValidade).getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
      : null;

    return {
      id: cmp.id,
      cnpj: cmp.cnpj,
      razaoSocial: cmp.razaoSocial,
      nomeFantasia: cmp.nomeFantasia,
      cidade: cmp.cidade,
      uf: cmp.uf,
      regimeTributario: cmp.regimeTributario,
      ambienteFiscal: cmp.ambienteFiscal,
      notasAutorizadasMes: compAuth.length,
      notasCanceladasMes: compCancel.length,
      faturamentoMes: compAuth.reduce((acc, r) => acc + r.valorServicos, 0),
      issMes: compAuth.reduce((acc, r) => acc + r.valorIss, 0),
      retencoesMes: compAuth.reduce(
        (acc, r) => acc + r.valorIr + r.valorPis + r.valorCofins + r.valorCsll + r.valorInss,
        0
      ),
      totalYear,
      limitValue,
      annualPct,
      totalNotasHistorico: cmpInvs.length,
      certificadoValidade: cmp.certificadoValidade
        ? cmp.certificadoValidade.toISOString()
        : null,
      certDaysLeft,
    };
  });

  const kpis = {
    totalClientes: clientsData.length,
    clientesComEmissaoMes: clientsData.filter((c) => c.notasAutorizadasMes > 0).length,
    notasAutorizadasMes: clientsData.reduce((acc, c) => acc + c.notasAutorizadasMes, 0),
    notasCanceladasMes: clientsData.reduce((acc, c) => acc + c.notasCanceladasMes, 0),
    faturamentoMes: clientsData.reduce((acc, c) => acc + c.faturamentoMes, 0),
    faturamentoAno: clientsData.reduce((acc, c) => acc + c.totalYear, 0),
    issMes: clientsData.reduce((acc, c) => acc + c.issMes, 0),
    retencoesMes: clientsData.reduce((acc, c) => acc + c.retencoesMes, 0),
    alertasCert: clientsData.filter(
      (c) => c.certDaysLeft !== null && c.certDaysLeft <= 30
    ).length,
    alertasTeto: clientsData.filter((c) => c.annualPct >= 75).length,
  };

  return (
    <ContadorPortalClient
      accountant={{
        codigo: ctx.accountant.codigo,
        nomeEscritorio: ctx.accountant.nomeEscritorio,
        documento: ctx.accountant.documento,
        crc: ctx.accountant.crc,
        email: ctx.accountant.email,
      }}
      userName={ctx.accountant.nomeResponsavel || ctx.accountant.nomeEscritorio}
      hasOwnCompanies={ctx.hasOwnCompanies}
      selectedCompetencia={selectedComp}
      availableCompetencias={availableCompetencias}
      kpis={kpis}
      monthlySeries={monthlySeries}
      clients={clientsData}
    />
  );
}
