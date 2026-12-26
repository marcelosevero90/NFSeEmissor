'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Archive,
  Download,
  ExternalLink,
  FileText,
  LogOut,
  Search,
  Copy,
  Check,
  AlertTriangle,
  Users,
  ReceiptText,
  TrendingUp,
  ShieldAlert,
  Building2,
  Loader2,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { StatusBadge } from './StatusBadge';
import { NativeDialog } from './NativeDialog';
import { formatBRL, formatCnpj, formatDateBR, formatDocument } from '@/lib/validators';
import { notifyNavigationStart } from './NavigationProgress';

interface ClientRow {
  id: string;
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  cidade: string | null;
  uf: string | null;
  regimeTributario: string;
  ambienteFiscal: string;
  notasAutorizadasMes: number;
  notasCanceladasMes: number;
  faturamentoMes: number;
  issMes: number;
  retencoesMes: number;
  totalYear: number;
  limitValue: number;
  annualPct: number;
  totalNotasHistorico: number;
  certificadoValidade: string | null;
  certDaysLeft: number | null;
}

interface ClientInvoice {
  id: string;
  numero: number;
  competencia: string;
  status: string;
  ambiente: string;
  tomadorNome: string;
  tomadorDocumento: string;
  codigoLc116: string;
  valorServicos: number;
  valorIss: number;
  valorLiquido: number;
  publicToken: string;
  emitidoEm: string;
  pagoEm: string | null;
}

const REGIME_LABEL: Record<string, string> = {
  mei: 'MEI',
  simples_nacional: 'Simples Nacional',
  lucro_presumido: 'Lucro Presumido',
  lucro_real: 'Lucro Real',
};

