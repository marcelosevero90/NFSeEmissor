'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  ShieldOff,
  KeyRound,
  Copy,
  RefreshCw,
  Ban,
  Settings2,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { NativeDialog } from './NativeDialog';
import { formatBRL, formatCnpj, formatDateBR, formatDateTimeBR } from '@/lib/validators';

interface PlanRow {
  id: string;
  name: string;
  priceCents: number;
  monthlyLimit: number;
}

interface CompanyAdminRow {
  id: string;
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  cidade: string | null;
  uf: string | null;
  blockedAt: string | null;
  createdAt: string;
  owner: { id: string; name: string; email: string } | null;
  usageMonth: number;
  subscription: {
    id: string;
    planId: string;
    planName: string;
    priceCents: number;
    status: string;
    effectiveStatus: string;
    provider: string;
    monthlyLimit: number;
    currentPeriodEnd: string;
    daysRemaining: number | null;
  } | null;
}

interface UserAdminRow {
  id: string;
  name: string;
  email: string;
  emailVerifiedAt: string | null;
  isSuperAdmin: boolean;
  blockedAt: string | null;
  createdAt: string;
  companiesCount: number;
}

interface PaymentAdminRow {
  id: string;
  companyId: string;
  companyName: string;
  companyCnpj: string;
  planId: string;
  planName: string;
  amountCents: number;
  status: string;
  provider: string;
  dueDate: string | null;
  paidAt: string | null;
  notes: string | null;
  createdAt: string;
}

interface OverviewData {
  competencia: string;
  kpis: {
    mrrCents: number;
    receivedMonthCents: number;
    pendingCents: number;
    totalCompanies: number;
    payingCompanies: number;
    trialCompanies: number;
    trialExpiringSoon: number;
    pastDueCompanies: number;
    blockedCompanies: number;
    totalUsers: number;
    totalInvoicesMonth: number;
  };
  plans: PlanRow[];
  companies: CompanyAdminRow[];
  users: UserAdminRow[];
  payments: PaymentAdminRow[];
}

function AdminStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    active: { label: 'Pagante', cls: 'bg-[#ecf6f2] text-[#0f6e56] border-[#bdded3]' },
    paid: { label: 'Pago', cls: 'bg-[#ecf6f2] text-[#0f6e56] border-[#bdded3]' },
    trial: { label: '7 dias grátis', cls: 'bg-[#eef4fb] text-[#1d4ed8] border-[#c8dcf6]' },
    trial_expired: { label: 'Teste expirado', cls: 'bg-[#fef3f2] text-[#b42318] border-[#f5ccc8]' },
    pending: { label: 'Pendente', cls: 'bg-[#fef6e7] text-[#9a5b00] border-[#f3d9a8]' },
    past_due: { label: 'Inadimplente', cls: 'bg-[#fef3f2] text-[#b42318] border-[#f5ccc8]' },
    overdue: { label: 'Em atraso', cls: 'bg-[#fef3f2] text-[#b42318] border-[#f5ccc8]' },
    cancelled: { label: 'Cancelado', cls: 'bg-[#f1efe8] text-[#525866] border-[#dcd7cb]' },
    refunded: { label: 'Estornado', cls: 'bg-[#f1efe8] text-[#525866] border-[#dcd7cb]' },
  };
  const cfg = map[status] ?? { label: status, cls: 'bg-[#f1efe8] text-[#525866] border-[#dcd7cb]' };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

const PROVIDER_LABEL: Record<string, string> = {
  mercadopago: 'Mercado Pago',
  pix_manual: 'Pix manual',
  boleto: 'Boleto',
  sandbox: 'Sandbox',
};

