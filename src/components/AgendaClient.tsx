'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  Plus,
  BellRing,
  Settings2,
  Mail,
  MessageCircle,
  CheckCircle2,
  Play,
  FilePlus2,
  Trash2,
  Send,
  ExternalLink,
  Clock,
  MapPin,
  Users,
  UserPlus,
} from 'lucide-react';
import { NativeDialog } from './NativeDialog';
import { QuickCustomerModal, type QuickCustomerCreated } from './QuickCustomerModal';
import { LocationPicker } from './LocationPicker';
import { FreeMapViewer, buildCustomerAddressString } from './FreeMapViewer';
import { formatBRL, formatPhone } from '@/lib/validators';

interface CustomerOpt {
  id: string;
  nome: string;
  documento: string;
  email: string | null;
  telefoneWhatsapp: string | null;
  logradouro?: string | null;
  numero?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  uf?: string | null;
}

interface ServiceOpt {
  id: string;
  nome: string;
  codigoLc116: string;
  codigoNbs: string;
  descricaoPadrao: string;
  valorSugerido: number;
}

interface OrderOpt {
  id: string;
  numero: number;
  titulo: string;
  customerId: string;
  discriminacao: string;
  codigoLc116: string;
  codigoNbs: string | null;
  valorServicos: number;
  localAtendimento?: string | null;
  localLatitude?: number | null;
  localLongitude?: number | null;
}

interface StaffRow {
  id: string;
  nome: string;
  cargo: string | null;
  corAgenda: string;
  isOwner: boolean;
  ativo: boolean;
}

interface AppointmentRow {
  id: string;
  customerId: string;
  staffMemberId: string | null;
  serviceOrderId: string | null;
  titulo: string;
  descricaoServico: string;
  codigoLc116: string | null;
  codigoNbs: string | null;
  valorEstimado: number;
  localAtendimento: string | null;
  localLatitude?: number | null;
  localLongitude?: number | null;
  inicioEm: string;
  fimEm: string;
  status: string;
  observacoes: string | null;
  reminderEmailSentAt: string | null;
  reminderWhatsappSentAt: string | null;
  invoiceId: string | null;
  customer: {
    id: string;
    nome: string;
    email: string | null;
    telefoneWhatsapp: string | null;
    logradouro?: string | null;
    numero?: string | null;
    bairro?: string | null;
    cidade?: string | null;
    uf?: string | null;
  } | null;
  staff: { id: string; nome: string; corAgenda: string } | null;
  serviceOrder: { id: string; numero: number; status: string } | null;
  invoice: { id: string; numero: number; publicToken: string } | null;
  whatsappReminderUrl: string;
}

interface AgendaSettings {
  agendaReminderEnabled: boolean;
  agendaReminderDaysBefore: number;
  agendaReminderSendEmail: boolean;
  agendaReminderSendWhatsapp: boolean;
  agendaDailyDigestEnabled: boolean;
  agendaDailyDigestEmail: boolean;
  agendaDailyDigestWhatsapp: boolean;
  agendaReminderCustomNote: string;
  agendaLastDigestDate: string | null;
}

const STATUS_META: Record<string, { label: string; cls: string }> = {
  agendado: { label: 'Agendado', cls: 'bg-[#eef4fb] text-[#1d4ed8] border-[#c8dcf6]' },
  confirmado: { label: 'Confirmado', cls: 'bg-[#f4f1fb] text-[#5b21b6] border-[#d8cef2]' },
  em_atendimento: { label: 'Em atendimento', cls: 'bg-[#fef6e7] text-[#9a5b00] border-[#f3d9a8]' },
  concluido: { label: 'Concluído', cls: 'bg-[#ecf6f2] text-[#0f6e56] border-[#bdded3]' },
  cancelado: { label: 'Cancelado', cls: 'bg-[#f1efe8] text-[#525866] border-[#dcd7cb]' },
  nao_compareceu: { label: 'Não compareceu', cls: 'bg-[#fef3f2] text-[#b42318] border-[#f5ccc8]' },
};

function todayKeyBr(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  return `${parts.find((p) => p.type === 'year')?.value}-${parts.find((p) => p.type === 'month')?.value}-${parts.find((p) => p.type === 'day')?.value}`;
}

function addDaysKey(base: string, days: number): string {
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function formatDayHeading(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  }).format(new Date(iso));
}

function formatTimeBr(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

function dayKeyFromIso(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(iso));
  return `${parts.find((p) => p.type === 'year')?.value}-${parts.find((p) => p.type === 'month')?.value}-${parts.find((p) => p.type === 'day')?.value}`;
}

