import { NextResponse } from 'next/server';
import { eq, and, desc } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies, invoices } from '@/db/schema';
import { getAccountantContext } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const ctx = await getAccountantContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Não autenticado como contador.' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const companyId = (searchParams.get('companyId') ?? '').trim();
  const competencia = (searchParams.get('competencia') ?? '').trim();
  if (!companyId) {
    return NextResponse.json({ error: 'companyId obrigatório.' }, { status: 400 });
  }

  const db = await getDb();
  const [company] = await db
    .select({
      id: companies.id,
      cnpj: companies.cnpj,
      razaoSocial: companies.razaoSocial,
      nomeFantasia: companies.nomeFantasia,
    })
    .from(companies)
    .where(and(eq(companies.id, companyId), eq(companies.accountantId, ctx.accountant.id)))
    .limit(1);

  if (!company) {
    return NextResponse.json({ error: 'Cliente não vinculado à sua contabilidade.' }, { status: 404 });
  }

  const whereClause = competencia
    ? and(eq(invoices.companyId, company.id), eq(invoices.competencia, competencia))
    : eq(invoices.companyId, company.id);

  const rows = await db
    .select({
      id: invoices.id,
      numero: invoices.numero,
      competencia: invoices.competencia,
      status: invoices.status,
      ambiente: invoices.ambiente,
      tomadorNome: invoices.tomadorNome,
      tomadorDocumento: invoices.tomadorDocumento,
      codigoLc116: invoices.codigoLc116,
      valorServicos: invoices.valorServicos,
      valorIss: invoices.valorIss,
      valorLiquido: invoices.valorLiquido,
      publicToken: invoices.publicToken,
      emitidoEm: invoices.emitidoEm,
      pagoEm: invoices.pagoEm,
    })
    .from(invoices)
    .where(whereClause)
    .orderBy(desc(invoices.emitidoEm))
    .limit(200);

  return NextResponse.json({
    company,
    invoices: rows.map((r) => ({
      ...r,
      emitidoEm: r.emitidoEm.toISOString(),
      pagoEm: r.pagoEm ? r.pagoEm.toISOString() : null,
    })),
  });
}