export function ContadorPortalClient(props: {
  accountant: {
    codigo: string;
    nomeEscritorio: string;
    documento: string;
    crc: string | null;
    email: string;
  };
  userName: string;
  hasOwnCompanies: boolean;
  selectedCompetencia: string;
  availableCompetencias: string[];
  kpis: {
    totalClientes: number;
    clientesComEmissaoMes: number;
    notasAutorizadasMes: number;
    notasCanceladasMes: number;
    faturamentoMes: number;
    faturamentoAno: number;
    issMes: number;
    retencoesMes: number;
    alertasCert: number;
    alertasTeto: number;
  };
  monthlySeries: Array<{ competencia: string; notas: number; valor: number }>;
  clients: ClientRow[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const [selectedClient, setSelectedClient] = useState<ClientRow | null>(null);
  const [clientInvoices, setClientInvoices] = useState<ClientInvoice[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [invFilterComp, setInvFilterComp] = useState(props.selectedCompetencia);

  const filteredClients = props.clients.filter((c) => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    return (
      c.razaoSocial.toLowerCase().includes(q) ||
      (c.nomeFantasia ?? '').toLowerCase().includes(q) ||
      (digits && c.cnpj.includes(digits)) ||
      (c.cidade ?? '').toLowerCase().includes(q)
    );
  });

  const alertClients = props.clients.filter(
    (c) => (c.certDaysLeft !== null && c.certDaysLeft <= 30) || c.annualPct >= 75
  );

  const maxMonthlyVal = Math.max(1, ...props.monthlySeries.map((m) => m.valor));

  async function openClientInvoices(client: ClientRow, comp?: string) {
    const targetComp = comp ?? props.selectedCompetencia;
    setSelectedClient(client);
    setInvFilterComp(targetComp);
    setLoadingInvoices(true);
    try {
      const qs = new URLSearchParams({ companyId: client.id });
      if (targetComp !== 'todas') qs.set('competencia', targetComp);
      const res = await fetch(`/api/contador/portal/client-invoices?${qs.toString()}`);
      const d = await res.json();
      setClientInvoices(d.invoices ?? []);
    } finally {
      setLoadingInvoices(false);
    }
  }

  async function handleLogout() {
    notifyNavigationStart('Saindo...');
    await fetch('/api/contador/auth/logout', { method: 'POST' });
    router.push('/contador/entrar');
    router.refresh();
  }

  return (
    <div className="min-h-dvh bg-[#f7f6f2] text-[#14181f]">
      {/* Cabeçalho */}
      <header className="sticky top-0 z-20 bg-white border-b border-[#e4e1d8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo href="/contador" compact />
            <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3] shrink-0">
              Portal do Contador
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(props.accountant.codigo).catch(() => {});
                setCopiedCode(true);
                window.setTimeout(() => setCopiedCode(false), 2500);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#faf9f5] border border-[#dcd7cb] text-xs font-mono font-bold text-[#0f6e56] hover:bg-[#ecf6f2] cursor-pointer"
              title="Copiar código para enviar aos clientes"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {props.accountant.codigo}
            </button>
            {props.hasOwnCompanies && (
              <Link
                href="/app"
                className="hidden sm:inline-flex btn-secondary min-h-[36px] px-3 text-xs"
              >
                <Building2 className="w-3.5 h-3.5" />
                Minha empresa
              </Link>
            )}
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sair"
              className="p-2 rounded-lg text-[#525866] hover:bg-[#f1efe8] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Topo com título, competência e download geral */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {props.accountant.nomeEscritorio}
            </h1>
            <p className="text-sm text-[#525866]">
              Código de vínculo: <strong className="font-mono text-[#0f6e56]">{props.accountant.codigo}</strong>
              {props.accountant.crc ? ` • CRC ${props.accountant.crc}` : ''} • Olá, {props.userName.split(' ')[0]}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filtrar competência"
              value={props.selectedCompetencia}
              onChange={(e) => {
                notifyNavigationStart(`Carregando ${e.target.value}...`);
                router.push(`/contador?competencia=${encodeURIComponent(e.target.value)}`);
              }}
              className="input-field min-h-[42px] text-sm font-mono w-auto"
            >
              {props.availableCompetencias.map((c) => (
                <option key={c} value={c}>
                  Mês {c}
                </option>
              ))}
            </select>

            {props.clients.length > 0 && (
              <a
                href={`/api/contador/portal/export?competencia=${encodeURIComponent(props.selectedCompetencia)}`}
                className="btn-primary min-h-[42px] text-sm"
              >
                <Archive className="w-4 h-4" aria-hidden="true" />
                ZIP da carteira ({props.selectedCompetencia})
              </a>
            )}
          </div>
        </div>

        {/* KPIs da Carteira */}
        <section aria-label="Resumo analítico da carteira" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="card p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#6e7582]">
              Clientes vinculados
              <Users className="w-4 h-4 text-[#0f6e56]" aria-hidden="true" />
            </div>
            <p className="text-2xl font-bold font-mono tabular mt-1.5">{props.kpis.totalClientes}</p>
            <p className="text-xs text-[#525866] mt-1">
              {props.kpis.clientesComEmissaoMes} emitiram em {props.selectedCompetencia}
            </p>
          </div>

          <div className="card p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#6e7582]">
              Notas no mês
              <ReceiptText className="w-4 h-4 text-[#0f6e56]" aria-hidden="true" />
            </div>
            <p className="text-2xl font-bold font-mono tabular mt-1.5">
              {props.kpis.notasAutorizadasMes}
            </p>
            <p className="text-xs text-[#525866] mt-1">
              {props.kpis.notasCanceladasMes} cancelada(s) no período
            </p>
          </div>

          <div className="card p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#6e7582]">
              Faturamento do mês
              <TrendingUp className="w-4 h-4 text-[#0f6e56]" aria-hidden="true" />
            </div>
            <p className="text-xl sm:text-2xl font-bold font-mono tabular text-[#0f6e56] mt-1.5">
              {formatBRL(props.kpis.faturamentoMes)}
            </p>
            <p className="text-xs text-[#525866] mt-1">
              Ano: <span className="font-mono">{formatBRL(props.kpis.faturamentoAno)}</span>
            </p>
          </div>

          <div className="card p-4 sm:p-5">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#6e7582]">
              ISS + Retenções
              <ShieldAlert
                className={`w-4 h-4 ${
                  props.kpis.alertasCert + props.kpis.alertasTeto > 0
                    ? 'text-[#9a5b00]'
                    : 'text-[#0f6e56]'
                }`}
                aria-hidden="true"
              />
            </div>
            <p className="text-xl sm:text-2xl font-bold font-mono tabular mt-1.5">
              {formatBRL(props.kpis.issMes)}
            </p>
            <p className="text-xs text-[#525866] mt-1">
              Fed.: <span className="font-mono">{formatBRL(props.kpis.retencoesMes)}</span> •{' '}
              <strong>{props.kpis.alertasCert + props.kpis.alertasTeto}</strong> alerta(s)
            </p>
          </div>
        </section>

        {/* Evolução dos últimos 6 meses + Alertas */}
        <div className="grid lg:grid-cols-12 gap-5">
          <section className="card p-5 lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#525866]">
                Evolução da carteira (últimos 6 meses)
              </h2>
              <span className="text-xs text-[#6e7582]">Notas autorizadas</span>
            </div>
            <div className="grid grid-cols-6 gap-2 sm:gap-4 items-end h-44 pt-4">
              {props.monthlySeries.map((m) => {
                const heightPct = m.valor > 0 ? Math.max(10, Math.round((m.valor / maxMonthlyVal) * 100)) : 4;
                const isSelected = m.competencia === props.selectedCompetencia;
                return (
                  <button
                    key={m.competencia}
                    type="button"
                    onClick={() => {
                      notifyNavigationStart(`Carregando ${m.competencia}...`);
                      router.push(`/contador?competencia=${encodeURIComponent(m.competencia)}`);
                    }}
                    className="flex flex-col items-center justify-end h-full gap-1.5 cursor-pointer group"
                    title={`${m.competencia}: ${formatBRL(m.valor)} (${m.notas} notas)`}
                  >
                    <span className="text-[10px] font-mono text-[#525866] font-semibold">
                      {m.notas} {m.notas === 1 ? 'NF' : 'NFs'}
                    </span>
                    <div className="w-full max-w-[52px] flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-md transition-all ${
                          isSelected
                            ? 'bg-[#0f6e56]'
                            : m.valor > 0
                            ? 'bg-[#8ec9b7] group-hover:bg-[#0f6e56]'
                            : 'bg-[#e4e1d8]'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span
                      className={`text-[10px] font-mono ${
                        isSelected ? 'font-bold text-[#0f6e56]' : 'text-[#6e7582]'
                      }`}
                    >
                      {m.competencia.slice(5)}/{m.competencia.slice(2, 4)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="card p-5 lg:col-span-5 space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#525866]">
              Alertas da carteira
            </h2>
            {alertClients.length === 0 ? (
              <div className="p-5 rounded-lg bg-[#ecf6f2] border border-[#bdded3] text-sm text-[#0f6e56]">
                Tudo em ordem! Nenhum Certificado A1 perto de vencer e nenhum cliente acima de 75% do limite anual.
              </div>
            ) : (
              <ul className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                {alertClients.map((c) => (
                  <li
                    key={c.id}
                    className="p-3 rounded-lg bg-[#fef6e7] border border-[#f3d9a8] text-xs space-y-1"
                  >
                    <p className="font-bold text-[#14181f] truncate">
                      {c.nomeFantasia || c.razaoSocial}
                    </p>
                    {c.certDaysLeft !== null && c.certDaysLeft <= 30 && (
                      <p className="inline-flex items-center gap-1 text-[#b42318] font-medium mr-3">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {c.certDaysLeft <= 0
                          ? 'Certificado A1 vencido'
                          : `Certificado A1 vence em ${c.certDaysLeft}d`}
                      </p>
                    )}
                    {c.annualPct >= 75 && (
                      <p className="text-[#7a4700] font-medium">
                        {c.annualPct}% do teto anual ({formatBRL(c.totalYear)})
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Lista de clientes vinculados */}
        <section className="card overflow-hidden">
          <div className="p-4 border-b border-[#e4e1d8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#525866]">
              Clientes vinculados ({filteredClients.length})
            </h2>
            <search className="relative flex-1 max-w-sm">
              <Search
                className="w-4 h-4 text-[#6e7582] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar empresa, CNPJ ou cidade..."
                className="input-field pl-10 min-h-[40px] text-sm"
              />
            </search>
          </div>

          {props.clients.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-base font-semibold text-[#14181f]">
                Nenhum cliente vinculado ainda.
              </p>
              <p className="text-sm text-[#525866] max-w-lg mx-auto">
                Peça para seus clientes que usam o Selo NFS abrirem <strong>Ajustes → Contador cadastrado</strong> e buscarem pelo seu código{' '}
                <strong className="font-mono text-[#0f6e56]">{props.accountant.codigo}</strong> ou pelo nome do seu escritório.
              </p>
            </div>
          ) : (
            <div className="responsive-table-wrap">
              <table className="responsive-table">
                <thead>
                  <tr>
                    <th scope="col">Empresa / CNPJ</th>
                    <th scope="col">Regime</th>
                    <th scope="col">Notas ({props.selectedCompetencia})</th>
                    <th scope="col">Faturamento</th>
                    <th scope="col">Cert. A1</th>
                    <th scope="col">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredClients.map((c) => (
                    <tr key={c.id}>
                      <th scope="row" className="text-left font-normal">
                        <p className="font-semibold text-[#14181f]">
                          {c.nomeFantasia || c.razaoSocial}
                        </p>
                        <p className="text-xs font-mono text-[#6e7582]">
                          {formatCnpj(c.cnpj)}
                          {c.cidade ? ` • ${c.cidade}/${c.uf}` : ''}
                        </p>
                      </th>
                      <td data-label="Regime" className="text-xs text-[#525866]">
                        {REGIME_LABEL[c.regimeTributario] || c.regimeTributario}
                        <span className="block font-mono text-[11px] text-[#6e7582]">
                          Ano: {c.annualPct}%
                        </span>
                      </td>
                      <td data-label="Notas" className="font-mono text-sm tabular">
                        <strong>{c.notasAutorizadasMes}</strong>
                        {c.notasCanceladasMes > 0 && (
                          <span className="text-xs text-[#b42318] block">
                            {c.notasCanceladasMes} canc.
                          </span>
                        )}
                      </td>
                      <td data-label="Faturamento" className="font-mono font-semibold tabular text-[#0f6e56]">
                        {formatBRL(c.faturamentoMes)}
                      </td>
                      <td data-label="Cert. A1" className="text-xs">
                        {c.certDaysLeft === null ? (
                          <span className="text-[#6e7582]">Não enviado</span>
                        ) : c.certDaysLeft <= 0 ? (
                          <span className="font-semibold text-[#b42318]">Vencido</span>
                        ) : c.certDaysLeft <= 30 ? (
                          <span className="font-semibold text-[#9a5b00]">
                            Vence em {c.certDaysLeft}d
                          </span>
                        ) : (
                          <span className="text-[#0f6e56]">
                            OK ({formatDateBR(c.certificadoValidade)})
                          </span>
                        )}
                      </td>
                      <td data-label="Ações">
                        <div className="flex flex-wrap items-center gap-1.5 justify-end sm:justify-start">
                          <button
                            type="button"
                            onClick={() => openClientInvoices(c)}
                            className="btn-primary min-h-[34px] px-3 text-xs"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Notas / DANFSE
                          </button>
                          <a
                            href={`/api/contador/portal/export?companyId=${encodeURIComponent(c.id)}&competencia=${encodeURIComponent(props.selectedCompetencia)}`}
                            className="btn-secondary min-h-[34px] px-2.5 text-xs"
                            title="Baixar ZIP do mês"
                          >
                            <Archive className="w-3.5 h-3.5" />
                            ZIP
                          </a>
                          <a
                            href={`/api/contador/portal/export?companyId=${encodeURIComponent(c.id)}&all=1`}
                            className="btn-secondary min-h-[34px] px-2.5 text-xs"
                            title="Baixar todos os XMLs históricos"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Todos
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Modal com notas do cliente (DANFSE + PDF + XML) */}
      <NativeDialog
        open={Boolean(selectedClient)}
        onClose={() => setSelectedClient(null)}
        title={
          selectedClient
            ? `Notas — ${selectedClient.nomeFantasia || selectedClient.razaoSocial}`
            : 'Notas do cliente'
        }
        maxWidth="760px"
      >
        {selectedClient && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-mono text-[#525866]">
                CNPJ {formatCnpj(selectedClient.cnpj)}
              </p>
              <select
                value={invFilterComp}
                onChange={(e) => openClientInvoices(selectedClient, e.target.value)}
                className="input-field min-h-[36px] text-xs font-mono w-auto"
              >
                <option value="todas">Todos os meses</option>
                {props.availableCompetencias.map((c) => (
                  <option key={c} value={c}>
                    Mês {c}
                  </option>
                ))}
              </select>
            </div>

            {loadingInvoices ? (
              <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#525866]">
                <Loader2 className="w-4 h-4 animate-spin text-[#0f6e56]" />
                Carregando notas...
              </div>
            ) : clientInvoices.length === 0 ? (
              <div className="py-8 text-center text-sm text-[#525866]">
                Nenhuma nota fiscal encontrada neste período.
              </div>
            ) : (
              <div className="max-h-[420px] overflow-y-auto divide-y divide-[#e4e1d8] border border-[#e4e1d8] rounded-lg">
                {clientInvoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#f1efe8]">
                          #{String(inv.numero).padStart(4, '0')}
                        </span>
                        <span className="text-sm font-semibold truncate">{inv.tomadorNome}</span>
                        <StatusBadge status={inv.status} />
                      </div>
                      <p className="text-xs font-mono text-[#6e7582] mt-1">
                        {formatDocument(inv.tomadorDocumento)} • {formatDateBR(inv.emitidoEm)} •{' '}
                        <strong className="text-[#0f6e56]">{formatBRL(inv.valorServicos)}</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={`/nf/${inv.publicToken}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary min-h-[34px] px-2.5 text-xs"
                        title="Abrir página da nota"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        DANFSE
                      </a>
                      <a
                        href={`/api/contador/portal/invoice-file?invoiceId=${encodeURIComponent(inv.id)}&type=danfse`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary min-h-[34px] px-2.5 text-xs"
                        title="Baixar PDF"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        PDF
                      </a>
                      <a
                        href={`/api/contador/portal/invoice-file?invoiceId=${encodeURIComponent(inv.id)}&type=xml`}
                        className="btn-primary min-h-[34px] px-2.5 text-xs"
                        title="Baixar XML"
                      >
                        <Download className="w-3.5 h-3.5" />
                        XML
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </NativeDialog>
    </div>
  );
}
