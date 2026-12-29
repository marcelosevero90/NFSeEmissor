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
  Briefcase,
  Link2,
  Unlink,
  BellRing,
  MessageCircle,
  Send,
  QrCode,
  Loader2,
  Power,
  Sparkles,
  Trash2,
  SlidersHorizontal,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { NativeDialog } from './NativeDialog';
import { formatBRL, formatCnpj, formatDocument, formatDateBR, formatDateTimeBR } from '@/lib/validators';

interface PlanRow {
  id: string;
  name: string;
  priceCents: number;
  monthlyLimit: number;
}

interface AccountantSummary {
  id: string;
  codigo: string;
  nomeEscritorio: string;
  nomeResponsavel: string;
  email: string;
  documento: string;
}

interface AccountantAdminRow {
  id: string;
  codigo: string;
  nomeEscritorio: string;
  nomeResponsavel: string;
  documento: string;
  crc: string | null;
  email: string;
  telefoneWhatsapp: string | null;
  cidade: string | null;
  uf: string | null;
  ativo: boolean;
  clientsCount: number;
  createdAt: string;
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
  accountantId: string | null;
  accountant: AccountantSummary | null;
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
    includeOsAgenda?: boolean;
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
    totalAccountants: number;
    totalInvoicesMonth: number;
  };
  plans: PlanRow[];
  platformSettings?: {
    id: string;
    notifyWhatsappNumber: string | null;
    notifySenderName: string;
    whatsappProvider?: 'link' | 'evolution' | 'zapi';
    whatsappApiUrl?: string;
    whatsappInstance?: string;
    hasWhatsappToken?: boolean;
    hasWhatsappClientToken?: boolean;
    whatsappConnected?: boolean;
    aiHelpEnabled?: boolean;
    hasDeepseekApiKey?: boolean;
    deepseekModel?: 'deepseek-chat' | 'deepseek-reasoner';
  };
  companies: CompanyAdminRow[];
  users: UserAdminRow[];
  accountants: AccountantAdminRow[];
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
  const [tab, setTab] = useState<'clientes' | 'contadores' | 'notificacoes' | 'parametros' | 'financeiro' | 'acessos'>('clientes');
  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState<string>('todos');
  const [payFilter, setPayFilter] = useState<string>('todos');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  // Configurações e fila de notificações globais
  const [notifyPhone, setNotifyPhone] = useState('');
  const [notifySenderName, setNotifySenderName] = useState('Selo NFS Notificações');
  const [waProvider, setWaProvider] = useState<'link' | 'evolution' | 'zapi'>('link');
  const [waApiUrl, setWaApiUrl] = useState('');
  const [waInstance, setWaInstance] = useState('');
  const [waToken, setWaToken] = useState('');
  const [waClientToken, setWaClientToken] = useState('');
  const [hasWaToken, setHasWaToken] = useState(false);
  const [hasWaClientToken, setHasWaClientToken] = useState(false);
  const [waConnected, setWaConnected] = useState(false);
  const [waQrBase64, setWaQrBase64] = useState<string | null>(null);
  const [waQrMessage, setWaQrMessage] = useState('');
  const [waBusy, setWaBusy] = useState(false);
  const [savingNotify, setSavingNotify] = useState(false);
  const [runningCron, setRunningCron] = useState(false);

  // Parâmetros do Assistente de Ajuda IA (DeepSeek)
  const [aiHelpEnabled, setAiHelpEnabled] = useState(true);
  const [deepseekApiKeyInput, setDeepseekApiKeyInput] = useState('');
  const [hasDeepseekApiKey, setHasDeepseekApiKey] = useState(false);
  const [deepseekModel, setDeepseekModel] = useState<'deepseek-chat' | 'deepseek-reasoner'>('deepseek-chat');
  const [savingAi, setSavingAi] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [reminderQueue, setReminderQueue] = useState<
    Array<{
      id: string;
      companyName: string;
      customerName: string;
      customerPhone: string | null;
      customerEmail: string | null;
      staffName: string | null;
      titulo: string;
      inicioEm: string;
      daysBeforeConfig: number;
      reminderEmailSentAt: string | null;
      reminderWhatsappSentAt: string | null;
      whatsappUrl: string;
    }>
  >([]);

  // Dialog gerenciar empresa
  const [editCompany, setEditCompany] = useState<CompanyAdminRow | null>(null);
  const [accountantSearch, setAccountantSearch] = useState('');
  const [editForm, setEditForm] = useState({
    planId: 'start',
    status: 'active',
    monthlyLimit: 20,
    extendDays: 0,
    includeOsAgenda: false,
    blocked: false,
    recordPayment: false,
    amountReais: '29.90',
    provider: 'pix_manual',
    notes: '',
    accountantId: '',
  });
  const [savingCompany, setSavingCompany] = useState(false);

  // Dialog vincular clientes a um contador
  const [linkAccModal, setLinkAccModal] = useState<AccountantAdminRow | null>(null);
  const [selectedLinkCompanyId, setSelectedLinkCompanyId] = useState('');
  const [linkingBusy, setLinkingBusy] = useState(false);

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
      if (json.platformSettings) {
        setNotifyPhone(json.platformSettings.notifyWhatsappNumber ?? '');
        setNotifySenderName(json.platformSettings.notifySenderName ?? 'Selo NFS Notificações');
        setWaProvider(json.platformSettings.whatsappProvider ?? 'link');
        setWaApiUrl(json.platformSettings.whatsappApiUrl ?? '');
        setWaInstance(json.platformSettings.whatsappInstance ?? '');
        setHasWaToken(Boolean(json.platformSettings.hasWhatsappToken));
        setHasWaClientToken(Boolean(json.platformSettings.hasWhatsappClientToken));
        setWaConnected(Boolean(json.platformSettings.whatsappConnected));
        setAiHelpEnabled(json.platformSettings.aiHelpEnabled ?? true);
        setHasDeepseekApiKey(Boolean(json.platformSettings.hasDeepseekApiKey));
        setDeepseekModel(json.platformSettings.deepseekModel ?? 'deepseek-chat');
      }
      setLinkAccModal((prev) =>
        prev ? (json.accountants as AccountantAdminRow[]).find((a) => a.id === prev.id) ?? null : null
      );
    } catch {
      setError('Falha de rede ao carregar o painel administrativo.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadReminders = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/reminders', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      setReminderQueue(json.queue ?? []);
      if (json.settings) {
        setNotifyPhone(json.settings.notifyWhatsappNumber ?? '');
        setNotifySenderName(json.settings.notifySenderName ?? 'Selo NFS Notificações');
        setWaProvider(json.settings.whatsappProvider ?? 'link');
        setWaApiUrl(json.settings.whatsappApiUrl ?? '');
        setWaInstance(json.settings.whatsappInstance ?? '');
        setHasWaToken(Boolean(json.settings.hasWhatsappToken));
        setHasWaClientToken(Boolean(json.settings.hasWhatsappClientToken));
        setWaConnected(Boolean(json.settings.whatsappConnected));
        setAiHelpEnabled(json.settings.aiHelpEnabled ?? true);
        setHasDeepseekApiKey(Boolean(json.settings.hasDeepseekApiKey));
        setDeepseekModel(json.settings.deepseekModel ?? 'deepseek-chat');
      }
    } catch {
      // ignora erro transitório
    }
  }, []);

  useEffect(() => {
    load();
    loadReminders();
  }, [load, loadReminders]);

  // Polling de status enquanto QR Code está aberto aguardando leitura
  useEffect(() => {
    if (!waQrBase64 || waConnected) return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch('/api/admin/whatsapp', { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const d = await res.json();
        if (d.connected) {
          setWaConnected(true);
          setWaQrBase64(null);
          setWaQrMessage('');
          setFeedback('WhatsApp conectado com sucesso! Os envios diários agora sairão automaticamente.');
        }
      } catch {
        // segue tentando
      }
    }, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [waQrBase64, waConnected]);

  async function handleSaveNotifySettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingNotify(true);
    setError('');
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notifyWhatsappNumber: notifyPhone || null,
          notifySenderName: notifySenderName.trim() || 'Selo NFS Notificações',
          whatsappProvider: waProvider,
          whatsappApiUrl: waApiUrl || null,
          whatsappInstance: waInstance || null,
          whatsappToken: waToken || null,
          whatsappClientToken: waClientToken || null,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Erro ao salvar configuração.');
        return;
      }
      setWaToken('');
      setWaClientToken('');
      if (d.settings) {
        setHasWaToken(Boolean(d.settings.hasWhatsappToken));
        setHasWaClientToken(Boolean(d.settings.hasWhatsappClientToken));
        setWaConnected(Boolean(d.settings.whatsappConnected));
      }
      setFeedback('Configurações de WhatsApp e notificações salvas!');
      await loadReminders();
    } finally {
      setSavingNotify(false);
    }
  }

  async function handleSaveAiSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingAi(true);
    setError('');
    setAiTestResult(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          aiHelpEnabled,
          deepseekModel,
          ...(deepseekApiKeyInput.trim() ? { deepseekApiKey: deepseekApiKeyInput.trim() } : {}),
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Erro ao salvar parâmetros de IA.');
        return;
      }
      setDeepseekApiKeyInput('');
      if (d.settings) {
        setAiHelpEnabled(d.settings.aiHelpEnabled ?? true);
        setHasDeepseekApiKey(Boolean(d.settings.hasDeepseekApiKey));
        setDeepseekModel(d.settings.deepseekModel ?? 'deepseek-chat');
      }
      setFeedback('Parâmetros do Assistente de Ajuda (DeepSeek) salvos!');
    } finally {
      setSavingAi(false);
    }
  }

  async function handleClearDeepseekKey() {
    if (!window.confirm('Remover a chave API da DeepSeek? O chat de ajuda ficará oculto para os clientes até salvar uma nova chave.')) return;
    setSavingAi(true);
    setError('');
    setAiTestResult(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clearDeepseekApiKey: true }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Erro ao remover chave.');
        return;
      }
      setHasDeepseekApiKey(false);
      setDeepseekApiKeyInput('');
      setFeedback('Chave DeepSeek removida com segurança.');
    } finally {
      setSavingAi(false);
    }
  }

  async function handleTestDeepseek() {
    setTestingAi(true);
    setAiTestResult(null);
    setError('');
    try {
      const res = await fetch('/api/admin/ai-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(deepseekApiKeyInput.trim() ? { apiKey: deepseekApiKeyInput.trim() } : {}),
          model: deepseekModel,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) {
        setAiTestResult({
          ok: false,
          text: d.error || 'Falha ao validar a chave DeepSeek.',
        });
        return;
      }
      setAiTestResult({
        ok: true,
        text: `Conexão OK (${d.model} • ${d.latencyMs}ms).`,
      });
    } catch {
      setAiTestResult({ ok: false, text: 'Falha de rede ao testar conexão.' });
    } finally {
      setTestingAi(false);
    }
  }

  async function handleWaAction(action: 'qrcode' | 'disconnect' | 'test') {
    setWaBusy(true);
    setError('');
    try {
      const res = await fetch('/api/admin/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, testPhone: notifyPhone }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Falha ao comunicar com o gateway WhatsApp.');
        return;
      }
      if (action === 'qrcode') {
        if (d.connected) {
          setWaConnected(true);
          setWaQrBase64(null);
          setFeedback(d.message || 'WhatsApp já conectado!');
        } else {
          setWaQrBase64(d.qrCodeBase64 ?? null);
          setWaQrMessage(d.message ?? 'Escaneie o QR Code com o WhatsApp.');
        }
      } else if (action === 'disconnect') {
        setWaConnected(false);
        setWaQrBase64(null);
        setWaQrMessage('');
        setFeedback('WhatsApp desconectado.');
      } else if (action === 'test') {
        setFeedback('Mensagem de teste enviada automaticamente pelo WhatsApp!');
      }
    } finally {
      setWaBusy(false);
    }
  }

  async function handleRunDailyCron() {
    setRunningCron(true);
    setError('');
    try {
      const res = await fetch('/api/cron/daily', { method: 'POST' });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Erro ao disparar rotinas diárias.');
        return;
      }
      setFeedback(
        `Rotina executada: ${d.agendaRemindersSent ?? 0} e-mail(s) e ${d.agendaWhatsappRemindersSent ?? 0} WhatsApp(s) de lembrete • ${d.agendaDigestsSent ?? 0} e-mail(s) e ${d.agendaWhatsappDigestsSent ?? 0} WhatsApp(s) de resumo diário.`
      );
      await loadReminders();
    } finally {
      setRunningCron(false);
    }
  }

  async function handleMarkReminderWaSent(appointmentId: string) {
    await fetch('/api/admin/reminders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appointmentId, markWhatsappSent: true }),
    });
    await loadReminders();
  }

  function openCompanyEditor(c: CompanyAdminRow) {
    setEditCompany(c);
    setAccountantSearch('');
    setEditForm({
      planId: c.subscription?.planId ?? 'start',
      status: c.subscription?.status ?? 'trial',
      monthlyLimit: c.subscription?.monthlyLimit ?? 20,
      extendDays: 0,
      includeOsAgenda: Boolean(c.subscription?.includeOsAgenda),
      blocked: Boolean(c.blockedAt),
      recordPayment: false,
      amountReais: ((c.subscription?.priceCents ?? 2990) / 100).toFixed(2),
      provider: 'pix_manual',
      notes: '',
      accountantId: c.accountantId ?? '',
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
        includeOsAgenda: editForm.includeOsAgenda,
        blocked: editForm.blocked,
        accountantId: editForm.accountantId ? editForm.accountantId : null,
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

  async function handleLinkClient(companyId: string, accountantId: string | null) {
    if (!companyId) return;
    setLinkingBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/companies/${companyId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountantId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Erro ao atualizar vínculo com contador.');
        return;
      }
      setSelectedLinkCompanyId('');
      setFeedback(accountantId ? 'Cliente vinculado ao contador.' : 'Vínculo com contador removido.');
      await load();
    } catch {
      setError('Falha de rede ao atualizar vínculo com contador.');
    } finally {
      setLinkingBusy(false);
    }
  }

  const q = search.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, '');

  const filteredCompanies = (data?.companies ?? []).filter((c) => {
    const matchesSearch =
      !q ||
      c.razaoSocial.toLowerCase().includes(q) ||
      (c.nomeFantasia ?? '').toLowerCase().includes(q) ||
      c.cnpj.includes(qDigits || q) ||
      (c.owner?.email ?? '').toLowerCase().includes(q) ||
      (c.accountant?.nomeEscritorio ?? '').toLowerCase().includes(q) ||
      (c.accountant?.codigo ?? '').toLowerCase().includes(q) ||
      (c.accountant?.email ?? '').toLowerCase().includes(q);
    if (!matchesSearch) return false;
    const eff = c.subscription?.effectiveStatus ?? 'pending';
    if (companyFilter === 'pagantes') return eff === 'active';
    if (companyFilter === 'trial') return eff === 'trial';
    if (companyFilter === 'atencao') return ['trial_expired', 'past_due', 'pending', 'cancelled'].includes(eff);
    if (companyFilter === 'bloqueados') return Boolean(c.blockedAt);
    if (companyFilter === 'com_contador') return Boolean(c.accountantId);
    if (companyFilter === 'sem_contador') return !c.accountantId;
    return true;
  });

  const filteredAccountants = (data?.accountants ?? []).filter((a) => {
    if (!q) return true;
    return (
      a.nomeEscritorio.toLowerCase().includes(q) ||
      a.nomeResponsavel.toLowerCase().includes(q) ||
      a.codigo.toLowerCase().includes(q) ||
      a.email.toLowerCase().includes(q) ||
      (a.crc ?? '').toLowerCase().includes(q) ||
      a.documento.includes(qDigits || q)
    );
  });

  const filteredModalAccountants = (() => {
    const list = data?.accountants ?? [];
    const aq = accountantSearch.trim().toLowerCase();
    const aqDigits = aq.replace(/\D/g, '');
    if (!aq) return list;
    return list.filter(
      (a) =>
        a.id === editForm.accountantId ||
        a.nomeEscritorio.toLowerCase().includes(aq) ||
        a.nomeResponsavel.toLowerCase().includes(aq) ||
        a.codigo.toLowerCase().includes(aq) ||
        a.email.toLowerCase().includes(aq) ||
        a.documento.includes(aqDigits || aq)
    );
  })();

  const filteredPayments = (data?.payments ?? []).filter((p) => {
    const matchesSearch =
      !q ||
      p.companyName.toLowerCase().includes(q) ||
      p.companyCnpj.includes(qDigits || q) ||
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
              <div role="tablist" aria-label="Seções administrativas" className="inline-flex flex-wrap rounded-lg bg-[#eae7de] p-1 gap-1 w-fit">
                {[
                  { id: 'clientes', label: `Clientes (${data.companies.length})` },
                  { id: 'contadores', label: `Contadores (${data.accountants.length})` },
                  { id: 'notificacoes', label: `Notificações (${reminderQueue.filter((r) => !r.reminderWhatsappSentAt).length})` },
                  { id: 'parametros', label: 'Parâmetros' },
                  { id: 'financeiro', label: `Financeiro (${data.payments.length})` },
                  { id: 'acessos', label: `Acessos (${data.users.length})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.id}
                    onClick={() => setTab(t.id as 'clientes' | 'contadores' | 'notificacoes' | 'parametros' | 'financeiro' | 'acessos')}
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
                  placeholder="Buscar empresa, contador, CNPJ, CNT ou e-mail..."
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
                    ['com_contador', 'Com contador'],
                    ['sem_contador', 'Sem contador'],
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
                          <th scope="col">Contador</th>
                          <th scope="col">Validade</th>
                          <th scope="col">Uso mês</th>
                          <th scope="col">Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCompanies.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="text-center text-sm text-[#6e7582] py-8">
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
                                {c.subscription?.includeOsAgenda && (
                                  <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3] text-[10px] font-bold">
                                    +OS/Agenda
                                  </span>
                                )}
                                <span className="block text-xs font-mono text-[#6e7582]">
                                  {c.subscription ? formatBRL(c.subscription.priceCents / 100) + '/mês' : ''}
                                </span>
                              </td>
                              <td data-label="Status">
                                <AdminStatusBadge status={c.subscription?.effectiveStatus ?? 'pending'} />
                              </td>
                              <td data-label="Contador" className="text-xs">
                                {c.accountant ? (
                                  <button
                                    type="button"
                                    onClick={() => openCompanyEditor(c)}
                                    className="text-left group cursor-pointer"
                                    title="Clique para alterar ou desvincular contador"
                                  >
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3] font-mono text-[11px] font-semibold">
                                      <Briefcase className="w-3 h-3" aria-hidden="true" />
                                      {c.accountant.codigo}
                                    </span>
                                    <span className="block text-[#374151] font-medium mt-0.5 group-hover:underline max-w-[180px] truncate">
                                      {c.accountant.nomeEscritorio}
                                    </span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openCompanyEditor(c)}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#6e7582] hover:text-[#0f6e56] cursor-pointer"
                                  >
                                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    Vincular contador
                                  </button>
                                )}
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

            {/* ABA: CONTADORES */}
            {tab === 'contadores' && (
              <section className="card overflow-hidden">
                <div tabIndex={0} role="region" aria-label="Tabela de contadores cadastrados" className="responsive-table-wrap">
                  <table className="responsive-table">
                    <thead>
                      <tr>
                        <th scope="col">Escritório / Responsável</th>
                        <th scope="col">Contato</th>
                        <th scope="col">Clientes vinculados</th>
                        <th scope="col">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAccountants.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="text-center text-sm text-[#6e7582] py-8">
                            Nenhum contador cadastrado encontrado.
                          </td>
                        </tr>
                      ) : (
                        filteredAccountants.map((a) => {
                          const linked = (data.companies ?? []).filter((c) => c.accountantId === a.id);
                          const shown = linked.slice(0, 3);
                          const extra = linked.length - shown.length;
                          return (
                            <tr key={a.id}>
                              <th scope="row" className="text-left font-normal">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-[#14181f]">{a.nomeEscritorio}</span>
                                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3] font-mono text-[11px] font-semibold">
                                    {a.codigo}
                                  </span>
                                  {!a.ativo && (
                                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#f1efe8] text-[#525866] border border-[#dcd7cb]">
                                      Inativo
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-[#525866] mt-0.5">
                                  {a.nomeResponsavel ? `${a.nomeResponsavel} • ` : ''}
                                  <span className="font-mono tabular">{formatDocument(a.documento)}</span>
                                  {a.crc ? ` • CRC ${a.crc}` : ''}
                                  {a.cidade ? ` • ${a.cidade}${a.uf ? `/${a.uf}` : ''}` : ''}
                                </p>
                              </th>
                              <td data-label="Contato" className="text-xs text-[#374151]">
                                <div>{a.email}</div>
                                {a.telefoneWhatsapp && (
                                  <div className="font-mono text-[#6e7582] mt-0.5">{a.telefoneWhatsapp}</div>
                                )}
                              </td>
                              <td data-label="Clientes vinculados" className="text-xs">
                                <div className="font-semibold text-[#14181f]">
                                  {a.clientsCount} {a.clientsCount === 1 ? 'cliente' : 'clientes'}
                                </div>
                                {shown.length > 0 ? (
                                  <div className="text-[#525866] mt-0.5 space-y-0.5">
                                    {shown.map((lc) => (
                                      <div key={lc.id} className="truncate max-w-[240px]">
                                        • {lc.nomeFantasia || lc.razaoSocial}
                                      </div>
                                    ))}
                                    {extra > 0 && (
                                      <div className="text-[#6e7582] font-medium">+{extra} outro(s)</div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="text-[#6e7582] mt-0.5">Nenhum vínculo ainda</div>
                                )}
                              </td>
                              <td data-label="Ações">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedLinkCompanyId('');
                                    setLinkAccModal(a);
                                  }}
                                  className="btn-secondary min-h-[36px] px-3 text-xs"
                                >
                                  <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  Vincular clientes
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* ABA: NOTIFICAÇÕES E LEMBRETES */}
            {tab === 'notificacoes' && (
              <section className="space-y-4">
                <form onSubmit={handleSaveNotifySettings} className="card p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold flex items-center gap-2 text-[#14181f]">
                        <BellRing className="w-5 h-5 text-[#0f6e56]" aria-hidden="true" />
                        Envio automático diário (WhatsApp QR Code + E-mail)
                      </h2>
                      <p className="text-xs text-[#525866] mt-0.5">
                        Cadastre seu telefone, conecte via QR Code (Evolution API ou Z-API) e todos os dias às 08h00 (BRT) o sistema dispara automaticamente os lembretes e resumos.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {waConnected ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3]">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          WhatsApp Conectado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#fef6e7] text-[#9a5b00] border border-[#f3d9a8]">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          {waProvider === 'link' ? 'Modo manual (wa.me)' : 'Desconectado'}
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={runningCron}
                        onClick={handleRunDailyCron}
                        className="btn-secondary text-xs min-h-[38px]"
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        {runningCron ? 'Disparando...' : 'Disparar rotina diária agora'}
                      </button>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="adm-notify-phone" className="field-label">Seu telefone / WhatsApp de envio</label>
                      <input
                        id="adm-notify-phone"
                        value={notifyPhone}
                        onChange={(e) => setNotifyPhone(e.target.value)}
                        placeholder="(49) 99999-9999"
                        className="input-field font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-notify-name" className="field-label">Nome exibido no rodapé</label>
                      <input
                        id="adm-notify-name"
                        value={notifySenderName}
                        onChange={(e) => setNotifySenderName(e.target.value)}
                        placeholder="Selo NFS Notificações"
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-wa-prov" className="field-label">Modo de envio WhatsApp</label>
                      <select
                        id="adm-wa-prov"
                        value={waProvider}
                        onChange={(e) => setWaProvider(e.target.value as 'link' | 'evolution' | 'zapi')}
                        className="input-field"
                      >
                        <option value="link">Manual (link wa.me)</option>
                        <option value="evolution">Automático — Evolution API (QR Code)</option>
                        <option value="zapi">Automático — Z-API (QR Code)</option>
                      </select>
                    </div>
                  </div>

                  {waProvider !== 'link' && (
                    <div className="p-4 rounded-lg bg-[#faf9f5] border border-[#e4e1d8] space-y-3">
                      <p className="text-xs text-[#525866]">
                        <strong>Por que precisa da Evolution API ou Z-API?</strong> A Vercel Serverless não mantém conexão aberta com o WhatsApp Web por conta própria. Conectando sua instância (Evolution API ou Z-API), o <strong>QR Code aparece aqui embaixo</strong> e os envios automáticos rodam todos os dias sem precisar abrir o celular.
                      </p>
                      <div className="grid sm:grid-cols-2 gap-3">
                        {waProvider === 'evolution' && (
                          <div>
                            <label htmlFor="adm-wa-url" className="field-label">URL do servidor Evolution API *</label>
                            <input
                              id="adm-wa-url"
                              value={waApiUrl}
                              onChange={(e) => setWaApiUrl(e.target.value)}
                              placeholder="https://evolution.seudominio.com.br"
                              className="input-field text-xs font-mono"
                            />
                          </div>
                        )}
                        <div>
                          <label htmlFor="adm-wa-inst" className="field-label">
                            {waProvider === 'zapi' ? 'Instance ID (Z-API) *' : 'Nome da instância *'}
                          </label>
                          <input
                            id="adm-wa-inst"
                            value={waInstance}
                            onChange={(e) => setWaInstance(e.target.value)}
                            placeholder={waProvider === 'zapi' ? '3C9F...' : 'selonfs-central'}
                            className="input-field text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label htmlFor="adm-wa-tok" className="field-label">
                            {waProvider === 'zapi' ? 'Token (Z-API)' : 'API Key (Evolution)'}{' '}
                            {hasWaToken ? '• já salvo (preencha só para trocar)' : '*'}
                          </label>
                          <input
                            id="adm-wa-tok"
                            type="password"
                            value={waToken}
                            onChange={(e) => setWaToken(e.target.value)}
                            placeholder={hasWaToken ? '••••••••••••' : 'Cole a chave/token'}
                            className="input-field text-xs font-mono"
                          />
                        </div>
                        {waProvider === 'zapi' && (
                          <div>
                            <label htmlFor="adm-wa-ctok" className="field-label">
                              Client-Token (opcional){' '}
                              {hasWaClientToken ? '• já salvo' : ''}
                            </label>
                            <input
                              id="adm-wa-ctok"
                              type="password"
                              value={waClientToken}
                              onChange={(e) => setWaClientToken(e.target.value)}
                              placeholder={hasWaClientToken ? '••••••••' : 'Opcional'}
                              className="input-field text-xs font-mono"
                            />
                          </div>
                        )}
                      </div>

                      {waQrBase64 && !waConnected && (
                        <div className="p-4 rounded-xl bg-white border border-[#bdded3] flex flex-col sm:flex-row items-center gap-4">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={waQrBase64}
                            alt="QR Code para conectar WhatsApp"
                            className="w-52 h-52 rounded-lg border border-[#e4e1d8] bg-white p-2"
                          />
                          <div className="space-y-2 text-center sm:text-left">
                            <p className="text-sm font-bold text-[#14181f]">
                              Leia o QR Code com o WhatsApp
                            </p>
                            <p className="text-xs text-[#525866] leading-relaxed">{waQrMessage}</p>
                            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f6e56]">
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              Aguardando confirmação automática...
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-2">
                      {waProvider !== 'link' && !waConnected && (
                        <button
                          type="button"
                          disabled={waBusy}
                          onClick={() => handleWaAction('qrcode')}
                          className="btn-secondary text-xs min-h-[40px] border-[#0f6e56] text-[#0f6e56]"
                        >
                          {waBusy ? (
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <QrCode className="w-4 h-4" aria-hidden="true" />
                          )}
                          Conectar via QR Code
                        </button>
                      )}
                      {waProvider !== 'link' && waConnected && (
                        <>
                          <button
                            type="button"
                            disabled={waBusy}
                            onClick={() => handleWaAction('test')}
                            className="btn-secondary text-xs min-h-[40px]"
                          >
                            <MessageCircle className="w-4 h-4 text-[#0f6e56]" aria-hidden="true" />
                            Enviar teste no meu WhatsApp
                          </button>
                          <button
                            type="button"
                            disabled={waBusy}
                            onClick={() => handleWaAction('disconnect')}
                            className="btn-secondary text-xs min-h-[40px] text-[#b42318]"
                          >
                            <Power className="w-4 h-4" aria-hidden="true" />
                            Desconectar
                          </button>
                        </>
                      )}
                    </div>
                    <button type="submit" disabled={savingNotify} className="btn-primary text-sm">
                      {savingNotify ? 'Salvando...' : 'Salvar configuração'}
                    </button>
                  </div>
                </form>

                <div className="card overflow-hidden">
                  <div className="p-4 border-b border-[#e4e1d8] flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#14181f]">
                        Fila de lembretes WhatsApp (janela configurada por cada empresa)
                      </h3>
                      <p className="text-xs text-[#525866]">
                        Clique em &ldquo;Enviar no WhatsApp&rdquo; para disparar pelo seu telefone — o texto já vem pronto com empresa, endereço, serviço, profissional e data/hora.
                      </p>
                    </div>
                    <button type="button" onClick={loadReminders} className="btn-secondary min-h-[34px] px-3 text-xs">
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      Atualizar fila
                    </button>
                  </div>
                  <div tabIndex={0} role="region" aria-label="Fila de lembretes" className="responsive-table-wrap">
                    <table className="responsive-table">
                      <thead>
                        <tr>
                          <th scope="col">Empresa / Serviço</th>
                          <th scope="col">Cliente</th>
                          <th scope="col">Atendimento</th>
                          <th scope="col">Status</th>
                          <th scope="col">Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reminderQueue.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="text-center text-sm text-[#6e7582] py-8">
                              Nenhum lembrete de agenda dentro da janela configurada hoje.
                            </td>
                          </tr>
                        ) : (
                          reminderQueue.map((r) => (
                            <tr key={r.id}>
                              <th scope="row" className="text-left font-normal">
                                <p className="font-semibold text-[#14181f] text-sm">{r.companyName}</p>
                                <p className="text-xs text-[#525866]">
                                  {r.titulo}{r.staffName ? ` • ${r.staffName}` : ''}
                                </p>
                              </th>
                              <td data-label="Cliente" className="text-xs">
                                <div className="font-semibold text-[#14181f]">{r.customerName}</div>
                                <div className="font-mono text-[#6e7582]">{r.customerPhone || r.customerEmail || 'sem contato'}</div>
                              </td>
                              <td data-label="Atendimento" className="text-xs whitespace-nowrap">
                                <div>{formatDateTimeBR(r.inicioEm)}</div>
                                <div className="text-[#6e7582]">Config: {r.daysBeforeConfig}d antes</div>
                              </td>
                              <td data-label="Status" className="text-xs space-y-0.5">
                                <div className={r.reminderEmailSentAt ? 'text-[#0f6e56] font-semibold' : 'text-[#6e7582]'}>
                                  E-mail: {r.reminderEmailSentAt ? 'Enviado' : 'Pendente'}
                                </div>
                                <div className={r.reminderWhatsappSentAt ? 'text-[#0f6e56] font-semibold' : 'text-[#9a5b00] font-semibold'}>
                                  WhatsApp: {r.reminderWhatsappSentAt ? 'Enviado' : 'Pendente'}
                                </div>
                              </td>
                              <td data-label="Ações">
                                <div className="flex flex-wrap gap-1.5">
                                  <a
                                    href={r.whatsappUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => handleMarkReminderWaSent(r.id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3]"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                    Enviar no WhatsApp
                                  </a>
                                  {!r.reminderWhatsappSentAt && (
                                    <button
                                      type="button"
                                      onClick={() => handleMarkReminderWaSent(r.id)}
                                      className="btn-secondary min-h-[30px] px-2 text-xs"
                                    >
                                      Marcar enviado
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

            {/* ABA: PARÂMETROS (ASSISTENTE DE AJUDA IA) */}
            {tab === 'parametros' && (
              <section className="space-y-4">
                <form onSubmit={handleSaveAiSettings} className="card p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold flex items-center gap-2 text-[#14181f]">
                        <SlidersHorizontal className="w-5 h-5 text-[#0f6e56]" aria-hidden="true" />
                        Assistente de Ajuda IA (DeepSeek)
                      </h2>
                      <p className="text-xs text-[#525866] mt-0.5">
                        Exibe um botão discreto de &ldquo;Ajuda&rdquo; no app do cliente. O bot responde somente dúvidas sobre os recursos e utilização do Selo NFS.
                      </p>
                    </div>
                    <div className="shrink-0">
                      {aiHelpEnabled && hasDeepseekApiKey ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3]">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Ativo • Chave configurada
                        </span>
                      ) : !aiHelpEnabled ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#f1efe8] text-[#525866] border border-[#dcd7cb]">
                          Desativado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#fef6e7] text-[#9a5b00] border border-[#f3d9a8]">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          Sem chave cadastrada
                        </span>
                      )}
                    </div>
                  </div>

                  <label className="flex items-start gap-3 p-3.5 rounded-lg bg-[#faf9f5] border border-[#e4e1d8] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiHelpEnabled}
                      onChange={(e) => setAiHelpEnabled(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-[#0f6e56]"
                    />
                    <span className="text-sm text-[#14181f]">
                      <strong className="block">Ativar chat de ajuda no app do cliente</strong>
                      <span className="text-xs text-[#525866]">
                        Quando desativado (ou sem chave salva), o ícone flutuante fica oculto automaticamente.
                      </span>
                    </span>
                  </label>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="adm-deepseek-key" className="field-label">
                        Chave API DeepSeek{' '}
                        {hasDeepseekApiKey ? '• já salva (preencha só para trocar)' : '*'}
                      </label>
                      <input
                        id="adm-deepseek-key"
                        type="password"
                        autoComplete="new-password"
                        value={deepseekApiKeyInput}
                        onChange={(e) => setDeepseekApiKeyInput(e.target.value)}
                        placeholder={hasDeepseekApiKey ? '••••••••••••••••••••' : 'sk-...'}
                        className="input-field text-xs font-mono"
                      />
                      <p className="text-[11px] text-[#6e7582] mt-1">
                        A chave é criptografada com AES-256 antes de ser gravada no banco e nunca é exposta ao navegador do cliente.
                      </p>
                    </div>
                    <div>
                      <label htmlFor="adm-deepseek-model" className="field-label">Modelo DeepSeek</label>
                      <select
                        id="adm-deepseek-model"
                        value={deepseekModel}
                        onChange={(e) =>
                          setDeepseekModel(e.target.value as 'deepseek-chat' | 'deepseek-reasoner')
                        }
                        className="input-field text-sm"
                      >
                        <option value="deepseek-chat">deepseek-chat — Rápido e econômico (Recomendado)</option>
                        <option value="deepseek-reasoner">deepseek-reasoner — Raciocínio avançado</option>
                      </select>
                    </div>
                  </div>

                  {aiTestResult && (
                    <div
                      role="status"
                      className={`p-3 rounded-lg text-xs font-medium border flex items-center gap-2 ${
                        aiTestResult.ok
                          ? 'bg-[#ecf6f2] border-[#bdded3] text-[#0f6e56]'
                          : 'bg-[#fef3f2] border-[#f5ccc8] text-[#b42318]'
                      }`}
                    >
                      {aiTestResult.ok ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>{aiTestResult.text}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={testingAi || (!deepseekApiKeyInput.trim() && !hasDeepseekApiKey)}
                        onClick={handleTestDeepseek}
                        className="btn-secondary text-xs min-h-[40px] border-[#0f6e56] text-[#0f6e56]"
                      >
                        {testingAi ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Sparkles className="w-4 h-4" aria-hidden="true" />
                        )}
                        Testar conexão DeepSeek
                      </button>
                      {hasDeepseekApiKey && (
                        <button
                          type="button"
                          disabled={savingAi}
                          onClick={handleClearDeepseekKey}
                          className="btn-secondary text-xs min-h-[40px] text-[#b42318]"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                          Remover chave
                        </button>
                      )}
                    </div>
                    <button type="submit" disabled={savingAi} className="btn-primary text-sm">
                      {savingAi ? 'Salvando...' : 'Salvar parâmetros'}
                    </button>
                  </div>
                </form>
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

          <div className="p-3.5 rounded-lg bg-[#f4f8f6] border border-[#cde0d8] space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#14181f]">
              <Briefcase className="w-4 h-4 text-[#0f6e56]" aria-hidden="true" />
              Contador vinculado (Portal do Contador)
            </div>
            {(data?.accountants.length ?? 0) > 0 ? (
              <>
                <input
                  type="search"
                  value={accountantSearch}
                  onChange={(e) => setAccountantSearch(e.target.value)}
                  placeholder="Filtrar por escritório, responsável, código CNT, CPF/CNPJ ou e-mail..."
                  className="input-field text-xs min-h-[38px]"
                />
                <label htmlFor="adm-accountant" className="visually-hidden">Selecionar contador</label>
                <select
                  id="adm-accountant"
                  value={editForm.accountantId}
                  onChange={(e) => setEditForm((f) => ({ ...f, accountantId: e.target.value }))}
                  className="input-field text-sm"
                >
                  <option value="">— Sem contador vinculado —</option>
                  {filteredModalAccountants.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nomeEscritorio} ({a.codigo}) — {formatDocument(a.documento)} • {a.email}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-[#525866]">
                  O vínculo libera acesso imediato de leitura aos XMLs e DANFSEs desta empresa no Portal do Contador.
                </p>
              </>
            ) : (
              <p className="text-xs text-[#525866]">
                Nenhum contador cadastrado ainda no Portal do Contador.
              </p>
            )}
          </div>

          <label className="flex items-center gap-2 text-sm font-semibold text-[#0f6e56] cursor-pointer">
            <input
              type="checkbox"
              checked={editForm.includeOsAgenda}
              onChange={(e) => setEditForm((f) => ({ ...f, includeOsAgenda: e.target.checked }))}
              className="w-4 h-4 accent-[#0f6e56]"
            />
            Liberar módulo Ordens de Serviço + Agenda da Equipe
          </label>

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

      {/* Dialog: Vincular clientes ao contador */}
      <NativeDialog
        open={Boolean(linkAccModal)}
        onClose={() => {
          setSelectedLinkCompanyId('');
          setLinkAccModal(null);
        }}
        title={linkAccModal ? `Gerenciar clientes de ${linkAccModal.nomeEscritorio}` : 'Gerenciar clientes'}
      >
        {linkAccModal && (() => {
          const allComps = data?.companies ?? [];
          const linkedComps = allComps.filter((c) => c.accountantId === linkAccModal.id);
          const availableComps = allComps.filter((c) => c.accountantId !== linkAccModal.id);
          return (
            <div className="space-y-4">
              <div className="text-xs text-[#525866] flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3] font-mono font-semibold">
                  {linkAccModal.codigo}
                </span>
                <span>{linkAccModal.email}</span>
                <span className="font-mono">{formatDocument(linkAccModal.documento)}</span>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6e7582]">
                  Clientes vinculados ({linkedComps.length})
                </h3>
                {linkedComps.length === 0 ? (
                  <p className="text-xs text-[#6e7582] p-3 rounded-lg bg-[#faf9f5] border border-[#e4e1d8]">
                    Nenhum cliente vinculado a este contador ainda.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#e4e1d8] rounded-lg border border-[#e4e1d8] bg-white max-h-56 overflow-y-auto">
                    {linkedComps.map((c) => (
                      <li key={c.id} className="p-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#14181f] truncate">
                            {c.nomeFantasia || c.razaoSocial}
                          </p>
                          <p className="text-xs font-mono text-[#6e7582] truncate">
                            {formatCnpj(c.cnpj)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={linkingBusy}
                          onClick={() => handleLinkClient(c.id, null)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#fef3f2] text-[#b42318] border border-[#f5ccc8] cursor-pointer shrink-0 disabled:opacity-50"
                        >
                          <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
                          Desvincular
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (selectedLinkCompanyId) {
                    handleLinkClient(selectedLinkCompanyId, linkAccModal.id);
                  }
                }}
                className="p-3.5 rounded-lg bg-[#faf9f5] border border-[#e4e1d8] space-y-3"
              >
                <label htmlFor="acc-link-company" className="field-label">
                  Vincular novo cliente a este contador
                </label>
                {availableComps.length === 0 ? (
                  <p className="text-xs text-[#6e7582]">
                    Todas as empresas cadastradas já estão vinculadas a este contador.
                  </p>
                ) : (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      id="acc-link-company"
                      value={selectedLinkCompanyId}
                      onChange={(e) => setSelectedLinkCompanyId(e.target.value)}
                      className="input-field text-xs flex-1"
                    >
                      <option value="">Selecione um cliente...</option>
                      {availableComps.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nomeFantasia || c.razaoSocial} ({formatCnpj(c.cnpj)})
                          {c.accountant ? ` [Atual: ${c.accountant.nomeEscritorio}]` : ''}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={!selectedLinkCompanyId || linkingBusy}
                      className="btn-primary text-xs min-h-[40px] shrink-0 disabled:opacity-50"
                    >
                      <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                      {linkingBusy ? 'Salvando...' : 'Vincular cliente'}
                    </button>
                  </div>
                )}
              </form>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLinkCompanyId('');
                    setLinkAccModal(null);
                  }}
                  className="btn-secondary text-sm"
                >
                  Fechar
                </button>
              </div>
            </div>
          );
        })()}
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
