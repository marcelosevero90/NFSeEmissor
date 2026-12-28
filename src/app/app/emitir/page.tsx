import { eq, desc, and } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { getDb } from '@/db';
import { customers, servicePresets, invoices, serviceOrders, appointments } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { EmitirClient } from '@/components/EmitirClient';

export const dynamic = 'force-dynamic';

export default async function EmitirPage({
  searchParams,
}: {
  searchParams: Promise<{ cliente?: string; repetir?: string; os?: string; agendamento?: string }>;
}) {
  const ctx = await getAuthContext();
  if (!ctx) redirect('/login');
  if (ctx.isReadOnly) redirect('/app');

  const sp = await searchParams;
  const db = await getDb();

  const [customerRows, serviceRows] = await Promise.all([
    db
      .select({
        id: customers.id,
        tipoPessoa: customers.tipoPessoa,
        documento: customers.documento,
        nome: customers.nome,
        email: customers.email,
        telefoneWhatsapp: customers.telefoneWhatsapp,
        cidade: customers.cidade,
        uf: customers.uf,
        observacaoPadraoNf: customers.observacaoPadraoNf,
      })
      .from(customers)
      .where(eq(customers.companyId, ctx.activeCompany.id))
      .orderBy(desc(customers.createdAt)),
    db
      .select()
      .from(servicePresets)
      .where(eq(servicePresets.companyId, ctx.activeCompany.id))
      .orderBy(desc(servicePresets.favorito), desc(servicePresets.createdAt)),
  ]);

  let repeatData: {
    customerId: string;
    codigoLc116: string;
    codigoNbs: string;
    discriminacao: string;
    informacoesComplementares: string;
    valorServicos: number;
    aliquotaIss: number;
    issRetido: boolean;
    aliquotaIr: number;
    aliquotaPis: number;
    aliquotaCofins: number;
    aliquotaCsll: number;
    aliquotaInss: number;
  } | null = null;

  const calcPct = (val: number, base: number) =>
    base > 0 && val > 0 ? Math.round(((val / base) * 100) * 100) / 100 : 0;

  let sourceLabel: string | null = null;
  let sourceServiceOrderId: string | null = null;
  let sourceAppointmentId: string | null = null;

  if (sp.repetir) {
    const [prev] = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, sp.repetir), eq(invoices.companyId, ctx.activeCompany.id)))
      .limit(1);
    if (prev) {
      repeatData = {
        customerId: prev.customerId,
        codigoLc116: prev.codigoLc116,
        codigoNbs: prev.codigoNbs ?? '',
        discriminacao: prev.discriminacao,
        informacoesComplementares: prev.informacoesComplementares ?? '',
        valorServicos: prev.valorServicos,
        aliquotaIss: prev.aliquotaIss,
        issRetido: prev.issRetido,
        aliquotaIr: calcPct(prev.valorIr, prev.valorServicos),
        aliquotaPis: calcPct(prev.valorPis, prev.valorServicos),
        aliquotaCofins: calcPct(prev.valorCofins, prev.valorServicos),
        aliquotaCsll: calcPct(prev.valorCsll, prev.valorServicos),
        aliquotaInss: calcPct(prev.valorInss, prev.valorServicos),
      };
      sourceLabel = `Cópia da NFS-e #${prev.numero}`;
    }
  } else if (sp.os) {
    const [osRow] = await db
      .select()
      .from(serviceOrders)
      .where(and(eq(serviceOrders.id, sp.os), eq(serviceOrders.companyId, ctx.activeCompany.id)))
      .limit(1);
    if (osRow) {
      repeatData = {
        customerId: osRow.customerId,
        codigoLc116: osRow.codigoLc116,
        codigoNbs: osRow.codigoNbs ?? '',
        discriminacao: osRow.discriminacao,
        informacoesComplementares:
          osRow.informacoesComplementares ?? `Referente à OS #${osRow.numero} — ${osRow.titulo}`,
        valorServicos: osRow.valorServicos,
        aliquotaIss: osRow.aliquotaIss,
        issRetido: osRow.issRetido,
        aliquotaIr: osRow.aliquotaIr,
        aliquotaPis: osRow.aliquotaPis,
        aliquotaCofins: osRow.aliquotaCofins,
        aliquotaCsll: osRow.aliquotaCsll,
        aliquotaInss: osRow.aliquotaInss,
      };
      sourceServiceOrderId = osRow.id;
      sourceLabel = `Pré-preenchido a partir da OS #${osRow.numero} — ${osRow.titulo}`;
    }
  } else if (sp.agendamento) {
    const [aptRow] = await db
      .select()
      .from(appointments)
      .where(
        and(eq(appointments.id, sp.agendamento), eq(appointments.companyId, ctx.activeCompany.id))
      )
      .limit(1);
    if (aptRow) {
      sourceAppointmentId = aptRow.id;
      if (aptRow.serviceOrderId) {
        const [osRow] = await db
          .select()
          .from(serviceOrders)
          .where(
            and(
              eq(serviceOrders.id, aptRow.serviceOrderId),
              eq(serviceOrders.companyId, ctx.activeCompany.id)
            )
          )
          .limit(1);
        if (osRow) {
          sourceServiceOrderId = osRow.id;
          repeatData = {
            customerId: osRow.customerId,
            codigoLc116: osRow.codigoLc116,
            codigoNbs: osRow.codigoNbs ?? '',
            discriminacao: osRow.discriminacao,
            informacoesComplementares:
              osRow.informacoesComplementares ?? `Referente à OS #${osRow.numero} — ${osRow.titulo}`,
            valorServicos: osRow.valorServicos,
            aliquotaIss: osRow.aliquotaIss,
            issRetido: osRow.issRetido,
            aliquotaIr: osRow.aliquotaIr,
            aliquotaPis: osRow.aliquotaPis,
            aliquotaCofins: osRow.aliquotaCofins,
            aliquotaCsll: osRow.aliquotaCsll,
            aliquotaInss: osRow.aliquotaInss,
          };
          sourceLabel = `Agendamento concluído + OS #${osRow.numero} — ${osRow.titulo}`;
        }
      }
      if (!repeatData) {
        repeatData = {
          customerId: aptRow.customerId,
          codigoLc116: aptRow.codigoLc116 || '17.01',
          codigoNbs: aptRow.codigoNbs ?? '',
          discriminacao: aptRow.descricaoServico,
          informacoesComplementares: `Serviço agendado: ${aptRow.titulo}`,
          valorServicos: aptRow.valorEstimado,
          aliquotaIss: ctx.activeCompany.aliquotaIssPadrao,
          issRetido: false,
          aliquotaIr: 0,
          aliquotaPis: 0,
          aliquotaCofins: 0,
          aliquotaCsll: 0,
          aliquotaInss: 0,
        };
        sourceLabel = `Pré-preenchido do agendamento — ${aptRow.titulo}`;
      }
    }
  }

  return (
    <EmitirClient
      initialCustomers={customerRows}
      services={serviceRows.map((s) => ({
        id: s.id,
        nome: s.nome,
        codigoLc116: s.codigoLc116,
        codigoNbs: s.codigoNbs ?? '',
        descricaoPadrao: s.descricaoPadrao,
        valorSugerido: s.valorSugerido,
        aliquotaIss: s.aliquotaIss,
        issRetido: s.issRetido,
        aliquotaIr: s.aliquotaIr,
        aliquotaPis: s.aliquotaPis,
        aliquotaCofins: s.aliquotaCofins,
        aliquotaCsll: s.aliquotaCsll,
        aliquotaInss: s.aliquotaInss,
      }))}
      defaultAliquotaIss={ctx.activeCompany.aliquotaIssPadrao}
      regimeTributario={ctx.activeCompany.regimeTributario}
      ambienteFiscal={ctx.activeCompany.ambienteFiscal}
      companyPix={{
        configured: Boolean(ctx.activeCompany.pixChave?.trim()),
        pixChave: ctx.activeCompany.pixChave ?? null,
        pixIncluirPadrao: ctx.activeCompany.pixIncluirPadrao,
      }}
      defaultObservacao={ctx.activeCompany.observacaoPadrao ?? ''}
      preselectedCustomerId={repeatData?.customerId || sp.cliente || ''}
      repeatData={repeatData}
      sourceLabel={sourceLabel}
      sourceServiceOrderId={sourceServiceOrderId}
      sourceAppointmentId={sourceAppointmentId}
      usageThisMonth={ctx.usageThisMonth}
      monthlyLimit={ctx.subscription?.monthlyLimit ?? 5}
    />
  );
}