export function AgendaClient({
  customers,
  services,
  openOrders,
  companyName,
}: {
  customers: CustomerOpt[];
  services: ServiceOpt[];
  openOrders: OrderOpt[];
  companyName: string;
  ownerName: string;
}) {
  const today = todayKeyBr();
  const [mode, setMode] = useState<'dia' | 'semana' | 'periodo'>('semana');
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(addDaysKey(today, 6));
  const [staffFilter, setStaffFilter] = useState('todos');

  const [customerList, setCustomerList] = useState<CustomerOpt[]>(customers);
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [openMapAptId, setOpenMapAptId] = useState<string | null>(null);
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [settings, setSettings] = useState<AgendaSettings>({
    agendaReminderEnabled: true,
    agendaReminderDaysBefore: 1,
    agendaReminderSendEmail: true,
    agendaReminderSendWhatsapp: true,
    agendaDailyDigestEnabled: true,
    agendaDailyDigestEmail: true,
    agendaDailyDigestWhatsapp: true,
    agendaReminderCustomNote: '',
    agendaLastDigestDate: null,
  });
  const [platformWaNumber, setPlatformWaNumber] = useState<string | null>(null);
  const [platformWaConnected, setPlatformWaConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  // Modal criar agendamento
  const [newOpen, setNewOpen] = useState(false);
  const [savingApt, setSavingApt] = useState(false);
  const [aptForm, setAptForm] = useState({
    customerId: customers[0]?.id ?? '',
    staffMemberId: '',
    serviceOrderId: '',
    servicePresetId: services[0]?.id ?? '',
    titulo: '',
    descricaoServico: services[0]?.descricaoPadrao ?? '',
    codigoLc116: services[0]?.codigoLc116 ?? '17.01',
    codigoNbs: services[0]?.codigoNbs ?? '',
    valorEstimado: services[0] ? String(services[0].valorSugerido || '') : '',
    localAtendimento: '',
    localLatitude: null as number | null,
    localLongitude: null as number | null,
    date: today,
    startTime: '09:00',
    endTime: '10:00',
    observacoes: '',
    criarOs: true,
  });

  // Modal configurações de lembrete
  const [cfgOpen, setCfgOpen] = useState(false);
  const [savingCfg, setSavingCfg] = useState(false);
  const [cfgForm, setCfgForm] = useState<AgendaSettings>(settings);

  // Modal resumo diário
  const [digestOpen, setDigestOpen] = useState(false);
  const [digestLoading, setDigestLoading] = useState(false);
  const [digestResult, setDigestResult] = useState<{
    dateKey: string;
    totalAppointments: number;
    emailsSent: number;
    owner: { nome: string; email: string; whatsappUrl: string };
    staff: Array<{ id: string; nome: string; count: number; emailSent: boolean; whatsappUrl: string }>;
  } | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const qs = new URLSearchParams({ from: fromDate, to: toDate });
      if (staffFilter !== 'todos') qs.set('staffId', staffFilter);
      const res = await fetch(`/api/appointments?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao carregar agenda.');
        return;
      }
      setAppointments(data.appointments ?? []);
      setStaff(data.staff ?? []);
      if (data.agendaSettings) {
        setSettings(data.agendaSettings);
        setCfgForm(data.agendaSettings);
      }
      setPlatformWaNumber(data.platformWhatsappNumber ?? null);
      setPlatformWaConnected(Boolean(data.platformWhatsappConnected));
    } catch {
      setError('Falha de rede ao carregar agenda.');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, staffFilter]);

  useEffect(() => {
    load();
  }, [load]);

  function switchMode(next: 'dia' | 'semana' | 'periodo') {
    setMode(next);
    if (next === 'dia') {
      setFromDate(today);
      setToDate(today);
    } else if (next === 'semana') {
      setFromDate(today);
      setToDate(addDaysKey(today, 6));
    }
  }

  function applyOrderToApt(osId: string) {
    const o = openOrders.find((x) => x.id === osId);
    if (!o) {
      setAptForm((f) => ({ ...f, serviceOrderId: '' }));
      return;
    }
    setAptForm((f) => ({
      ...f,
      serviceOrderId: o.id,
      customerId: o.customerId,
      titulo: o.titulo,
      descricaoServico: o.discriminacao,
      codigoLc116: o.codigoLc116,
      codigoNbs: o.codigoNbs ?? '',
      valorEstimado: String(o.valorServicos),
      localAtendimento: o.localAtendimento ?? f.localAtendimento,
      localLatitude: o.localLatitude ?? f.localLatitude,
      localLongitude: o.localLongitude ?? f.localLongitude,
      criarOs: false,
    }));
  }

  function applyPresetToApt(presetId: string) {
    const s = services.find((x) => x.id === presetId);
    if (!s) {
      setAptForm((f) => ({ ...f, servicePresetId: '' }));
      return;
    }
    setAptForm((f) => ({
      ...f,
      servicePresetId: s.id,
      titulo: f.titulo || s.nome,
      descricaoServico: s.descricaoPadrao,
      codigoLc116: s.codigoLc116,
      codigoNbs: s.codigoNbs,
      valorEstimado: s.valorSugerido > 0 ? String(s.valorSugerido) : f.valorEstimado,
    }));
  }

  async function handleCreateApt(e: React.FormEvent) {
    e.preventDefault();
    setSavingApt(true);
    setError('');
    try {
      const inicioEm = new Date(`${aptForm.date}T${aptForm.startTime}:00-03:00`).toISOString();
      const fimEm = new Date(`${aptForm.date}T${aptForm.endTime}:00-03:00`).toISOString();
      const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: aptForm.customerId,
          staffMemberId: aptForm.staffMemberId || null,
          serviceOrderId: aptForm.serviceOrderId || null,
          servicePresetId: aptForm.servicePresetId || null,
          titulo: aptForm.titulo,
          descricaoServico: aptForm.descricaoServico,
          codigoLc116: aptForm.codigoLc116 || null,
          codigoNbs: aptForm.codigoNbs || null,
          valorEstimado: Number(aptForm.valorEstimado.replace(',', '.')) || 0,
          localAtendimento: aptForm.localAtendimento || null,
          localLatitude: aptForm.localLatitude,
          localLongitude: aptForm.localLongitude,
          inicioEm,
          fimEm,
          status: 'agendado',
          observacoes: aptForm.observacoes || null,
          criarOs: aptForm.criarOs && !aptForm.serviceOrderId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao agendar atendimento.');
        return;
      }
      setNewOpen(false);
      setAptForm((f) => ({
        ...f,
        titulo: '',
        observacoes: '',
        serviceOrderId: '',
        localAtendimento: '',
        localLatitude: null,
        localLongitude: null,
      }));
      setFeedback(data.serviceOrderId ? 'Agendamento criado com OS vinculada!' : 'Agendamento criado!');
      await load();
    } finally {
      setSavingApt(false);
    }
  }

  async function updateStatus(a: AppointmentRow, status: string) {
    setError('');
    const res = await fetch(`/api/appointments/${a.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || 'Não foi possível atualizar o status.');
      return;
    }
    setFeedback(
      status === 'concluido'
        ? `Atendimento "${a.titulo}" concluído! Já pode emitir a NFS-e em 1 clique.`
        : `Status atualizado para "${STATUS_META[status]?.label ?? status}".`
    );
    await load();
  }

  async function sendReminderEmail(a: AppointmentRow) {
    setError('');
    const res = await fetch(`/api/appointments/${a.id}/remind`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sendEmail: true }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || 'Falha ao enviar lembrete.');
      return;
    }
    if (d.emailSent) {
      setFeedback(`Lembrete por e-mail enviado para ${a.customer?.email}.`);
    } else {
      setError(d.emailError || 'Cliente sem e-mail cadastrado.');
    }
    await load();
  }

  async function markWaSent(a: AppointmentRow) {
    await fetch(`/api/appointments/${a.id}/remind`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markWhatsappSent: true }),
    });
    await load();
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingCfg(true);
    setError('');
    try {
      const res = await fetch('/api/appointments/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cfgForm),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || 'Erro ao salvar configurações.');
        return;
      }
      setCfgOpen(false);
      setFeedback('Configurações de lembrete e resumo diário salvas.');
      await load();
    } finally {
      setSavingCfg(false);
    }
  }

  async function runDailyDigest(sendEmails: boolean) {
    setDigestLoading(true);
    setDigestOpen(true);
    try {
      const res = await fetch('/api/appointments/digest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: today, sendEmails }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Erro ao gerar resumo do dia.');
        return;
      }
      setDigestResult(d);
      if (sendEmails) {
        setFeedback(`Resumo do dia processado (${d.emailsSent} e-mail(s) enviado(s)).`);
      }
    } finally {
      setDigestLoading(false);
    }
  }

  async function handleDelete(a: AppointmentRow) {
    if (!window.confirm(`Remover o agendamento "${a.titulo}"?`)) return;
    await fetch(`/api/appointments/${a.id}`, { method: 'DELETE' });
    setFeedback('Agendamento removido.');
    await load();
  }

  // Agrupar por dia (America/Sao_Paulo)
  const grouped = new Map<string, AppointmentRow[]>();
  for (const a of appointments) {
    const key = dayKeyFromIso(a.inicioEm);
    const list = grouped.get(key) ?? [];
    list.push(a);
    grouped.set(key, list);
  }
  const dayKeys = Array.from(grouped.keys()).sort();

  const activeStaff = staff.filter((s) => s.ativo);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <CalendarDays className="w-6 h-6 text-[#0f6e56]" aria-hidden="true" />
            Agenda da Equipe
          </h1>
          <p className="text-sm text-[#525866]">
            Visão consolidada de todos os funcionários (ou só você) • Lembrete ativo:{' '}
            <strong>{settings.agendaReminderDaysBefore} dia(s) antes</strong>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => runDailyDigest(false)}
            className="btn-secondary text-xs min-h-[40px]"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            Resumo do dia
          </button>
          <button
            type="button"
            onClick={() => setCfgOpen(true)}
            className="btn-secondary text-xs min-h-[40px]"
          >
            <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
            Lembretes
          </button>
          <button
            type="button"
            onClick={() => {
              setAptForm((f) => ({
                ...f,
                staffMemberId: f.staffMemberId || activeStaff[0]?.id || '',
              }));
              setNewOpen(true);
            }}
            className="btn-primary text-sm min-h-[40px]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Agendar
          </button>
        </div>
      </div>

      {staff.length === 0 && (
        <div className="p-3.5 rounded-lg bg-[#fef6e7] border border-[#f3d9a8] text-xs sm:text-sm text-[#7a4700] flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
            Cadastre seu próprio perfil (se trabalha sozinho) ou seus funcionários para separar a agenda por profissional.
          </span>
          <Link href="/app/equipe" className="font-semibold underline whitespace-nowrap">
            Ir para Equipe
          </Link>
        </div>
      )}

      {feedback && (
        <div role="status" className="p-3 rounded-lg bg-[#ecf6f2] border border-[#bdded3] text-sm text-[#0f6e56] flex justify-between items-center">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')} className="text-xs font-semibold underline cursor-pointer">
            Fechar
          </button>
        </div>
      )}
      {error && (
        <div role="alert" className="p-3 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-sm text-[#b42318]">
          {error}
        </div>
      )}

      {/* Filtros de Período e Funcionário */}
      <div className="card p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6e7582] mb-1">
              Visualização
            </span>
            <div className="inline-flex rounded-lg bg-[#eae7de] p-1 gap-1">
              {(
                [
                  ['dia', 'Hoje'],
                  ['semana', '7 dias'],
                  ['periodo', 'Período'],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => switchMode(id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    mode === id ? 'bg-white text-[#14181f] shadow-xs' : 'text-[#525866]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="ag-from" className="block text-[11px] font-semibold uppercase tracking-wider text-[#6e7582] mb-1">
              De
            </label>
            <input
              id="ag-from"
              type="date"
              value={fromDate}
              onChange={(e) => {
                setMode('periodo');
                setFromDate(e.target.value);
              }}
              className="input-field min-h-[38px] text-xs w-auto"
            />
          </div>
          <div>
            <label htmlFor="ag-to" className="block text-[11px] font-semibold uppercase tracking-wider text-[#6e7582] mb-1">
              Até
            </label>
            <input
              id="ag-to"
              type="date"
              value={toDate}
              onChange={(e) => {
                setMode('periodo');
                setToDate(e.target.value);
              }}
              className="input-field min-h-[38px] text-xs w-auto"
            />
          </div>
        </div>

        <div className="w-full lg:w-64">
          <label htmlFor="ag-staff-filter" className="block text-[11px] font-semibold uppercase tracking-wider text-[#6e7582] mb-1">
            Profissional
          </label>
          <select
            id="ag-staff-filter"
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            className="input-field min-h-[38px] text-xs"
          >
            <option value="todos">Todos os funcionários ({appointments.length})</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}{s.isOwner ? ' (Dono)' : ''}{!s.ativo ? ' [Inativo]' : ''}
              </option>
            ))}
            <option value="sem_profissional">Sem profissional atribuído</option>
          </select>
        </div>
      </div>

      {/* Agenda agrupada por dia */}
      {loading ? (
        <div className="card p-8 text-center text-sm text-[#525866]">Carregando agendamentos...</div>
      ) : dayKeys.length === 0 ? (
        <div className="card p-8 text-center space-y-3">
          <p className="text-sm text-[#525866]">Nenhum atendimento agendado neste período.</p>
          <button type="button" onClick={() => setNewOpen(true)} className="btn-primary text-sm">
            <Plus className="w-4 h-4" aria-hidden="true" />
            Criar agendamento
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {dayKeys.map((dk) => {
            const items = grouped.get(dk) ?? [];
            return (
              <section key={dk} className="space-y-2.5">
                <h2 className="text-sm font-bold capitalize text-[#14181f] flex items-center gap-2 border-b border-[#e4e1d8] pb-1.5">
                  {formatDayHeading(items[0].inicioEm)}
                  <span className="text-xs font-mono font-normal text-[#6e7582]">
                    ({items.length})
                  </span>
                </h2>
                <div className="space-y-2.5">
                  {items.map((a) => {
                    const st = STATUS_META[a.status] ?? STATUS_META.agendado;
                    return (
                      <article
                        key={a.id}
                        className="card p-4 border-l-4 space-y-3"
                        style={{ borderLeftColor: a.staff?.corAgenda ?? '#0f6e56' }}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#0f6e56]">
                                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                {formatTimeBr(a.inicioEm)} - {formatTimeBr(a.fimEm)}
                              </span>
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${st.cls}`}>
                                {st.label}
                              </span>
                              {a.staff && (
                                <span
                                  className="text-[11px] font-semibold px-2 py-0.5 rounded-full text-white"
                                  style={{ backgroundColor: a.staff.corAgenda }}
                                >
                                  {a.staff.nome}
                                </span>
                              )}
                              {a.serviceOrder && (
                                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#f1efe8] text-[#14181f]">
                                  OS #{String(a.serviceOrder.numero).padStart(4, '0')}
                                </span>
                              )}
                            </div>
                            <h3 className="text-base font-bold text-[#14181f]">{a.titulo}</h3>
                            <p className="text-xs text-[#525866]">
                              <strong>{a.customer?.nome ?? 'Cliente'}</strong>
                              {a.customer?.telefoneWhatsapp ? ` • ${formatPhone(a.customer.telefoneWhatsapp)}` : ''}
                              {a.customer?.email ? ` • ${a.customer.email}` : ''}
                            </p>
                            {(() => {
                              const displayAddr =
                                a.localAtendimento || buildCustomerAddressString(a.customer);
                              if (!displayAddr && typeof a.localLatitude !== 'number') return null;
                              const mapExpanded = openMapAptId === a.id;
                              return (
                                <div className="space-y-2 pt-1">
                                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#525866]">
                                    <span className="inline-flex items-center gap-1 min-w-0">
                                      <MapPin className="w-3.5 h-3.5 text-[#0f6e56] shrink-0" aria-hidden="true" />
                                      <span className="truncate">{displayAddr || 'Localização GPS marcada'}</span>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setOpenMapAptId(mapExpanded ? null : a.id)}
                                      className="text-xs font-semibold text-[#0f6e56] hover:underline cursor-pointer shrink-0"
                                    >
                                      {mapExpanded ? 'Ocultar mapa' : 'Ver mapa'}
                                    </button>
                                  </div>
                                  {mapExpanded && (
                                    <FreeMapViewer
                                      address={displayAddr}
                                      latitude={a.localLatitude}
                                      longitude={a.localLongitude}
                                      height={200}
                                    />
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                          {a.valorEstimado > 0 && (
                            <span className="text-base font-bold font-mono tabular text-[#14181f] shrink-0">
                              {formatBRL(a.valorEstimado)}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#f0ede5]">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6e7582]">
                            <span className="inline-flex items-center gap-1">
                              <Mail className="w-3 h-3" aria-hidden="true" />
                              {a.reminderEmailSentAt ? 'E-mail enviado' : 'E-mail pendente'}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MessageCircle className="w-3 h-3" aria-hidden="true" />
                              {a.reminderWhatsappSentAt ? 'WhatsApp enviado' : 'WhatsApp pendente'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <a
                              href={a.whatsappReminderUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => markWaSent(a)}
                              className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-lg text-xs font-semibold bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3]"
                            >
                              <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              Lembrete WA
                            </a>
                            {a.customer?.email && (
                              <button
                                type="button"
                                onClick={() => sendReminderEmail(a)}
                                className="btn-secondary min-h-[32px] px-2.5 text-xs"
                              >
                                <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                                E-mail
                              </button>
                            )}
                            {a.status !== 'em_atendimento' && a.status !== 'concluido' && a.status !== 'cancelado' && (
                              <button
                                type="button"
                                onClick={() => updateStatus(a, 'em_atendimento')}
                                className="btn-secondary min-h-[32px] px-2.5 text-xs"
                              >
                                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                                Iniciar
                              </button>
                            )}
                            {a.status !== 'concluido' && a.status !== 'cancelado' && (
                              <button
                                type="button"
                                onClick={() => updateStatus(a, 'concluido')}
                                className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-lg text-xs font-semibold bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3] cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Concluir
                              </button>
                            )}
                            {!a.invoice && a.status !== 'cancelado' && (
                              <Link
                                href={`/app/emitir?agendamento=${a.id}`}
                                className="btn-primary min-h-[32px] px-2.5 text-xs"
                              >
                                <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Emitir NFS-e
                              </Link>
                            )}
                            {a.invoice && (
                              <Link
                                href={`/nf/${a.invoice.publicToken}`}
                                target="_blank"
                                className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-lg text-xs font-semibold bg-[#e8f5ef] text-[#0b5643] border border-[#a7d5c3]"
                              >
                                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                NFS-e #{a.invoice.numero}
                              </Link>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDelete(a)}
                              className="btn-secondary min-h-[32px] px-2 text-xs text-[#b42318]"
                              aria-label="Excluir agendamento"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Dialog: Novo agendamento */}
      <NativeDialog
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="Novo agendamento"
        maxWidth="620px"
      >
        <form onSubmit={handleCreateApt} className="space-y-4">
          {openOrders.length > 0 && (
            <div>
              <label htmlFor="apt-os" className="field-label">Vincular a uma Ordem de Serviço aberta (opcional)</label>
              <select
                id="apt-os"
                value={aptForm.serviceOrderId}
                onChange={(e) => applyOrderToApt(e.target.value)}
                className="input-field text-sm"
              >
                <option value="">— Novo serviço avulso —</option>
                {openOrders.map((o) => (
                  <option key={o.id} value={o.id}>
                    OS #{String(o.numero).padStart(4, '0')} — {o.titulo} ({formatBRL(o.valorServicos)})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="apt-cust" className="field-label mb-0">Cliente *</label>
                <button
                  type="button"
                  onClick={() => setQuickCustOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f6e56] hover:underline cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  Novo cliente
                </button>
              </div>
              <select
                id="apt-cust"
                required
                value={aptForm.customerId}
                onChange={(e) => setAptForm((f) => ({ ...f, customerId: e.target.value }))}
                className="input-field"
              >
                <option value="">Selecione...</option>
                {customerList.map((c) => (
                  <option key={c.id} value={c.id}>{c.nome}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="apt-staff" className="field-label">Profissional</label>
              <select
                id="apt-staff"
                value={aptForm.staffMemberId}
                onChange={(e) => setAptForm((f) => ({ ...f, staffMemberId: e.target.value }))}
                className="input-field"
              >
                <option value="">— Sem profissional —</option>
                {activeStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}{s.isOwner ? ' (Dono)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!aptForm.serviceOrderId && services.length > 0 && (
            <div>
              <label htmlFor="apt-preset" className="field-label">Serviço favorito (opcional)</label>
              <select
                id="apt-preset"
                value={aptForm.servicePresetId}
                onChange={(e) => applyPresetToApt(e.target.value)}
                className="input-field"
              >
                <option value="">— Personalizado —</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome} ({formatBRL(s.valorSugerido)})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="apt-title" className="field-label">Título do serviço *</label>
              <input
                id="apt-title"
                required
                value={aptForm.titulo}
                onChange={(e) => setAptForm((f) => ({ ...f, titulo: e.target.value }))}
                placeholder="Ex: Consulta de retorno, Visita técnica..."
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="apt-val" className="field-label">Valor estimado (R$)</label>
              <input
                id="apt-val"
                value={aptForm.valorEstimado}
                onChange={(e) => setAptForm((f) => ({ ...f, valorEstimado: e.target.value }))}
                className="input-field font-mono tabular"
                placeholder="0,00"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="apt-date" className="field-label">Data *</label>
              <input
                id="apt-date"
                type="date"
                required
                value={aptForm.date}
                onChange={(e) => setAptForm((f) => ({ ...f, date: e.target.value }))}
                className="input-field text-xs"
              />
            </div>
            <div>
              <label htmlFor="apt-start" className="field-label">Início *</label>
              <input
                id="apt-start"
                type="time"
                required
                value={aptForm.startTime}
                onChange={(e) => setAptForm((f) => ({ ...f, startTime: e.target.value }))}
                className="input-field text-xs"
              />
            </div>
            <div>
              <label htmlFor="apt-end" className="field-label">Término *</label>
              <input
                id="apt-end"
                type="time"
                required
                value={aptForm.endTime}
                onChange={(e) => setAptForm((f) => ({ ...f, endTime: e.target.value }))}
                className="input-field text-xs"
              />
            </div>
          </div>

          <div>
            <label htmlFor="apt-desc" className="field-label">Descrição do serviço (usada no lembrete e na NFS-e) *</label>
            <textarea
              id="apt-desc"
              rows={2}
              required
              value={aptForm.descricaoServico}
              onChange={(e) => setAptForm((f) => ({ ...f, descricaoServico: e.target.value }))}
              className="input-field"
            />
          </div>

          <div className="p-3.5 rounded-lg bg-[#faf9f5] border border-[#e4e1d8]">
            <LocationPicker
              value={aptForm.localAtendimento}
              latitude={aptForm.localLatitude}
              longitude={aptForm.localLongitude}
              customerAddress={buildCustomerAddressString(
                customerList.find((c) => c.id === aptForm.customerId)
              )}
              onChange={(loc) =>
                setAptForm((f) => ({
                  ...f,
                  localAtendimento: loc.address,
                  localLatitude: loc.latitude,
                  localLongitude: loc.longitude,
                }))
              }
            />
          </div>

          {!aptForm.serviceOrderId && (
            <label className="flex items-center gap-2 text-sm text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                checked={aptForm.criarOs}
                onChange={(e) => setAptForm((f) => ({ ...f, criarOs: e.target.checked }))}
                className="w-4 h-4 accent-[#0f6e56]"
              />
              Criar também uma Ordem de Serviço (OS) vinculada automaticamente
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setNewOpen(false)} className="btn-secondary">
              Cancelar
            </button>
            <button type="submit" disabled={savingApt} className="btn-primary">
              {savingApt ? 'Agendando...' : 'Salvar agendamento'}
            </button>
          </div>
        </form>
      </NativeDialog>

      {/* Dialog: Configurações de Lembrete e Resumo */}
      <NativeDialog
        open={cfgOpen}
        onClose={() => setCfgOpen(false)}
        title="Configurar lembretes e resumo diário"
        maxWidth="520px"
      >
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <p className="text-xs text-[#525866] leading-relaxed">
            Os envios automáticos rodam diariamente às 08h00 (BRT) com os dados de <strong>{companyName}</strong>, serviço, profissional, data e hora
            {platformWaNumber ? ` (central: ${formatPhone(platformWaNumber)})` : ''}.
            {platformWaConnected ? (
              <span className="block text-[#0f6e56] font-semibold mt-1">
                ✓ WhatsApp automático conectado e ativo na plataforma.
              </span>
            ) : (
              <span className="block text-[#9a5b00] mt-1">
                WhatsApp em modo link rápido (wa.me) até a conexão via QR Code no servidor.
              </span>
            )}
          </p>

          {/* Bloco 1: Notificar meu cliente */}
          <div className="p-3.5 rounded-lg bg-[#f4f8f6] border border-[#cde0d8] space-y-3">
            <label className="flex items-center gap-2 text-sm font-bold text-[#14181f] cursor-pointer">
              <input
                type="checkbox"
                checked={cfgForm.agendaReminderEnabled}
                onChange={(e) => setCfgForm((f) => ({ ...f, agendaReminderEnabled: e.target.checked }))}
                className="w-4 h-4 accent-[#0f6e56]"
              />
              1. Notificar meu cliente antes do atendimento
            </label>

            {cfgForm.agendaReminderEnabled && (
              <div className="space-y-2.5 pl-6">
                <div>
                  <label htmlFor="cfg-days" className="field-label">Avisar cliente quantos dias antes?</label>
                  <input
                    id="cfg-days"
                    type="number"
                    min={0}
                    max={30}
                    value={cfgForm.agendaReminderDaysBefore}
                    onChange={(e) =>
                      setCfgForm((f) => ({ ...f, agendaReminderDaysBefore: Number(e.target.value) }))
                    }
                    className="input-field font-mono w-28 min-h-[38px]"
                  />
                  <p className="text-[11px] text-[#6e7582] mt-1">0 = mesmo dia • 1 = um dia antes • 2 = dois dias antes.</p>
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-[#374151] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfgForm.agendaReminderSendWhatsapp}
                    onChange={(e) => setCfgForm((f) => ({ ...f, agendaReminderSendWhatsapp: e.target.checked }))}
                    className="w-4 h-4 accent-[#0f6e56]"
                  />
                  Enviar lembrete por WhatsApp
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-[#374151] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfgForm.agendaReminderSendEmail}
                    onChange={(e) => setCfgForm((f) => ({ ...f, agendaReminderSendEmail: e.target.checked }))}
                    className="w-4 h-4 accent-[#0f6e56]"
                  />
                  Enviar lembrete por e-mail (se o cliente tiver e-mail cadastrado)
                </label>
                <div>
                  <label htmlFor="cfg-note" className="field-label">Observação fixa nos lembretes (opcional)</label>
                  <textarea
                    id="cfg-note"
                    rows={2}
                    value={cfgForm.agendaReminderCustomNote}
                    onChange={(e) => setCfgForm((f) => ({ ...f, agendaReminderCustomNote: e.target.value }))}
                    placeholder="Ex: Chegar com 10 min de antecedência."
                    className="input-field text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Bloco 2: Receber resumo diário da agenda */}
          <div className="p-3.5 rounded-lg bg-[#faf9f5] border border-[#e4e1d8] space-y-3">
            <label className="flex items-center gap-2 text-sm font-bold text-[#14181f] cursor-pointer">
              <input
                type="checkbox"
                checked={cfgForm.agendaDailyDigestEnabled}
                onChange={(e) => setCfgForm((f) => ({ ...f, agendaDailyDigestEnabled: e.target.checked }))}
                className="w-4 h-4 accent-[#0f6e56]"
              />
              2. Receber minha agenda todo dia (dono e funcionários)
            </label>

            {cfgForm.agendaDailyDigestEnabled && (
              <div className="space-y-2 pl-6">
                <label className="flex items-center gap-2 text-xs font-medium text-[#374151] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfgForm.agendaDailyDigestWhatsapp}
                    onChange={(e) => setCfgForm((f) => ({ ...f, agendaDailyDigestWhatsapp: e.target.checked }))}
                    className="w-4 h-4 accent-[#0f6e56]"
                  />
                  Receber resumo diário por WhatsApp
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-[#374151] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfgForm.agendaDailyDigestEmail}
                    onChange={(e) => setCfgForm((f) => ({ ...f, agendaDailyDigestEmail: e.target.checked }))}
                    className="w-4 h-4 accent-[#0f6e56]"
                  />
                  Receber resumo diário por e-mail
                </label>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCfgOpen(false)} className="btn-secondary">
              Cancelar
            </button>
            <button type="submit" disabled={savingCfg} className="btn-primary">
              {savingCfg ? 'Salvando...' : 'Salvar configurações'}
            </button>
          </div>
        </form>
      </NativeDialog>

      {/* Dialog: Resumo diário da agenda */}
      <NativeDialog
        open={digestOpen}
        onClose={() => setDigestOpen(false)}
        title="Resumo diário da agenda (Hoje)"
        maxWidth="540px"
      >
        {digestLoading || !digestResult ? (
          <p className="text-sm text-[#525866] py-6 text-center">Preparando resumo do dia...</p>
        ) : (
          <div className="space-y-4">
            <div className="p-3.5 rounded-lg bg-[#faf9f5] border border-[#e4e1d8] text-sm">
              <strong>{digestResult.totalAppointments}</strong> atendimento(s) programado(s) para hoje.
              {digestResult.emailsSent > 0 && (
                <span className="text-[#0f6e56] block text-xs mt-1">
                  {digestResult.emailsSent} e-mail(s) disparado(s).
                </span>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6e7582]">
                Dono / Administrador (toda a equipe)
              </p>
              <a
                href={digestResult.owner.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary w-full text-sm"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                Abrir resumo completo no WhatsApp
              </a>
            </div>

            {digestResult.staff.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#6e7582]">
                  Por funcionário
                </p>
                <ul className="divide-y divide-[#e4e1d8] rounded-lg border border-[#e4e1d8]">
                  {digestResult.staff.map((st) => (
                    <li key={st.id} className="p-3 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#14181f]">{st.nome}</p>
                        <p className="text-xs text-[#525866]">
                          {st.count} atendimento(s) {st.emailSent ? '• E-mail enviado' : ''}
                        </p>
                      </div>
                      <a
                        href={st.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3]"
                      >
                        <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        WhatsApp
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => runDailyDigest(true)}
                className="btn-secondary text-xs"
              >
                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                Enviar por e-mail agora
              </button>
              <button type="button" onClick={() => setDigestOpen(false)} className="btn-secondary text-xs">
                Fechar
              </button>
            </div>
          </div>
        )}
      </NativeDialog>

      <QuickCustomerModal
        open={quickCustOpen}
        onClose={() => setQuickCustOpen(false)}
        onCreated={(c: QuickCustomerCreated) => {
          setCustomerList((prev) => [c, ...prev]);
          setAptForm((f) => ({ ...f, customerId: c.id }));
          setFeedback(`Cliente "${c.nome}" cadastrado e selecionado!`);
        }}
      />
    </div>
  );
}
