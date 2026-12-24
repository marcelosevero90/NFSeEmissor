import { eq, desc, and } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { getDb } from '@/db';
import { customers, servicePresets, invoices } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { EmitirClient } from '@/components/EmitirClient';

export const dynamic = 'force-dynamic';

export default async function EmitirPage({
  searchParams,
}: {
  searchParams: Promise<{ cliente?: string; repetir?: string }>;
}) {
  const ctx = await getAuthContext();
  if (!ctx) redirect('/login');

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
  } | null = null;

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
      };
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
      preselectedCustomerId={repeatData?.customerId || sp.cliente || ''}
      repeatData={repeatData}
      usageThisMonth={ctx.usageThisMonth}
      monthlyLimit={ctx.subscription?.monthlyLimit ?? 5}
    />
  );
}
