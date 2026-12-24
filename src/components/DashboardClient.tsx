'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FilePlus2,
  Repeat2,
  Archive,
  Search,
  MessageCircle,
  Mail,
  Download,
  ExternalLink,
  XCircle,
  HardDrive,
} from 'lucide-react';
import { formatBRL, formatDateBR, formatDocument } from '@/lib/validators';
import { StatusBadge } from './StatusBadge';
import { NativeDialog } from './NativeDialog';

export interface DashboardInvoice {
  id: string;
  numero: number;
  competencia: string;
  status: string;
  ambiente: string;
  tomadorNome: string;
  tomadorDocumento: string;
  tomadorEmail: string | null;
  tomadorWhatsapp: string | null;
  customerId: string;
  codigoLc116: string;
  discriminacao: string;
  valorServicos: number;
  valorIss: number;
  valorLiquido: number;
  xmlStorageProvider: string;
  driveWebViewLink: string | null;
  publicToken: string;
  emitidoEm: string;
}

export function DashboardClient(props: {
  companyName: string;
  contadorEmail: string | null;
  competencia: string;
  usageThisMonth: number;
  monthlyLimit: number;
  planName: string;
  subscriptionStatus: string;
  ambienteFiscal: string;
  metrics: {
    faturamentoMes: number;
    issMes: number;
    ticketMedio: number;
    notasMes: number;
  };
  initialInvoices: DashboardInvoice[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState('');
  const [cancelTarget, setCancelTarget] = useState<DashboardInvoice | null>(null);
  const [cancelMotivo, setCancelMotivo] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [sendingZip, setSendingZip] = useState(false);

  const filtered = props.initialInvoices.filter((inv) => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return (
      String(inv.numero).includes(q) ||
      inv.tomadorNome.toLowerCase().includes(q) ||
      inv.tomadorDocumento.includes(q.replace(/\D/g, '') || q) ||
      inv.discriminacao.toLowerCase().includes(q)
    );
  });

  const lastInvoice = props.initialInvoices.find((i) => i.status === 'autorizada');
  const pct = Math.min(100, Math.round((props.usageThisMonth / Math.max(1, props.monthlyLimit)) * 100));

  async function handleSendEmail(inv: DashboardInvoice) {
    const email = inv.tomadorEmail || window.prompt('Informe o e-mail de destino da nota:');
    if (!email) return;
    const res = await fetch(`/api/invoices/${inv.id}/send-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const d = await res.json();
    if (!res.ok) {
      setFeedback(d.error || 'Erro ao enviar e-mail.');
      return;
    }
    setFeedback(
      d.sent
        ? `NFS-e nº ${inv.numero} enviada para ${email} com XML anexado.`
        : `E-mail preparado para ${email} (configure RESEND_API_KEY ou SMTP para envio real).`
    );
  }

  async function handleWhatsapp(inv: DashboardInvoice) {
    const res = await fetch(`/api/invoices/${inv.id}/send-whatsapp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: inv.tomadorWhatsapp || '' }),
    });
    const d = await res.json();
    if (!res.ok) return;
    if (d.dispatched) {
      setFeedback(`Link da NFS-e nº ${inv.numero} disparado automaticamente via WhatsApp.`);
    } else if (d.shareUrl) {
      window.open(d.shareUrl, '_blank', 'noopener,noreferrer');
    }
  }

  async function handleSendAccountant() {
    setSendingZip(true);
    setFeedback('');
    try {
      const res = await fetch('/api/invoices/export-month', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ competencia: props.competencia }),
      });
      const d = await res.json();
      if (!res.ok) {
        setFeedback(d.error || 'Erro ao enviar pacote.');
        return;
      }
      setFeedback(
        d.sent
          ? `Pacote com ${d.count} XMLs enviado para o contador.`
          : `Pacote com ${d.count} XMLs preparado (configure e-mail transacional para disparo automático ou baixe o .zip ao lado).`
      );
    } finally {
      setSendingZip(false);
    }
  }

  async function handleConfirmCancel(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/invoices/${cancelTarget.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ motivo: cancelMotivo }),
      });
      const d = await res.json();
      if (!res.ok) {
        setFeedback(d.error || 'Erro ao cancelar nota.');
        return;
      }
      setFeedback(`NFS-e nº ${cancelTarget.numero} cancelada.`);
      setCancelTarget(null);
      setCancelMotivo('');
      router.refresh();
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-[#14181f]">
              {props.companyName}
            </h1>
            <StatusBadge status={props.ambienteFiscal} />
          </div>
          <p className="text-sm text-[#525866] mt-0.5">
            Competência atual: <span className="font-mono">{props.competencia}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {lastInvoice && (
            <Link
              href={`/app/emitir?repetir=${lastInvoice.id}`}
              className="btn-secondary text-sm"
            >
              <Repeat2 className="w-4 h-4" aria-hidden="true" />
              Repetir última
            </Link>
          )}
          <Link href="/app/emitir" className="btn-primary text-sm">
            <FilePlus2 className="w-4 h-4" aria-hidden="true" />
            Emitir NFS-e
          </Link>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="p-3.5 rounded-lg bg-[#ecf6f2] border border-[#bdded3] text-sm text-[#0f6e56] flex items-center justify-between gap-3"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback('')}
            className="text-xs font-semibold underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* KPIs do Mês */}
      <section aria-label="Resumo financeiro do mês" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4 sm:p-5">
          <p className="text-xs font-semibold text-[#6e7582] uppercase tracking-wider">Faturado no mês</p>
          <p className="text-xl sm:text-2xl font-bold font-mono tabular text-[#14181f] mt-1.5">
            {formatBRL(props.metrics.faturamentoMes)}
          </p>
          <p className="text-xs text-[#525866] mt-1">
            {props.metrics.notasMes} {props.metrics.notasMes === 1 ? 'nota autorizada' : 'notas autorizadas'}
          </p>
        </div>

        <div className="card p-4 sm:p-5">
          <p className="text-xs font-semibold text-[#6e7582] uppercase tracking-wider">ISS do mês</p>
          <p className="text-xl sm:text-2xl font-bold font-mono tabular text-[#14181f] mt-1.5">
            {formatBRL(props.metrics.issMes)}
          </p>
          <p className="text-xs text-[#525866] mt-1">Estimativa municipal</p>
        </div>

        <div className="card p-4 sm:p-5">
          <p className="text-xs font-semibold text-[#6e7582] uppercase tracking-wider">Ticket médio</p>
          <p className="text-xl sm:text-2xl font-bold font-mono tabular text-[#14181f] mt-1.5">
            {formatBRL(props.metrics.ticketMedio)}
          </p>
          <p className="text-xs text-[#525866] mt-1">Por nota emitida</p>
        </div>

        <div className="card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#6e7582] uppercase tracking-wider">Cota do plano</p>
            <StatusBadge status={props.subscriptionStatus} />
          </div>
          <p className="text-xl sm:text-2xl font-bold font-mono tabular text-[#14181f] mt-1.5">
            {props.usageThisMonth}/{props.monthlyLimit}
          </p>
          <div className="mt-2 h-1.5 rounded-full bg-[#e4e1d8] overflow-hidden">
            <div
              className={`h-full rounded-full ${pct >= 90 ? 'bg-[#b42318]' : 'bg-[#0f6e56]'}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Barra de fechamento mensal + busca */}
      <div className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <search className="relative flex-1 max-w-md">
          <label htmlFor="search-invoices" className="visually-hidden">Buscar notas por número, cliente ou documento</label>
          <Search className="w-4 h-4 text-[#6e7582] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            id="search-invoices"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por número, cliente ou CNPJ/CPF..."
            className="input-field pl-9 min-h-[42px]"
          />
        </search>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/invoices/export-month?competencia=${props.competencia}`}
            className="btn-secondary min-h-[40px] text-xs sm:text-sm"
          >
            <Archive className="w-4 h-4" aria-hidden="true" />
            Baixar ZIP do mês
          </a>
          <button
            type="button"
            disabled={sendingZip}
            onClick={handleSendAccountant}
            className="btn-secondary min-h-[40px] text-xs sm:text-sm"
          >
            <Mail className="w-4 h-4" aria-hidden="true" />
            {sendingZip ? 'Enviando...' : 'Enviar ao contador'}
          </button>
        </div>
      </div>

      {/* Tabela responsiva de notas */}
      <section className="card overflow-hidden" aria-label="Notas fiscais emitidas">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-base font-semibold text-[#14181f]">
              {props.initialInvoices.length === 0
                ? 'Você ainda não emitiu nenhuma NFS-e.'
                : 'Nenhuma nota encontrada para essa busca.'}
            </p>
            <p className="text-sm text-[#525866]">
              Clique no botão abaixo para emitir sua primeira nota em menos de 30 segundos.
            </p>
            <Link href="/app/emitir" className="btn-primary mt-2">
              <FilePlus2 className="w-4 h-4" aria-hidden="true" />
              Emitir primeira NFS-e
            </Link>
          </div>
        ) : (
          <div tabIndex={0} role="region" aria-label="Lista de notas fiscais" className="responsive-table-wrap">
            <table className="responsive-table">
              <thead>
                <tr>
                  <th scope="col">Nota / Cliente</th>
                  <th scope="col">Emissão</th>
                  <th scope="col">Valor</th>
                  <th scope="col">Status</th>
                  <th scope="col">XML</th>
                  <th scope="col">Ações rápidas</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((inv) => (
                  <tr key={inv.id}>
                    <th scope="row" className="text-left font-normal">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-[#f1efe8] text-[#14181f] tabular">
                          #{String(inv.numero).padStart(4, '0')}
                        </span>
                        <span className="font-semibold text-[#14181f]">{inv.tomadorNome}</span>
                      </div>
                      <p className="text-xs font-mono text-[#6e7582] mt-0.5 tabular">
                        {formatDocument(inv.tomadorDocumento)}
                      </p>
                    </th>
                    <td data-label="Emissão" className="text-sm text-[#525866] whitespace-nowrap">
                      {formatDateBR(inv.emitidoEm)}
                    </td>
                    <td data-label="Valor" className="font-mono font-semibold tabular text-[#14181f] whitespace-nowrap">
                      {formatBRL(inv.valorServicos)}
                    </td>
                    <td data-label="Status">
                      <StatusBadge status={inv.status} />
                    </td>
                    <td data-label="XML">
                      {inv.xmlStorageProvider === 'google_drive' && inv.driveWebViewLink ? (
                        <a
                          href={inv.driveWebViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0f6e56] hover:underline"
                        >
                          <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
                          Drive
                        </a>
                      ) : (
                        <a
                          href={`/api/invoices/${inv.id}/xml`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#525866] hover:text-[#14181f]"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          XML
                        </a>
                      )}
                    </td>
                    <td data-label="Ações">
                      <div className="flex items-center gap-1.5 flex-wrap justify-end sm:justify-start">
                        <a
                          href={`/nf/${inv.publicToken}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Abrir DANFSE / Imprimir PDF"
                          className="p-2 rounded-lg border border-[#e4e1d8] text-[#14181f] hover:bg-[#f1efe8]"
                        >
                          <ExternalLink className="w-4 h-4" aria-hidden="true" />
                          <span className="visually-hidden">Abrir nota #{inv.numero}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleWhatsapp(inv)}
                          title="Enviar link no WhatsApp"
                          className="p-2 rounded-lg border border-[#bdded3] bg-[#ecf6f2] text-[#0f6e56] hover:bg-[#d8efe7] cursor-pointer"
                        >
                          <MessageCircle className="w-4 h-4" aria-hidden="true" />
                          <span className="visually-hidden">Enviar nota #{inv.numero} no WhatsApp</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSendEmail(inv)}
                          title="Enviar por e-mail"
                          className="p-2 rounded-lg border border-[#e4e1d8] text-[#525866] hover:bg-[#f1efe8] cursor-pointer"
                        >
                          <Mail className="w-4 h-4" aria-hidden="true" />
                          <span className="visually-hidden">Enviar nota #{inv.numero} por e-mail</span>
                        </button>
                        {inv.status === 'autorizada' && (
                          <button
                            type="button"
                            onClick={() => setCancelTarget(inv)}
                            title="Cancelar nota"
                            className="p-2 rounded-lg border border-[#f5ccc8] text-[#b42318] hover:bg-[#fef3f2] cursor-pointer"
                          >
                            <XCircle className="w-4 h-4" aria-hidden="true" />
                            <span className="visually-hidden">Cancelar nota #{inv.numero}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Dialog Nativo de Cancelamento */}
      <NativeDialog
        open={Boolean(cancelTarget)}
        onClose={() => {
          setCancelTarget(null);
          setCancelMotivo('');
        }}
        title={cancelTarget ? `Cancelar NFS-e #${cancelTarget.numero}` : 'Cancelar nota'}
      >
        <form onSubmit={handleConfirmCancel} className="space-y-4">
          <p className="text-sm text-[#525866]">
            Confirma o cancelamento da nota emitida para{' '}
            <strong>{cancelTarget?.tomadorNome}</strong> no valor de{' '}
            <strong className="font-mono">{formatBRL(cancelTarget?.valorServicos)}</strong>?
          </p>
          <div>
            <label htmlFor="cancel-motivo" className="field-label">Motivo do cancelamento *</label>
            <textarea
              id="cancel-motivo"
              required
              minLength={5}
              value={cancelMotivo}
              onChange={(e) => setCancelMotivo(e.target.value)}
              placeholder="Ex: Emitida com valor incorreto / serviço substituído por nova nota."
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCancelTarget(null)}
              className="btn-secondary"
            >
              Voltar
            </button>
            <button
              type="submit"
              disabled={cancelling}
              className="btn-danger-outline bg-[#b42318] text-white border-[#b42318] hover:bg-[#912018]"
            >
              {cancelling ? 'Cancelando...' : 'Confirmar cancelamento'}
            </button>
          </div>
        </form>
      </NativeDialog>
    </div>
  );
}
