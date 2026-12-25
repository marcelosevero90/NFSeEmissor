import { eq, and, asc } from 'drizzle-orm';
import JSZip from 'jszip';
import { getDb } from '@/db';
import { invoices } from '@/db/schema';

export async function buildMonthZip(companyId: string, competencia: string) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.companyId, companyId), eq(invoices.competencia, competencia)))
    .orderBy(asc(invoices.numero));

  if (rows.length === 0) return null;

  const zip = new JSZip();
  for (const inv of rows) {
    const fileName = `NFSe_${String(inv.numero).padStart(6, '0')}_${inv.status}_${inv.codigoVerificacao}.xml`;
    zip.file(fileName, inv.xmlContent);
  }
  const csvHeader =
    'Numero;Status;EmitidoEm;Tomador;Documento;ValorServicos;ISS;ValorLiquido;PagoEm;ChaveAcesso\n';
  const csvLines = rows
    .map(
      (r) =>
        `${r.numero};${r.status};${new Date(r.emitidoEm).toISOString()};"${r.tomadorNome.replace(/"/g, '""')}";${r.tomadorDocumento};${r.valorServicos.toFixed(2)};${r.valorIss.toFixed(2)};${r.valorLiquido.toFixed(2)};${r.pagoEm ? new Date(r.pagoEm).toISOString() : ''};${r.chaveAcesso}`
    )
    .join('\n');
  zip.file(`resumo_${competencia}.csv`, csvHeader + csvLines);

  const buffer = await zip.generateAsync({ type: 'nodebuffer' });
  const totalAutorizadas = rows
    .filter((r) => r.status === 'autorizada')
    .reduce((acc, r) => acc + r.valorServicos, 0);

  return { buffer, count: rows.length, totalAutorizadas };
}

export async function buildAllInvoicesZip(companyId: string) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(invoices)
    .where(eq(invoices.companyId, companyId))
    .orderBy(asc(invoices.competencia), asc(invoices.numero));

  if (rows.length === 0) return null;

  const zip = new JSZip();
  for (const inv of rows) {
    const fileName = `${inv.competencia}/NFSe_${String(inv.numero).padStart(6, '0')}_${inv.status}_${inv.codigoVerificacao}.xml`;
    zip.file(fileName, inv.xmlContent);
  }
  const csvHeader =
    'Competencia;Numero;Status;EmitidoEm;Tomador;Documento;ValorServicos;ISS;ValorLiquido;PagoEm;ChaveAcesso\n';
  const csvLines = rows
    .map(
      (r) =>
        `${r.competencia};${r.numero};${r.status};${new Date(r.emitidoEm).toISOString()};"${r.tomadorNome.replace(/"/g, '""')}";${r.tomadorDocumento};${r.valorServicos.toFixed(2)};${r.valorIss.toFixed(2)};${r.valorLiquido.toFixed(2)};${r.pagoEm ? new Date(r.pagoEm).toISOString() : ''};${r.chaveAcesso}`
    )
    .join('\n');
  zip.file('resumo_completo.csv', csvHeader + csvLines);

  const buffer = await zip.generateAsync({ type: 'nodebuffer' });
  return { buffer, count: rows.length };
}