export function AdminClient({ currentAdminEmail }: { currentAdminEmail: string }) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'clientes' | 'financeiro' | 'acessos'>('clientes');
  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState<string>('todos');
  const [payFilter, setPayFilter] = useState<string>('todos');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  // Dialog gerenciar empresa
  const [editCompany, setEditCompany] = useState<CompanyAdminRow | null>(null);
  const [editForm, setEditForm] = useState({
    planId: 'start',
    status: 'active',
    monthlyLimit: 20,
    extendDays: 0,
    blocked: false,
    recordPayment: false,
    amountReais: '29.90',
    provider: 'pix_manual',
    notes: '',
  });
  const [savingCompany, setSavingCompany] = useState(false);

  // Dialog novo pagamento manual
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payForm, setPayForm] = useState({
    companyId: '',
    planId: 'start',
    amountReais: '29.90',
    status: 'paid',
    provider: 'pix_manual',
    notes: '',
    activateSubscription: true,
  });
  const [savingPay, setSavingPay] = useState(false);

  // Link de reset gerado para WhatsApp
  const [resetLinkModal, setResetLinkModal] = useState<{ name: string; url: string } | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await fetch('/api/admin/overview', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Erro ao carregar dados do painel.');
        return;
      }
      setData(json);
    } catch {
      setError('Falha de rede ao carregar o painel administrativo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openCompanyEditor(c: CompanyAdminRow) {
    setEditCompany(c);
    setEditForm({
      planId: c.subscription?.planId ?? 'start',
      status: c.subscription?.status ?? 'trial',
      monthlyLimit: c.subscription?.monthlyLimit ?? 20,
      extendDays: 0,
      blocked: Boolean(c.blockedAt),
      recordPayment: false,
      amountReais: ((c.subscription?.priceCents ?? 2990) / 100).toFixed(2),
      provider: 'pix_manual',
      notes: '',
    });
  }

  async function handleSaveCompany(e: React.FormEvent) {
    e.preventDefault();
    if (!editCompany) return;
    setSavingCompany(true);
    setError('');
    try {
      const payload: Record<string, unknown> = {
        planId: editForm.planId,
        status: editForm.status,
        monthlyLimit: Number(editForm.monthlyLimit),
        blocked: editForm.blocked,
      };
      if (Number(editForm.extendDays) > 0) payload.extendDays = Number(editForm.extendDays);
      if (editForm.recordPayment) {
        payload.recordPayment = true;
        payload.amountCents = Math.round((Number(editForm.amountReais.replace(',', '.')) || 0) * 100);
        payload.provider = editForm.provider;
        payload.notes = editForm.notes;
      }
      const res = await fetch(`/api/admin/companies/${editCompany.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Erro ao atualizar empresa.');
        return;
      }
      setEditCompany(null);
      setFeedback(`Cliente "${editCompany.nomeFantasia || editCompany.razaoSocial}" atualizado.`);
      await load();
    } finally {
      setSavingCompany(false);
    }
  }

  async function handleCreatePayment(e: React.FormEvent) {
    e.preventDefault();
    setSavingPay(true);
    setError('');
    try {
      const res = await fetch('/api/admin/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: payForm.companyId,
          planId: payForm.planId,
          amountCents: Math.round((Number(payForm.amountReais.replace(',', '.')) || 0) * 100),
          status: payForm.status,
          provider: payForm.provider,
          notes: payForm.notes,
          activateSubscription: payForm.activateSubscription,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Erro ao registrar pagamento.');
        return;
      }
      setPayModalOpen(false);
      setPayForm((p) => ({ ...p, notes: '' }));
      setFeedback('Lançamento financeiro registrado.');
      await load();
    } finally {
      setSavingPay(false);
    }
  }

  async function handleUpdatePaymentStatus(id: string, status: string) {
    const res = await fetch(`/api/admin/payments/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, activateSubscription: status === 'paid' }),
    });
    if (res.ok) {
      setFeedback('Status financeiro atualizado.');
      await load();
    }
  }

  async function handleUserAction(
    u: UserAdminRow,
    payload: {
      blocked?: boolean;
      verifyEmail?: boolean;
      isSuperAdmin?: boolean;
      generateResetLink?: boolean;
    }
  ) {
    setError('');
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Não foi possível atualizar o usuário.');
      return;
    }
    if (json.resetUrl) {
      setResetLinkModal({ name: u.name, url: json.resetUrl });
    } else {
      setFeedback(`Acesso de ${u.name} atualizado.`);
    }
    await load();
  }

  const q = search.trim().toLowerCase();

  const filteredCompanies = (data?.companies ?? []).filter((c) => {
    const matchesSearch =
      !q ||
      c.razaoSocial.toLowerCase().includes(q) ||
      (c.nomeFantasia ?? '').toLowerCase().includes(q) ||
      c.cnpj.includes(q.replace(/\D/g, '') || q) ||
      (c.owner?.email ?? '').toLowerCase().includes(q);
    if (!matchesSearch) return false;
    const eff = c.subscription?.effectiveStatus ?? 'pending';
    if (companyFilter === 'pagantes') return eff === 'active';
    if (companyFilter === 'trial') return eff === 'trial';
    if (companyFilter === 'atencao') return ['trial_expired', 'past_due', 'pending', 'cancelled'].includes(eff);
    if (companyFilter === 'bloqueados') return Boolean(c.blockedAt);
    return true;
  });

  const filteredPayments = (data?.payments ?? []).filter((p) => {
    const matchesSearch =
      !q ||
      p.companyName.toLowerCase().includes(q) ||
      p.companyCnpj.includes(q.replace(/\D/g, '') || q) ||
      (p.notes ?? '').toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (payFilter === 'todos') return true;
    return p.status === payFilter;
  });

  const filteredUsers = (data?.users ?? []).filter(
    (u) => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
  );

  return (
    <div className="min-h-dvh bg-[#f7f6f2] text-[#14181f]">
      <header className="sticky top-0 z-20 bg-[#ffffff] border-b border-[#e4e1d8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandLogo href="/admin" />
            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[#14181f] text-white">
              Admin
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="hidden md:inline text-xs text-[#6e7582]">{currentAdminEmail}</span>
            <Link href="/app" className="btn-secondary min-h-[38px] text-xs sm:text-sm">
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Voltar ao app
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Gestão da Plataforma</h1>
            <p className="text-sm text-[#525866]">
              Clientes, testes de 7 dias grátis, controle de acessos e financeiro recorrente.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => load()}
              className="btn-secondary min-h-[40px] text-sm"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Atualizar
            </button>
            <button
              type="button"
              onClick={() => {
                if (data?.companies.length) {
                  const first = data.companies[0];
                  setPayForm((p) => ({
                    ...p,
                    companyId: first.id,
                    planId: first.subscription?.planId ?? 'start',
                    amountReais: ((first.subscription?.priceCents ?? 2990) / 100).toFixed(2),
                  }));
                }
                setPayModalOpen(true);
              }}
              className="btn-primary min-h-[40px] text-sm"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Registrar pagamento
            </button>
          </div>
        </div>

        {feedback && (
          <div role="status" className="p-3.5 rounded-lg bg-[#ecf6f2] border border-[#bdded3] text-sm text-[#0f6e56] flex items-center justify-between">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback('')} className="text-xs font-semibold underline cursor-pointer">
              Fechar
            </button>
          </div>
        )}

        {error && (
          <div role="alert" className="p-3.5 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-sm text-[#b42318]">
            {error}
          </div>
        )}

        {loading || !data ? (
          <div className="card p-10 text-center text-sm text-[#525866]">Carregando indicadores...</div>
        ) : (
          <>
            {/* KPIs */}
            <section aria-label="Indicadores da plataforma" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="card p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#6e7582]">MRR (recorrência)</p>
                <p className="text-xl sm:text-2xl font-bold font-mono tabular text-[#0f6e56] mt-1.5">
                  {formatBRL(data.kpis.mrrCents / 100)}
                </p>
                <p className="text-xs text-[#525866] mt-1">
                  {data.kpis.payingCompanies} {data.kpis.payingCompanies === 1 ? 'empresa pagante' : 'empresas pagantes'}
                </p>
              </div>
              <div className="card p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#6e7582]">Recebido no mês</p>
                <p className="text-xl sm:text-2xl font-bold font-mono tabular text-[#14181f] mt-1.5">
                  {formatBRL(data.kpis.receivedMonthCents / 100)}
                </p>
                <p className="text-xs text-[#525866] mt-1">
                  Pendente/atraso: <span className="font-mono">{formatBRL(data.kpis.pendingCents / 100)}</span>
                </p>
              </div>
              <div className="card p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#6e7582]">7 dias grátis ativos</p>
                <p className="text-xl sm:text-2xl font-bold font-mono tabular text-[#1d4ed8] mt-1.5">
                  {data.kpis.trialCompanies}
                </p>
                <p className="text-xs text-[#525866] mt-1">
                  {data.kpis.trialExpiringSoon} expirando em até 3 dias
                </p>
              </div>
              <div className="card p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#6e7582]">Inadimplentes / Atenção</p>
                <p className="text-xl sm:text-2xl font-bold font-mono tabular text-[#b42318] mt-1.5">
                  {data.kpis.pastDueCompanies}
                </p>
                <p className="text-xs text-[#525866] mt-1">
                  {data.kpis.totalUsers} usuários • {data.kpis.totalInvoicesMonth} notas/mês
                </p>
              </div>
            </section>

            {/* Abas e busca */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div role="tablist" aria-label="Seções administrativas" className="inline-flex rounded-lg bg-[#eae7de] p-1 gap-1 w-fit">
                {[
                  { id: 'clientes', label: `Clientes (${data.companies.length})` },
                  { id: 'financeiro', label: `Financeiro (${data.payments.length})` },
                  { id: 'acessos', label: `Acessos (${data.users.length})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.id}
                    onClick={() => setTab(t.id as 'clientes' | 'financeiro' | 'acessos')}
                    className={`px-3.5 py-2 rounded-md text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                      tab === t.id
                        ? 'bg-[#ffffff] text-[#14181f] shadow-xs'
                        : 'text-[#525866] hover:text-[#14181f]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <search className="relative w-full md:max-w-xs">
                <label htmlFor="admin-search" className="visually-hidden">Buscar no painel admin</label>
                <Search className="w-4 h-4 text-[#6e7582] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  id="admin-search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar nome, CNPJ ou e-mail..."
                  className="input-field pl-10 min-h-[42px]"
                />
              </search>
            </div>

            {/* ABA 1: CLIENTES E PLANOS */}
            {tab === 'clientes' && (
              <section className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {[
                    ['todos', 'Todos'],
                    ['pagantes', 'Pagantes'],
                    ['trial', '7 dias grátis'],
                    ['atencao', 'Expirados / Inadimplentes'],
                    ['bloqueados', 'Bloqueados'],
                  ].map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setCompanyFilter(k)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                        companyFilter === k
                          ? 'bg-[#0f6e56] text-white border-[#0f6e56]'
                          : 'bg-white text-[#525866] border-[#d5d0c5] hover:bg-[#f1efe8]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div className="card overflow-hidden">
                  <div tabIndex={0} role="region" aria-label="Tabela de empresas clientes" className="responsive-table-wrap">
                    <table className="responsive-table">
                      <thead>
                        <tr>
                          <th scope="col">Empresa / Responsável</th>
                          <th scope="col">Plano</th>
                          <th scope="col">Status</th>
                          <th scope="col">Validade</th>
                          <th scope="col">Uso mês</th>
                          <th scope="col">Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCompanies.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="text-center text-sm text-[#6e7582] py-8">
                              Nenhuma empresa encontrada neste filtro.
                            </td>
                          </tr>
                        ) : (
                          filteredCompanies.map((c) => (
                            <tr key={c.id}>
                              <th scope="row" className="text-left font-normal">
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-[#14181f]">
                                    {c.nomeFantasia || c.razaoSocial}
                                  </span>
                                  {c.blockedAt && (
                                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#fef3f2] text-[#b42318] border border-[#f5ccc8]">
                                      Bloqueada
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs font-mono text-[#6e7582] tabular">
                                  {formatCnpj(c.cnpj)} • {c.owner?.email || 'sem responsável'}
                                </p>
                              </th>
                              <td data-label="Plano" className="text-sm font-medium">
                                {c.subscription?.planName ?? '—'}
                                <span className="block text-xs font-mono text-[#6e7582]">
                                  {c.subscription ? formatBRL(c.subscription.priceCents / 100) + '/mês' : ''}
                                </span>
                              </td>
                              <td data-label="Status">
                                <AdminStatusBadge status={c.subscription?.effectiveStatus ?? 'pending'} />
                              </td>
                              <td data-label="Validade" className="text-xs text-[#525866] whitespace-nowrap">
                                {c.subscription ? (
                                  <>
                                    <div>{formatDateBR(c.subscription.currentPeriodEnd)}</div>
                                    <div className="font-mono text-[#6e7582]">
                                      {c.subscription.daysRemaining}d restantes
                                    </div>
                                  </>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td data-label="Uso mês" className="font-mono text-xs tabular">
                                {c.usageMonth}/{c.subscription?.monthlyLimit ?? 0}
                              </td>
                              <td data-label="Ações">
                                <button
                                  type="button"
                                  onClick={() => openCompanyEditor(c)}
                                  className="btn-secondary min-h-[36px] px-3 text-xs"
                                >
                                  <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  Gerenciar
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}

            {/* ABA 2: FINANCEIRO */}
            {tab === 'financeiro' && (
              <section className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {[
                    ['todos', 'Todos'],
                    ['paid', 'Pagos'],
                    ['pending', 'Pendentes'],
                    ['overdue', 'Em atraso'],
                    ['refunded', 'Estornados'],
                  ].map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setPayFilter(k)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                        payFilter === k
                          ? 'bg-[#0f6e56] text-white border-[#0f6e56]'
                          : 'bg-white text-[#525866] border-[#d5d0c5] hover:bg-[#f1efe8]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div className="card overflow-hidden">
                  <div tabIndex={0} role="region" aria-label="Tabela financeira" className="responsive-table-wrap">
                    <table className="responsive-table">
                      <thead>
                        <tr>
                          <th scope="col">Cliente</th>
                          <th scope="col">Plano / Origem</th>
                          <th scope="col">Valor</th>
                          <th scope="col">Status</th>
                          <th scope="col">Data</th>
                          <th scope="col">Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPayments.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="text-center text-sm text-[#6e7582] py-8">
                              Nenhum lançamento financeiro registrado ainda.
                            </td>
                          </tr>
                        ) : (
                          filteredPayments.map((p) => (
                            <tr key={p.id}>
                              <th scope="row" className="text-left font-normal">
                                <p className="font-semibold text-[#14181f]">{p.companyName}</p>
                                <p className="text-xs font-mono text-[#6e7582]">{formatCnpj(p.companyCnpj)}</p>
                              </th>
                              <td data-label="Plano / Origem" className="text-xs text-[#374151]">
                                <div className="font-semibold">{p.planName}</div>
                                <div className="text-[#6e7582]">
                                  {PROVIDER_LABEL[p.provider] ?? p.provider}
                                  {p.notes ? ` • ${p.notes}` : ''}
                                </div>
                              </td>
                              <td data-label="Valor" className="font-mono font-bold tabular text-[#14181f] whitespace-nowrap">
                                {formatBRL(p.amountCents / 100)}
                              </td>
                              <td data-label="Status">
                                <AdminStatusBadge status={p.status} />
                              </td>
                              <td data-label="Data" className="text-xs text-[#525866] whitespace-nowrap">
                                {p.paidAt ? formatDateTimeBR(p.paidAt) : formatDateBR(p.dueDate ?? p.createdAt)}
                              </td>
                              <td data-label="Ações">
                                <div className="flex flex-wrap gap-1.5">
                                  {p.status !== 'paid' && (
                                    <button
                                      type="button"
                                      onClick={() => handleUpdatePaymentStatus(p.id, 'paid')}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3] cursor-pointer"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                      Confirmar pago
                                    </button>
                                  )}
                                  {p.status === 'pending' && (
                                    <button
                                      type="button"
                                      onClick={() => handleUpdatePaymentStatus(p.id, 'overdue')}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#fef3f2] text-[#b42318] border border-[#f5ccc8] cursor-pointer"
                                    >
                                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                      Atrasado
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}

            {/* ABA 3: ACESSOS E USUÁRIOS */}
            {tab === 'acessos' && (
              <section className="card overflow-hidden">
                <div tabIndex={0} role="region" aria-label="Tabela de usuários e acessos" className="responsive-table-wrap">
                  <table className="responsive-table">
                    <thead>
                      <tr>
                        <th scope="col">Usuário</th>
                        <th scope="col">Empresas</th>
                        <th scope="col">E-mail</th>
                        <th scope="col">Perfil</th>
                        <th scope="col">Acesso</th>
                        <th scope="col">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((u) => (
                        <tr key={u.id}>
                          <th scope="row" className="text-left font-normal">
                            <p className="font-semibold text-[#14181f]">{u.name}</p>
                            <p className="text-xs text-[#6e7582]">{u.email}</p>
                          </th>
                          <td data-label="Empresas" className="font-mono text-xs tabular">
                            {u.companiesCount}
                          </td>
                          <td data-label="E-mail">
                            {u.emailVerifiedAt ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f6e56]">
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Verificado
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#9a5b00]">
                                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                Pendente
                              </span>
                            )}
                          </td>
                          <td data-label="Perfil">
                            {u.isSuperAdmin ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded bg-[#14181f] text-white">
                                <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                                Admin
                              </span>
                            ) : (
                              <span className="text-xs text-[#525866]">Cliente</span>
                            )}
                          </td>
                          <td data-label="Acesso">
                            {u.blockedAt ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#b42318]">
                                <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                Bloqueado
                              </span>
                            ) : (
                              <span className="text-xs font-semibold text-[#0f6e56]">Liberado</span>
                            )}
                          </td>
                          <td data-label="Ações">
                            <div className="flex flex-wrap gap-1.5">
                              {!u.emailVerifiedAt && (
                                <button
                                  type="button"
                                  onClick={() => handleUserAction(u, { verifyEmail: true })}
                                  className="btn-secondary min-h-[32px] px-2.5 text-xs"
                                >
                                  Validar e-mail
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleUserAction(u, { generateResetLink: true })}
                                className="btn-secondary min-h-[32px] px-2.5 text-xs"
                              >
                                <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                                Link senha
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUserAction(u, { blocked: !u.blockedAt })}
                                className={`inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                                  u.blockedAt
                                    ? 'bg-[#ecf6f2] text-[#0f6e56] border-[#bdded3]'
                                    : 'bg-[#fef3f2] text-[#b42318] border-[#f5ccc8]'
                                }`}
                              >
                                <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                                {u.blockedAt ? 'Desbloquear' : 'Bloquear'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUserAction(u, { isSuperAdmin: !u.isSuperAdmin })}
                                title={u.isSuperAdmin ? 'Remover admin' : 'Tornar admin'}
                                className="btn-secondary min-h-[32px] px-2 text-xs"
                              >
                                {u.isSuperAdmin ? (
                                  <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {/* Dialog: Gerenciar cliente */}
      <NativeDialog
        open={Boolean(editCompany)}
        onClose={() => setEditCompany(null)}
        title={editCompany ? `Gerenciar: ${editCompany.nomeFantasia || editCompany.razaoSocial}` : 'Gerenciar'}
      >
        <form onSubmit={handleSaveCompany} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="adm-plan" className="field-label">Plano</label>
              <select
                id="adm-plan"
                value={editForm.planId}
                onChange={(e) => {
                  const p = data?.plans.find((x) => x.id === e.target.value);
                  setEditForm((f) => ({
                    ...f,
                    planId: e.target.value,
                    monthlyLimit: f.status === 'trial' ? 5 : p?.monthlyLimit ?? f.monthlyLimit,
                    amountReais: p ? (p.priceCents / 100).toFixed(2) : f.amountReais,
                  }));
                }}
                className="input-field"
              >
                {(data?.plans ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatBRL(p.priceCents / 100)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="adm-status" className="field-label">Status</label>
              <select
                id="adm-status"
                value={editForm.status}
                onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))}
                className="input-field"
              >
                <option value="trial">7 dias grátis (Trial)</option>
                <option value="active">Pagante (Ativo)</option>
                <option value="pending">Pendente</option>
                <option value="past_due">Inadimplente</option>
                <option value="cancelled">Cancelado</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="adm-limit" className="field-label">Limite mensal de notas</label>
              <input
                id="adm-limit"
                type="number"
                min="1"
                value={editForm.monthlyLimit}
                onChange={(e) => setEditForm((f) => ({ ...f, monthlyLimit: Number(e.target.value) }))}
                className="input-field font-mono tabular"
              />
            </div>
            <div>
              <label htmlFor="adm-ext" className="field-label">Estender prazo (dias)</label>
              <select
                id="adm-ext"
                value={editForm.extendDays}
                onChange={(e) => setEditForm((f) => ({ ...f, extendDays: Number(e.target.value) }))}
                className="input-field"
              >
                <option value={0}>Manter prazo atual</option>
                <option value={7}>+7 dias (renovar teste grátis)</option>
                <option value={15}>+15 dias</option>
                <option value={30}>+30 dias (1 mês)</option>
                <option value={90}>+90 dias (3 meses)</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-[#374151] cursor-pointer">
            <input
              type="checkbox"
              checked={editForm.blocked}
              onChange={(e) => setEditForm((f) => ({ ...f, blocked: e.target.checked }))}
              className="w-4 h-4 accent-[#b42318]"
            />
            Bloquear emissão de notas desta empresa
          </label>

          <div className="p-3.5 rounded-lg bg-[#faf9f5] border border-[#e4e1d8] space-y-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-[#14181f] cursor-pointer">
              <input
                type="checkbox"
                checked={editForm.recordPayment}
                onChange={(e) => setEditForm((f) => ({ ...f, recordPayment: e.target.checked }))}
                className="w-4 h-4 accent-[#0f6e56]"
              />
              Registrar pagamento recebido agora
            </label>
            {editForm.recordPayment && (
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="field-label">Valor (R$)</label>
                  <input
                    type="text"
                    value={editForm.amountReais}
                    onChange={(e) => setEditForm((f) => ({ ...f, amountReais: e.target.value }))}
                    className="input-field font-mono tabular"
                  />
                </div>
                <div>
                  <label className="field-label">Forma</label>
                  <select
                    value={editForm.provider}
                    onChange={(e) => setEditForm((f) => ({ ...f, provider: e.target.value }))}
                    className="input-field"
                  >
                    <option value="pix_manual">Pix manual</option>
                    <option value="mercadopago">Mercado Pago</option>
                    <option value="boleto">Boleto</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditCompany(null)} className="btn-secondary">
              Cancelar
            </button>
            <button type="submit" disabled={savingCompany} className="btn-primary">
              {savingCompany ? 'Salvando...' : 'Salvar alterações'}
            </button>
          </div>
        </form>
      </NativeDialog>

      {/* Dialog: Novo pagamento manual */}
      <NativeDialog
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        title="Registrar pagamento manual"
      >
        <form onSubmit={handleCreatePayment} className="space-y-4">
          <div>
            <label htmlFor="pay-company" className="field-label">Empresa cliente *</label>
            <select
              id="pay-company"
              required
              value={payForm.companyId}
              onChange={(e) => setPayForm((f) => ({ ...f, companyId: e.target.value }))}
              className="input-field"
            >
              <option value="">Selecione...</option>
              {(data?.companies ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nomeFantasia || c.razaoSocial} ({formatCnpj(c.cnpj)})
                </option>
              ))}
            </select>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pay-plan" className="field-label">Plano</label>
              <select
                id="pay-plan"
                value={payForm.planId}
                onChange={(e) => {
                  const p = data?.plans.find((x) => x.id === e.target.value);
                  setPayForm((f) => ({
                    ...f,
                    planId: e.target.value,
                    amountReais: p ? (p.priceCents / 100).toFixed(2) : f.amountReais,
                  }));
                }}
                className="input-field"
              >
                {(data?.plans ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatBRL(p.priceCents / 100)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pay-val" className="field-label">Valor (R$) *</label>
              <input
                id="pay-val"
                required
                value={payForm.amountReais}
                onChange={(e) => setPayForm((f) => ({ ...f, amountReais: e.target.value }))}
                className="input-field font-mono tabular"
              />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pay-status" className="field-label">Status</label>
              <select
                id="pay-status"
                value={payForm.status}
                onChange={(e) => setPayForm((f) => ({ ...f, status: e.target.value }))}
                className="input-field"
              >
                <option value="paid">Pago</option>
                <option value="pending">Pendente</option>
                <option value="overdue">Em atraso</option>
              </select>
            </div>
            <div>
              <label htmlFor="pay-prov" className="field-label">Meio de pagamento</label>
              <select
                id="pay-prov"
                value={payForm.provider}
                onChange={(e) => setPayForm((f) => ({ ...f, provider: e.target.value }))}
                className="input-field"
              >
                <option value="pix_manual">Pix manual</option>
                <option value="mercadopago">Mercado Pago</option>
                <option value="boleto">Boleto</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="pay-notes" className="field-label">Observação</label>
            <input
              id="pay-notes"
              value={payForm.notes}
              onChange={(e) => setPayForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Ex: Pix recebido via Banco Inter"
              className="input-field"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-[#374151] cursor-pointer">
            <input
              type="checkbox"
              checked={payForm.activateSubscription}
              onChange={(e) => setPayForm((f) => ({ ...f, activateSubscription: e.target.checked }))}
              className="w-4 h-4 accent-[#0f6e56]"
            />
            Ativar/renovar assinatura por +30 dias se marcado como pago
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayModalOpen(false)} className="btn-secondary">
              Cancelar
            </button>
            <button type="submit" disabled={savingPay} className="btn-primary">
              {savingPay ? 'Salvando...' : 'Registrar'}
            </button>
          </div>
        </form>
      </NativeDialog>

      {/* Dialog: Link de redefinição de senha */}
      <NativeDialog
        open={Boolean(resetLinkModal)}
        onClose={() => setResetLinkModal(null)}
        title="Link de redefinição gerado"
      >
        {resetLinkModal && (
          <div className="space-y-4">
            <p className="text-sm text-[#525866]">
              Envie este link pelo WhatsApp ou e-mail para <strong>{resetLinkModal.name}</strong> criar uma nova senha (válido por 2 horas):
            </p>
            <div className="p-3 rounded-lg bg-[#faf9f5] border border-[#e4e1d8] font-mono text-xs break-all text-[#14181f]">
              {resetLinkModal.url}
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(resetLinkModal.url);
                setFeedback('Link copiado para a área de transferência.');
              }}
              className="btn-primary w-full text-sm"
            >
              <Copy className="w-4 h-4" aria-hidden="true" />
              Copiar link
            </button>
          </div>
        )}
      </NativeDialog>
    </div>
  );
}
