import { notFound } from 'next/navigation';
import { eq, desc } from 'drizzle-orm';
import { Archive, Download, ShieldCheck } from 'lucide-react';
import { getDb } from '@/db';
import { companies, invoices } from '@/db/schema';
import { formatBRL, formatCnpj } from '@/lib/validators';
import { BrandLogo } from '@/components/BrandLogo';

export const dynamic = 'force-dynamic';

export default async function ContadorPortalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!token || token.length < 10) notFound();

  const db = await getDb();
  const [company] = await db
    .select({
      id: companies.id,
      cnpj: companies.cnpj,
      razaoSocial: companies.razaoSocial,
      nomeFantasia: companies.nomeFantasia,
      cidade: companies.cidade,
      uf: companies.uf,
    })
    .from(companies)
    .where(eq(companies.contadorToken, token))
    .limit(1);

  if (!company) notFound();

  const rows = await db
    .select({
      competencia: invoices.competencia,
      status: invoices.status,
      valorServicos: invoices.valorServicos,
      valorIss: invoices.valorIss,
    })
    .from(invoices)
    .where(eq(invoices.companyId, company.id))
    .orderBy(desc(invoices.competencia));

  const byComp = new Map<
    string,
    { autorizadas: number; canceladas: number; valorAutorizado: number; valorIss: number }
  >();
  for (const r of rows) {
    const entry = byComp.get(r.competencia) ?? {
      autorizadas: 0,
      canceladas: 0,
      valorAutorizado: 0,
      valorIss: 0,
    };
    if (r.status === 'autorizada') {
      entry.autorizadas += 1;
      entry.valorAutorizado += r.valorServicos;
      entry.valorIss += r.valorIss;
    } else {
      entry.canceladas += 1;
    }
    byComp.set(r.competencia, entry);
  }

  const competencias = Array.from(byComp.entries()).sort((a, b) => b[0].localeCompare(a[0]));

  return (
    <div className="min-h-dvh bg-[#f7f6f2] text-[#14181f]">
      <header className="bg-white border-b border-[#e4e1d8]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <BrandLogo href="/" />
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f6e56] bg-[#ecf6f2] border border-[#bdded3] px-3 py-1 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            Portal do Contador (Somente leitura)
          </span>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#6e7582]">
              Empresa
            </p>
            <h1 className="text-xl sm:text-2xl font-bold mt-0.5">
              {company.nomeFantasia || company.razaoSocial}
            </h1>
            <p className="text-xs font-mono text-[#525866] mt-0.5">
              {company.razaoSocial} • CNPJ {formatCnpj(company.cnpj)}
              {company.cidade ? ` • ${company.cidade}/${company.uf}` : ''}
            </p>
          </div>
          {competencias.length > 0 && (
            <a
              href={`/api/contador/${encodeURIComponent(token)}/export?all=1`}
              className="btn-primary text-sm shrink-0"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Baixar todos os XMLs (.zip)
            </a>
          )}
        </div>

        <section className="card overflow-hidden">
          <div className="px-5 py-3.5 bg-[#faf9f5] border-b border-[#e4e1d8]">
            <h2 className="text-sm font-bold text-[#14181f]">
              Fechamentos mensais (XML + resumo CSV)
            </h2>
          </div>

          {competencias.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#525866]">
              Nenhuma nota fiscal emitida por esta empresa até o momento.
            </div>
          ) : (
            <div className="responsive-table-wrap">
              <table className="responsive-table">
                <thead>
                  <tr>
                    <th scope="col">Competência</th>
                    <th scope="col">Autorizadas</th>
                    <th scope="col">Canceladas</th>
                    <th scope="col">Faturamento</th>
                    <th scope="col">ISS</th>
                    <th scope="col">Download</th>
                  </tr>
                </thead>
                <tbody>
                  {competencias.map(([comp, stats]) => (
                    <tr key={comp}>
                      <th scope="row" className="text-left font-mono font-semibold text-[#14181f]">
                        {comp}
                      </th>
                      <td data-label="Autorizadas" className="font-mono tabular text-sm">
                        {stats.autorizadas}
                      </td>
                      <td data-label="Canceladas" className="font-mono tabular text-sm text-[#6e7582]">
                        {stats.canceladas}
                      </td>
                      <td data-label="Faturamento" className="font-mono font-semibold tabular text-[#0f6e56]">
                        {formatBRL(stats.valorAutorizado)}
                      </td>
                      <td data-label="ISS" className="font-mono tabular text-sm">
                        {formatBRL(stats.valorIss)}
                      </td>
                      <td data-label="Download">
                        <a
                          href={`/api/contador/${encodeURIComponent(token)}/export?competencia=${encodeURIComponent(comp)}`}
                          className="btn-secondary min-h-[36px] px-3 text-xs"
                        >
                          <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                          ZIP do mês
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className="text-xs text-[#6e7582] text-center">
          Acesso exclusivo para consulta contábil e download de XMLs. Emitido via Selo NFS.
        </p>
      </main>
    </div>
  );
}
