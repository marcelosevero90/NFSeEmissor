import { redirect } from 'next/navigation';
import { eq, asc, desc } from 'drizzle-orm';
import { getDb } from '@/db';
import { customers, servicePresets, staffMembers } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { OsAgendaUpgradeGate } from '@/components/OsAgendaUpgradeGate';
import { ServiceOrdersClient } from '@/components/ServiceOrdersClient';

export const dynamic = 'force-dynamic';

export default async function OrdensServicoPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect('/login');
  if (ctx.isReadOnly) redirect('/app');
  if (!ctx.hasOsAgenda) {
    return <OsAgendaUpgradeGate title="Ordens de Serviço integradas à NFS-e" />;
  }

  const db = await getDb();
  const [custRows, svcRows, staffRows] = await Promise.all([
    db
      .select({
        id: customers.id,
        nome: customers.nome,
        documento: customers.documento,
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
      .select()
      .from(servicePresets)
      .where(eq(servicePresets.companyId, ctx.activeCompany.id))
      .orderBy(desc(servicePresets.favorito), asc(servicePresets.nome)),
    db
      .select({
        id: staffMembers.id,
        nome: staffMembers.nome,
        corAgenda: staffMembers.corAgenda,
        ativo: staffMembers.ativo,
      })
      .from(staffMembers)
      .where(eq(staffMembers.companyId, ctx.activeCompany.id))
      .orderBy(asc(staffMembers.nome)),
  ]);

  return (
    <ServiceOrdersClient
      customers={custRows}
      services={svcRows.map((s) => ({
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
      staff={staffRows.filter((s) => s.ativo)}
      defaultAliquotaIss={ctx.activeCompany.aliquotaIssPadrao}
    />
  );
}
