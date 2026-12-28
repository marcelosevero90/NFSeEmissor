import { redirect } from 'next/navigation';
import { eq, asc, desc } from 'drizzle-orm';
import { getDb } from '@/db';
import { customers, servicePresets, serviceOrders } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { OsAgendaUpgradeGate } from '@/components/OsAgendaUpgradeGate';
import { AgendaClient } from '@/components/AgendaClient';

export const dynamic = 'force-dynamic';

export default async function AgendaPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect('/login');
  if (ctx.isReadOnly) redirect('/app');
  if (!ctx.hasOsAgenda) {
    return <OsAgendaUpgradeGate title="Agenda integrada com lembretes e equipe" />;
  }

  const db = await getDb();
  const [custRows, svcRows, osRows] = await Promise.all([
    db
      .select({
        id: customers.id,
        nome: customers.nome,
        documento: customers.documento,
        email: customers.email,
        telefoneWhatsapp: customers.telefoneWhatsapp,
        logradouro: customers.logradouro,
        numero: customers.numero,
        bairro: customers.bairro,
        cidade: customers.cidade,
        uf: customers.uf,
      })
      .from(customers)
      .where(eq(customers.companyId, ctx.activeCompany.id))
      .orderBy(asc(customers.nome)),
    db
      .select({
        id: servicePresets.id,
        nome: servicePresets.nome,
        codigoLc116: servicePresets.codigoLc116,
        codigoNbs: servicePresets.codigoNbs,
        descricaoPadrao: servicePresets.descricaoPadrao,
        valorSugerido: servicePresets.valorSugerido,
      })
      .from(servicePresets)
      .where(eq(servicePresets.companyId, ctx.activeCompany.id))
      .orderBy(desc(servicePresets.favorito), asc(servicePresets.nome)),
    db
      .select({
        id: serviceOrders.id,
        numero: serviceOrders.numero,
        titulo: serviceOrders.titulo,
        customerId: serviceOrders.customerId,
        discriminacao: serviceOrders.discriminacao,
        codigoLc116: serviceOrders.codigoLc116,
        codigoNbs: serviceOrders.codigoNbs,
        valorServicos: serviceOrders.valorServicos,
        localAtendimento: serviceOrders.localAtendimento,
        localLatitude: serviceOrders.localLatitude,
        localLongitude: serviceOrders.localLongitude,
        status: serviceOrders.status,
      })
      .from(serviceOrders)
      .where(eq(serviceOrders.companyId, ctx.activeCompany.id))
      .orderBy(desc(serviceOrders.numero)),
  ]);

  return (
    <AgendaClient
      customers={custRows}
      services={svcRows.map((s) => ({ ...s, codigoNbs: s.codigoNbs ?? '' }))}
      openOrders={osRows.filter((o) => !['faturada', 'cancelada'].includes(o.status))}
      companyName={ctx.activeCompany.nomeFantasia || ctx.activeCompany.razaoSocial}
      ownerName={ctx.user.name}
    />
  );
}
