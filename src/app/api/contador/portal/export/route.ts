import { NextResponse } from 'next/server';
import { eq, and, asc, inArray } from 'drizzle-orm';
import JSZip from 'jszip';
import { getDb } from '@/db';
import { companies, invoices } from '@/db/schema';
import { getAccountantContext } from '@/lib/auth';
import { buildMonthZip, buildAllInvoicesZip } from '@/lib/invoices/export-zip';
import { currentCompetencia } from '@/lib/validators';

function safeSlug(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28) || 'empresa';
}

export async function GET(req: Request) {
  const ctx = await getAccountantContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Não autenticado como contador.' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const companyId = (searchParams.get('companyId') ?? '').trim();
  const comp = (searchParams.get('competencia') ?? '').trim() || currentCompetencia();
  const all = searchParams.get('all') === '1' || searchParams.get('all') === 'true';

  const db = await getDb();

  // Exportação de um cliente específico
  if (companyId) {
    const [company] = await db
      .select({ id: companies.id, cnpj: companies.cnpj })
      .from(companies)
      .where(and(eq(companies.id, companyId), eq(companies.accountantId, ctx.accountant.id)))
      .limit(1);
    if (!company) {
      return NextResponse.json({ error: 'Cliente não encontrado na sua carteira.' }, { status: 404 });
    }
    const pkg = all
      ? await buildAllInvoicesZip(company.id)
      : await buildMonthZip(company.id, comp);
    if (!pkg) {
      return NextResponse.json({ error: 'Nenhuma nota encontrada para exportação.' }, { status: 404 });
    }
    return new NextResponse(new Uint8Array(pkg.buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="NFSe_${company.cnpj}_${all ? 'TODOS_XMLs' : comp}.zip"`,
      },
    });
  }

  // Exportação consolidada de TODA a carteira do contador na competência
  const clientCompanies = await db
    .select({
      id: companies.id,
      cnpj: companies.cnpj,
      razaoSocial: companies.razaoSocial,
      nomeFantasia: companies.nomeFantasia,
    })
    .from(companies)
    .where(eq(companies.accountantId, ctx.accountant.id));

  if (clientCompanies.length === 0) {
    return NextResponse.json({ error: 'Nenhum cliente vinculado à sua contabilidade.' }, { status: 404 });
  }

  const companyIds = clientCompanies.map((c) => c.id);
  const companyMap = new Map(clientCompanies.map((c) => [c.id, c]));

  const invRows = await db
    .select()
    .from(invoices)
    .where(
      all
        ? inArray(invoices.companyId, companyIds)
        : and(inArray(invoices.companyId, companyIds), eq(invoices.competencia, comp))
    )
    .orderBy(asc(invoices.companyId), asc(invoices.competencia), asc(invoices.numero));

  if (invRows.length === 0) {
    return NextResponse.json(
      { error: `Nenhuma nota emitida pela carteira em ${comp}.` },
      { status: 404 }
    );
  }

  const zip = new JSZip();
  for (const inv of invRows) {
    const cmp = companyMap.get(inv.companyId);
    const folder = `${cmp?.cnpj ?? inv.companyId}_${safeSlug(cmp?.nomeFantasia || cmp?.razaoSocial || 'empresa')}`;
    const fileName = `${folder}/${inv.competencia}/NFSe_${String(inv.numero).padStart(6, '0')}_${inv.status}_${inv.codigoVerificacao}.xml`;
    zip.file(fileName, inv.xmlContent);
  }

  const csvHeader =
    'CNPJ;Empresa;Competencia;Numero;Status;EmitidoEm;Tomador;Documento;ValorServicos;ISS;ValorLiquido;ChaveAcesso\n';
  const csvLines = invRows
    .map((r) => {
      const cmp = companyMap.get(r.companyId);
      return `${cmp?.cnpj ?? ''};"${(cmp?.razaoSocial ?? '').replace(/"/g, '""')}";${r.competencia};${r.numero};${r.status};${new Date(r.emitidoEm).toISOString()};"${r.tomadorNome.replace(/"/g, '""')}";${r.tomadorDocumento};${r.valorServicos.toFixed(2)};${r.valorIss.toFixed(2)};${r.valorLiquido.toFixed(2)};${r.chaveAcesso}`;
    })
    .join('\n');
  zip.file(`resumo_carteira_${all ? 'completo' : comp}.csv`, csvHeader + csvLines);

  const buffer = await zip.generateAsync({ type: 'nodebuffer' });
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="SeloNFS_Carteira_${ctx.accountant.codigo}_${all ? 'TODOS' : comp}.zip"`,
    },
  });
}
