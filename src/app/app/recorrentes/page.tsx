import { eq, desc } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { getDb } from '@/db';
import { recurringInvoices, customers, servicePresets } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { RecorrentesClient } from '@/components/RecorrentesClient';

export const dynamic = 'force-dynamic';

export default async function RecorrentesPage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect('/login');
  if (ctx.isReadOnly) redirect('/app');

  const db = await getDb();
  const [rows, customerRows, serviceRows] = await Promise.all([
    db
      .select({
        recurring: recurringInvoices,
        customerName: customers.nome,
        customerDoc: customers.documento,
      })
      .from(recurringInvoices)
      .innerJoin(customers, eq(recurringInvoices.customerId, customers.id))
      .where(eq(recurringInvoices.companyId, ctx.activeCompany.id))
      .orderBy(desc(recurringInvoices.ativo), desc(recurringInvoices.createdAt)),
    db
      .select({
        id: customers.id,
        nome: customers.nome,
        documento: customers.documento,
      })
      .from(customers)
      .where(eq(customers.companyId, ctx.activeCompany.id))
      .orderBy(desc(customers.createdAt)),
    db
      .select({
        id: servicePresets.id,
        nome: servicePresets.nome,
        codigoLc116: servicePresets.codigoLc116,
        codigoNbs: servicePresets.codigoNbs,
        descricaoPadrao: servicePresets.descricaoPadrao,
        valorSugerido: servicePresets.valorSugerido,
        aliquotaIss: servicePresets.aliquotaIss,
        issRetido: servicePresets.issRetido,
        aliquotaIr: servicePresets.aliquotaIr,
        aliquotaPis: servicePresets.aliquotaPis,
        aliquotaCofins: servicePresets.aliquotaCofins,
        aliquotaCsll: servicePresets.aliquotaCsll,
        aliquotaInss: servicePresets.aliquotaInss,
      })
      .from(servicePresets)
      .where(eq(servicePresets.companyId, ctx.activeCompany.id))
      .orderBy(desc(servicePresets.favorito), desc(servicePresets.createdAt)),
  ]);

  return (
    <RecorrentesClient
      initialItems={rows.map((r) => ({
        ...r.recurring,
        createdAt: r.recurring.createdAt.toISOString(),
        updatedAt: r.recurring.updatedAt.toISOString(),
        customerName: r.customerName,
        customerDoc: r.customerDoc,
      }))}
      customers={customerRows}
      services={serviceRows}
      competencia={ctx.competencia}
      defaultAliquotaIss={ctx.activeCompany.aliquotaIssPadrao}
      regimeTributario={ctx.activeCompany.regimeTributario}
      pixConfigured={Boolean(ctx.activeCompany.pixChave?.trim())}
    />
  );
}
