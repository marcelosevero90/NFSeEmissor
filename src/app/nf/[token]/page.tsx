import { notFound } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { Download, MessageCircle, ExternalLink } from 'lucide-react';
import { getDb } from '@/db';
import { invoices, companies } from '@/db/schema';
import { formatBRL, formatDateTimeBR, formatDocument, formatCnpj } from '@/lib/validators';
import { buildNfseWhatsappMessage, buildWhatsappShareUrl } from '@/lib/notifications/whatsapp';
import { generatePixQrDataUrl } from '@/lib/pix/brcode';
import { StatusBadge } from '@/components/StatusBadge';
import { PrintButton } from '@/components/PrintButton';
import { PixPaymentCard } from '@/components/PixPaymentCard';

export const dynamic = 'force-dynamic';

export default async function PublicInvoicePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const db = await getDb();

  const [row] = await db
    .select({
      invoice: invoices,
      company: companies,
    })
    .from(invoices)
    .innerJoin(companies, eq(invoices.companyId, companies.id))
    .where(eq(invoices.publicToken, token))
    .limit(1);

  if (!row) {
    notFound();
  }

  const { invoice: inv, company } = row;
  const activePixPayload = inv.status !== 'cancelada' ? inv.pixPayload : null;
  const pixQrDataUrl = activePixPayload ? await generatePixQrDataUrl(activePixPayload) : null;
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, '') || '';
  const publicUrl = `${baseUrl}/nf/${inv.publicToken}`;
  const waMsg = buildNfseWhatsappMessage({
    tomadorNome: inv.tomadorNome,
    prestadorNome: company.nomeFantasia || company.razaoSocial,
    numero: inv.numero,
    valor: inv.valorServicos,
    valorLiquido: inv.valorLiquido,
    publicUrl,
    pixPayload: activePixPayload,
  });
  const waHref = buildWhatsappShareUrl(inv.tomadorWhatsapp, waMsg);

  return (
    <div className="min-h-dvh bg-[#f7f6f2] py-6 px-4">
      <div className="max-w-3xl mx-auto">
        {/* Barra de ações (não sai na impressão) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2.5 mb-4">
          <span className="text-sm font-semibold text-[#14181f]">
            DANFSE — NFS-e nº <span className="font-mono">{inv.numero}</span>
          </span>
          <div className="flex flex-wrap gap-2">
            <PrintButton />
            <a
              href={`/api/invoices/${inv.id}/danfse?token=${encodeURIComponent(inv.publicToken)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary min-h-[40px] text-sm"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Baixar PDF (DANFSE)
            </a>
            {inv.provedorFiscal === 'nacional' && (
              <a
                href={`https://www.${inv.ambiente === 'homologacao' ? 'producaorestrita.' : ''}nfse.gov.br/ConsultaPublica/?tpc=1&chave=${encodeURIComponent(inv.chaveAcesso)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary min-h-[40px] text-sm"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                Consultar no Gov.br
              </a>
            )}
            <a
              href={`/api/invoices/${inv.id}/xml?token=${encodeURIComponent(inv.publicToken)}`}
              className="btn-secondary min-h-[40px] text-sm"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Baixar XML
            </a>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary min-h-[40px] text-sm"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              WhatsApp
            </a>
          </div>
        </div>

        {/* Documento fiscal */}
        <article className="print-sheet card p-6 sm:p-8 space-y-6 bg-[#ffffff]">
          <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#e4e1d8] pb-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0f6e56]">
                Documento Auxiliar da NFS-e
              </p>
              <h1 className="text-xl sm:text-2xl font-bold mt-1 text-[#14181f]">
                {company.nomeFantasia || company.razaoSocial}
              </h1>
              <p className="text-xs text-[#525866] mt-0.5">
                {company.razaoSocial} • CNPJ <span className="font-mono">{formatCnpj(company.cnpj)}</span>
              </p>
              {company.cidade && (
                <p className="text-xs text-[#6e7582] mt-0.5">
                  {[company.logradouro, company.numero, company.bairro, `${company.cidade}/${company.uf}`]
                    .filter(Boolean)
                    .join(', ')}
                </p>
              )}
            </div>
            <div className="sm:text-right space-y-1.5">
              <div className="flex sm:justify-end gap-2">
                <StatusBadge status={inv.status} />
                {inv.ambiente === 'homologacao' && <StatusBadge status="homologacao" />}
              </div>
              <p className="text-2xl font-bold font-mono tabular">Nº {String(inv.numero).padStart(6, '0')}</p>
              <p className="text-xs text-[#6e7582]">Emitida em {formatDateTimeBR(inv.emitidoEm)}</p>
              <p className="text-xs font-mono text-[#525866]">
                Cód. verificação: <strong>{inv.codigoVerificacao}</strong>
              </p>
            </div>
          </header>

          {inv.ambiente === 'homologacao' && (
            <div className="p-3 rounded-lg bg-[#fef6e7] border border-[#f3d9a8] text-xs font-medium text-[#7a4700]">
              Nota emitida em ambiente de homologação / simulação — sem valor fiscal definitivo.
            </div>
          )}

          {inv.status === 'cancelada' && (
            <div className="p-3 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-xs font-medium text-[#b42318]">
              <strong>Nota cancelada</strong> em {formatDateTimeBR(inv.canceladoEm)}. Motivo: {inv.motivoCancelamento}
            </div>
          )}

          <section className="grid sm:grid-cols-2 gap-4 bg-[#faf9f5] border border-[#e4e1d8] rounded-lg p-4">
            <div>
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#6e7582] mb-1">
                Tomador do serviço
              </h2>
              <p className="text-sm font-semibold text-[#14181f]">{inv.tomadorNome}</p>
              <p className="text-xs font-mono text-[#525866] mt-0.5">
                {formatDocument(inv.tomadorDocumento)}
              </p>
              {inv.tomadorEmail && <p className="text-xs text-[#6e7582] mt-0.5">{inv.tomadorEmail}</p>}
            </div>
            <div>
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#6e7582] mb-1">
                Classificação fiscal
              </h2>
              <p className="text-xs text-[#374151]">
                Competência: <strong className="font-mono">{inv.competencia}</strong>
              </p>
              <p className="text-xs text-[#374151] mt-0.5">
                Código LC 116: <strong className="font-mono">{inv.codigoLc116}</strong>
              </p>
              {inv.codigoNbs && (
                <p className="text-xs text-[#374151] mt-0.5">
                  NBS: <strong className="font-mono">{inv.codigoNbs}</strong>
                </p>
              )}
            </div>
          </section>

          <section>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6e7582] mb-2">
              Discriminação dos serviços
            </h2>
            <div className="p-4 rounded-lg border border-[#e4e1d8] text-sm text-[#14181f] whitespace-pre-line leading-relaxed">
              {inv.discriminacao}
            </div>
          </section>

          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#e4e1d8]">
            <div className="p-3 rounded-lg bg-[#faf9f5] border border-[#e4e1d8]">
              <p className="text-[11px] text-[#6e7582] uppercase font-semibold">Valor dos serviços</p>
              <p className="text-base font-bold font-mono tabular mt-1">{formatBRL(inv.valorServicos)}</p>
            </div>
            <div className="p-3 rounded-lg bg-[#faf9f5] border border-[#e4e1d8]">
              <p className="text-[11px] text-[#6e7582] uppercase font-semibold">
                ISS ({inv.aliquotaIss.toFixed(2)}%)
              </p>
              <p className="text-base font-semibold font-mono tabular mt-1">
                {formatBRL(inv.valorIss)}
                {inv.issRetido ? <span className="text-[10px] block text-[#9a5b00]">Retido</span> : null}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-[#faf9f5] border border-[#e4e1d8]">
              <p className="text-[11px] text-[#6e7582] uppercase font-semibold">Retenções federais</p>
              <p className="text-base font-semibold font-mono tabular mt-1">
                {formatBRL(inv.valorIr + inv.valorPis + inv.valorCofins + inv.valorCsll + inv.valorInss)}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-[#ecf6f2] border border-[#bdded3]">
              <p className="text-[11px] text-[#0f6e56] uppercase font-semibold">Valor líquido</p>
              <p className="text-base font-bold font-mono tabular text-[#0f6e56] mt-1">
                {formatBRL(inv.valorLiquido)}
              </p>
            </div>
          </section>

          {activePixPayload && pixQrDataUrl && (
            <PixPaymentCard
              qrDataUrl={pixQrDataUrl}
              brCode={activePixPayload}
              valorLiquido={inv.valorLiquido}
              titular={company.pixTitular || company.nomeFantasia || company.razaoSocial}
              chave={inv.pixChave || company.pixChave}
              numero={inv.numero}
            />
          )}

          {inv.informacoesComplementares && (
            <section>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6e7582] mb-2">
                Informações complementares
              </h2>
              <div className="p-4 rounded-lg bg-[#faf9f5] border border-[#e4e1d8] text-xs sm:text-sm text-[#374151] whitespace-pre-line leading-relaxed">
                {inv.informacoesComplementares}
              </div>
            </section>
          )}

          <footer className="pt-4 border-t border-[#e4e1d8] text-[11px] text-[#6e7582] break-all">
            <p className="font-mono">Chave de acesso: {inv.chaveAcesso}</p>
            <p className="mt-1">Emitido via Selo NFS</p>
          </footer>
        </article>
      </div>
    </div>
  );
}
