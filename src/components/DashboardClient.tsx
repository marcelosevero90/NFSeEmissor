'use client';

import { useEffect, useState } from 'react';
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
  Loader2,
  Check,
  CheckCircle2,
  AlertCircle,
  Copy,
  FileText,
  CreditCard,
  ShieldCheck,
  CalendarClock,
  TrendingUp,
  BadgeCheck,
} from 'lucide-react';
import { formatBRL, formatDateBR, formatDocument } from '@/lib/validators';
import { StatusBadge } from './StatusBadge';
import { NativeDialog } from './NativeDialog';
import { ImpulsoVendasPromo } from './ImpulsoVendasPromo';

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
  publicToken: string;
  pixPayload?: string | null;
  pagoEm?: string | null;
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
  isReadOnly?: boolean;
  pendingRecurringCount?: number;
  annualStats?: {
    year: string;
    totalYear: number;
    limitValue: number;
    limitLabel: string;
  };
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
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [cancelTarget, setCancelTarget] = useState<DashboardInvoice | null>(null);
  const [cancelCodigoMotivo, setCancelCodigoMotivo] = useState<'1' | '2' | '9'>('1');
  const [cancelMotivo, setCancelMotivo] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelStep, setCancelStep] = useState(0);
  const [cancelOverlay, setCancelOverlay] = useState<{
    state: 'idle' | 'processing' | 'success' | 'error';
    numero?: number;
    message?: string;
  }>({ state: 'idle' });
  const [sendingZip, setSendingZip] = useState(false);
  const [paidOverrides, setPaidOverrides] = useState<Record<string, string | null>>({});

  async function handleTogglePaid(inv: DashboardInvoice) {
    const currentPaid =
      inv.id in paidOverrides ? paidOverrides[inv.id] : (inv.pagoEm ?? null);
    const nextPaid = !currentPaid;
    try {
      const res = await fetch(`/api/invoices/${inv.id}/payment-status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paid: nextPaid }),
      });
      const d = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: d.error || 'Não foi possível atualizar o status de recebimento.' });
        return;
      }
      setPaidOverrides((prev) => ({ ...prev, [inv.id]: d.pagoEm ?? null }));
    } catch {
      setFeedback({ type: 'error', text: 'Falha ao atualizar status de pagamento.' });
    }
  }

  useEffect(() => {
    if (cancelOverlay.state !== 'processing') return;
    const t1 = window.setTimeout(() => setCancelStep(1), 900);
    const t2 = window.setTimeout(() => setCancelStep(2), 2600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [cancelOverlay.state]);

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
      setFeedback({ type: 'error', text: d.error || 'Erro ao enviar e-mail.' });
      return;
    }
    setFeedback({
      type: 'success',
      text: d.sent
        ? `NFS-e nº ${inv.numero} enviada para ${email} com PDF e XML anexados. Avise seu cliente para conferir também a caixa de Spam/Lixo Eletrônico caso não localize na caixa de entrada.`
        : `E-mail preparado para ${email} (configure RESEND_API_KEY ou SMTP para envio real).`,
    });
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
      setFeedback({
        type: 'success',
        text: `Link da NFS-e nº ${inv.numero} disparado automaticamente via WhatsApp.`,
      });
    } else if (d.shareUrl) {
      window.open(d.shareUrl, '_blank', 'noopener,noreferrer');
    }
  }

  async function handleSendAccountant() {
    setSendingZip(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/invoices/export-month', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ competencia: props.competencia }),
      });
      const d = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: d.error || 'Erro ao enviar pacote.' });
        return;
      }
      setFeedback({
        type: 'success',
        text: d.sent
          ? `Pacote com ${d.count} XMLs enviado para o contador. Caso não apareça na caixa de entrada, oriente a verificar a pasta de Spam/Lixo Eletrônico.`
          : `Pacote com ${d.count} XMLs preparado (configure e-mail transacional para disparo automático ou baixe o .zip ao lado).`,
      });
    } finally {
      setSendingZip(false);
    }
  }

  async function handleConfirmCancel(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelTarget) return;
    const target = cancelTarget;
    const motivoTrim = cancelMotivo.trim();
    if (motivoTrim.length < 15) {
      setCancelOverlay({
        state: 'error',
        numero: target.numero,
        message: 'Informe uma justificativa com pelo menos 15 caracteres (exigência da Receita Federal).',
      });
      return;
    }

    setCancelTarget(null);
    setCancelling(true);
    setCancelStep(0);
    setCancelOverlay({ state: 'processing', numero: target.numero });
    setFeedback(null);

    try {
      const res = await fetch(`/api/invoices/${target.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ motivo: motivoTrim, codigoMotivo: cancelCodigoMotivo }),
      });
      let d: { error?: string } = {};
      try {
        d = await res.json();
      } catch {
        d = { error: `Resposta inválida do servidor (HTTP ${res.status}).` };
      }
      if (!res.ok) {
        const msg = d.error || 'Erro ao cancelar nota fiscal.';
        setFeedback({ type: 'error', text: msg });
        setCancelOverlay({ state: 'error', numero: target.numero, message: msg });
        return;
      }
      setCancelMotivo('');
      setCancelCodigoMotivo('1');
      setFeedback({ type: 'success', text: `NFS-e nº ${target.numero} cancelada com sucesso.` });
      setCancelOverlay({
        state: 'success',
        numero: target.numero,
        message: `A NFS-e nº ${target.numero} foi cancelada na Sefin Nacional e a cópia foi arquivada na pasta Canceladas.`,
      });
      router.refresh();
    } catch {
      const msg = 'Falha de comunicação ao solicitar o cancelamento. Tente novamente.';
      setFeedback({ type: 'error', text: msg });
      setCancelOverlay({ state: 'error', numero: target.numero, message: msg });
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
            {props.isReadOnly && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap bg-[#fef3f2] text-[#b42318] border-[#f5ccc8]">
                <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                Arquivo Fiscal (Somente leitura)
              </span>
            )}
          </div>
          <p className="text-sm text-[#525866] mt-0.5">
            {props.isReadOnly
              ? 'Consulta e download do histórico fiscal liberados. Emissões e cadastros estão bloqueados.'
              : (
                <>
                  Competência atual: <span className="font-mono">{props.competencia}</span>
                </>
              )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {props.isReadOnly ? (
            <>
              <a
                href="/api/invoices/export-month?all=1"
                className="btn-secondary text-sm"
              >
                <Archive className="w-4 h-4" aria-hidden="true" />
                Baixar todos os XMLs (.zip)
              </a>
              <a
                href="/api/lgpd/export"
                className="btn-secondary text-sm"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Exportar dados (LGPD)
              </a>
              <Link href="/planos" className="btn-primary text-sm">
                <CreditCard className="w-4 h-4" aria-hidden="true" />
                Reativar plano
              </Link>
            </>
          ) : (
            <>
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
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`p-3.5 rounded-lg border text-sm flex items-center justify-between gap-3 ${
            feedback.type === 'error'
              ? 'bg-[#fef3f2] border-[#f5ccc8] text-[#b42318]'
              : 'bg-[#ecf6f2] border-[#bdded3] text-[#0f6e56]'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold underline cursor-pointer shrink-0"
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

      {/* Lembrete de notas recorrentes prontas este mês */}
      {!props.isReadOnly && (props.pendingRecurringCount ?? 0) > 0 && (
        <section className="p-4 rounded-xl bg-[#ecf6f2] border border-[#bdded3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CalendarClock className="w-5 h-5 text-[#0f6e56] shrink-0" aria-hidden="true" />
            <p className="text-sm text-[#14181f]">
              Você tem{' '}
              <strong>
                {props.pendingRecurringCount}{' '}
                {props.pendingRecurringCount === 1
                  ? 'nota recorrente pronta'
                  : 'notas recorrentes prontas'}
              </strong>{' '}
              para emitir em <span className="font-mono font-semibold">{props.competencia}</span>.
            </p>
          </div>
          <Link href="/app/recorrentes" className="btn-primary min-h-[38px] px-4 text-xs sm:text-sm shrink-0">
            Revisar e emitir
          </Link>
        </section>
      )}

      {/* Termômetro anual de faturamento */}
      {props.annualStats && props.annualStats.limitValue > 0 && (() => {
        const annualPct = Math.min(
          100,
          Math.round((props.annualStats.totalYear / props.annualStats.limitValue) * 100)
        );
        const barColor =
          annualPct >= 90 ? 'bg-[#b42318]' : annualPct >= 75 ? 'bg-[#9a5b00]' : 'bg-[#0f6e56]';
        return (
          <section className="card p-4 sm:p-5 space-y-2.5" aria-label="Termômetro anual de faturamento">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#525866]">
                <TrendingUp className="w-4 h-4 text-[#0f6e56]" aria-hidden="true" />
                Termômetro anual ({props.annualStats.year}) — {props.annualStats.limitLabel}
              </div>
              <span className="font-mono text-xs font-semibold tabular text-[#14181f]">
                {formatBRL(props.annualStats.totalYear)} / {formatBRL(props.annualStats.limitValue)} ({annualPct}%)
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#e4e1d8] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${barColor}`}
                style={{ width: `${annualPct}%` }}
              />
            </div>
            {annualPct >= 75 && (
              <p className="text-xs text-[#7a4700]">
                Atenção: você já atingiu <strong>{annualPct}%</strong> do limite de referência deste ano. Avalie com seu contador.
              </p>
            )}
          </section>
        );
      })()}

      {/* Barra de fechamento mensal + busca */}
      <div className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <search className="relative flex-1 max-w-md">
          <label htmlFor="search-invoices" className="visually-hidden">Buscar notas por número, cliente ou documento</label>
          <Search className="w-4 h-4 text-[#6e7582] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            id="search-invoices"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por número, cliente ou CNPJ/CPF..."
            className="input-field pl-10 min-h-[42px]"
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
          <a
            href="/api/invoices/export-month?all=1"
            className="btn-secondary min-h-[40px] text-xs sm:text-sm"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Baixar todos (.zip)
          </a>
          {!props.isReadOnly && (
            <button
              type="button"
              disabled={sendingZip}
              onClick={handleSendAccountant}
              className="btn-secondary min-h-[40px] text-xs sm:text-sm"
            >
              <Mail className="w-4 h-4" aria-hidden="true" />
              {sendingZip ? 'Enviando...' : 'Enviar ao contador'}
            </button>
          )}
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
            {props.isReadOnly ? (
              <>
                <p className="text-sm text-[#525866]">
                  Sua conta está no modo Arquivo Fiscal (somente leitura). Reative um plano para voltar a emitir notas fiscais.
                </p>
                <Link href="/planos" className="btn-primary mt-2">
                  <CreditCard className="w-4 h-4" aria-hidden="true" />
                  Reativar plano
                </Link>
              </>
            ) : (
              <>
                <p className="text-sm text-[#525866]">
                  Clique no botão abaixo para emitir sua primeira nota em menos de 30 segundos.
                </p>
                <Link href="/app/emitir" className="btn-primary mt-2">
                  <FilePlus2 className="w-4 h-4" aria-hidden="true" />
                  Emitir primeira NFS-e
                </Link>
              </>
            )}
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
                      {(() => {
                        const isPaid = Boolean(
                          inv.id in paidOverrides ? paidOverrides[inv.id] : inv.pagoEm
                        );
                        return (
                          <div className="flex flex-col items-end sm:items-start gap-1">
                            <StatusBadge status={inv.status} />
                            {isPaid && inv.status === 'autorizada' && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#0f6e56]">
                                <BadgeCheck className="w-3 h-3" aria-hidden="true" />
                                Recebida
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td data-label="XML">
                      <a
                        href={`/api/invoices/${inv.id}/xml`}
                        title={
                          inv.xmlStorageProvider === 'google_drive'
                            ? 'Baixar XML (arquivado com segurança na nuvem)'
                            : 'Baixar XML'
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#0f6e56] hover:underline"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        XML
                        {inv.xmlStorageProvider === 'google_drive' && (
                          <HardDrive className="w-3 h-3 text-[#6e7582]" aria-hidden="true" />
                        )}
                      </a>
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
                        {props.isReadOnly ? (
                          <a
                            href={`/api/invoices/${inv.id}/danfse`}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Baixar PDF (DANFSE)"
                            className="p-2 rounded-lg border border-[#bdded3] bg-[#ecf6f2] text-[#0f6e56] hover:bg-[#d8efe7]"
                          >
                            <FileText className="w-4 h-4" aria-hidden="true" />
                            <span className="visually-hidden">Baixar PDF da nota #{inv.numero}</span>
                          </a>
                        ) : (
                          <>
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
                            <Link
                              href={`/app/emitir?repetir=${inv.id}`}
                              title="Copiar NF (emitir nova nota com os mesmos dados)"
                              className="p-2 rounded-lg border border-[#e4e1d8] text-[#14181f] hover:bg-[#f1efe8]"
                            >
                              <Copy className="w-4 h-4" aria-hidden="true" />
                              <span className="visually-hidden">Copiar NF #{inv.numero}</span>
                            </Link>
                            {inv.status === 'autorizada' && (
                              <button
                                type="button"
                                onClick={() => handleTogglePaid(inv)}
                                title={
                                  (inv.id in paidOverrides ? paidOverrides[inv.id] : inv.pagoEm)
                                    ? 'Desmarcar recebimento'
                                    : 'Marcar como recebida (Pix/pagamento)'
                                }
                                className={`p-2 rounded-lg border cursor-pointer ${
                                  (inv.id in paidOverrides ? paidOverrides[inv.id] : inv.pagoEm)
                                    ? 'border-[#0f6e56] bg-[#0f6e56] text-white'
                                    : 'border-[#e4e1d8] text-[#525866] hover:bg-[#ecf6f2] hover:text-[#0f6e56]'
                                }`}
                              >
                                <BadgeCheck className="w-4 h-4" aria-hidden="true" />
                                <span className="visually-hidden">Marcar recebimento da nota #{inv.numero}</span>
                              </button>
                            )}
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
                          </>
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

      {!props.isReadOnly && <ImpulsoVendasPromo variant="banner" />}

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
            <label htmlFor="cancel-cod-motivo" className="field-label">Tipo do motivo *</label>
            <select
              id="cancel-cod-motivo"
              value={cancelCodigoMotivo}
              onChange={(e) => setCancelCodigoMotivo(e.target.value as '1' | '2' | '9')}
              className="input-field"
            >
              <option value="1">1 — Erro na emissão</option>
              <option value="2">2 — Serviço não prestado</option>
              <option value="9">9 — Outros</option>
            </select>
          </div>
          <div>
            <label htmlFor="cancel-motivo" className="field-label">Justificativa do cancelamento *</label>
            <span className="field-hint">Mínimo de 15 caracteres (exigência da Receita Federal).</span>
            <textarea
              id="cancel-motivo"
              required
              minLength={15}
              maxLength={255}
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

      {/* Overlay bloqueante de acompanhamento e resultado do cancelamento */}
      {cancelOverlay.state !== 'idle' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-overlay-title"
          className="fixed inset-0 z-50 bg-[#14181f]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#e4e1d8] rounded-xl shadow-[0_24px_60px_rgba(20,24,31,0.22)] w-full max-w-md p-6 space-y-5">
            {cancelOverlay.state === 'processing' && (
              <>
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-[#fef3f2] border border-[#f5ccc8] flex items-center justify-center shrink-0">
                    <Loader2 className="w-5 h-5 text-[#b42318] animate-spin" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="cancel-overlay-title" className="text-lg font-bold text-[#14181f]">
                      Cancelando NFS-e #{cancelOverlay.numero}...
                    </h2>
                    <p className="text-xs text-[#6e7582]">
                      Aguarde alguns segundos. Não feche esta página.
                    </p>
                  </div>
                </div>
                <ol className="space-y-2.5 text-sm">
                  {[
                    'Assinando evento de cancelamento (e101101) com Certificado A1',
                    'Transmitindo cancelamento na Sefin Nacional',
                    'Atualizando painel e arquivando cópia no Google Drive',
                  ].map((label, idx) => {
                    const done = cancelStep > idx;
                    const active = cancelStep === idx;
                    return (
                      <li
                        key={label}
                        className={`flex items-center gap-2.5 p-2.5 rounded-lg border ${
                          done
                            ? 'bg-[#ecf6f2] border-[#bdded3] text-[#0f6e56]'
                            : active
                            ? 'bg-[#faf9f5] border-[#dcd7cb] text-[#14181f] font-medium'
                            : 'bg-white border-[#eeebe3] text-[#8a909b]'
                        }`}
                      >
                        {done ? (
                          <Check className="w-4 h-4 shrink-0 text-[#0f6e56]" aria-hidden="true" />
                        ) : active ? (
                          <Loader2 className="w-4 h-4 shrink-0 animate-spin text-[#b42318]" aria-hidden="true" />
                        ) : (
                          <span className="w-2 h-2 mx-1 rounded-full bg-[#cfc9bc] shrink-0" aria-hidden="true" />
                        )}
                        <span className="text-xs sm:text-sm">{label}</span>
                      </li>
                    );
                  })}
                </ol>
              </>
            )}

            {cancelOverlay.state === 'success' && (
              <>
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-full bg-[#ecf6f2] border border-[#bdded3] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5 text-[#0f6e56]" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="cancel-overlay-title" className="text-lg font-bold text-[#14181f]">
                      NFS-e #{cancelOverlay.numero} cancelada!
                    </h2>
                    <p className="text-xs text-[#6e7582]">
                      Evento registrado com sucesso na Receita Federal.
                    </p>
                  </div>
                </div>
                <div
                  role="status"
                  className="p-3.5 rounded-lg bg-[#ecf6f2] border border-[#bdded3] text-xs sm:text-sm text-[#0f6e56] leading-relaxed"
                >
                  {cancelOverlay.message}
                </div>
                <button
                  type="button"
                  onClick={() => setCancelOverlay({ state: 'idle' })}
                  className="btn-primary w-full text-sm"
                >
                  Fechar
                </button>
              </>
            )}

            {cancelOverlay.state === 'error' && (
              <>
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-full bg-[#fef3f2] border border-[#f5ccc8] flex items-center justify-center shrink-0">
                    <AlertCircle className="w-5 h-5 text-[#b42318]" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="cancel-overlay-title" className="text-lg font-bold text-[#14181f]">
                      Não foi possível cancelar a NFS-e
                    </h2>
                    <p className="text-xs text-[#6e7582]">
                      Veja o motivo retornado abaixo:
                    </p>
                  </div>
                </div>
                <div
                  role="alert"
                  className="p-3.5 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-xs sm:text-sm text-[#b42318] break-words leading-relaxed max-h-56 overflow-y-auto"
                >
                  {cancelOverlay.message}
                </div>
                <button
                  type="button"
                  onClick={() => setCancelOverlay({ state: 'idle' })}
                  className="btn-primary w-full text-sm"
                >
                  Entendi, fechar
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
