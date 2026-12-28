'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  Plus,
  Search,
  ClipboardList,
  FilePlus2,
  CalendarPlus,
  Trash2,
  CheckCircle2,
  Play,
  ExternalLink,
  Pencil,
  UserPlus,
  MapPin,
} from 'lucide-react';
import { NativeDialog } from './NativeDialog';
import { QuickCustomerModal, type QuickCustomerCreated } from './QuickCustomerModal';
import { LocationPicker } from './LocationPicker';
import { FreeMapViewer, buildCustomerAddressString } from './FreeMapViewer';
import { formatBRL, formatDocument, formatDateTimeBR } from '@/lib/validators';

interface CustomerOpt {
  id: string;
  nome: string;
  documento: string;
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
  aliquotaIss: number;
  issRetido: boolean;
  aliquotaIr: number;
  aliquotaPis: number;
  aliquotaCofins: number;
  aliquotaCsll: number;
  aliquotaInss: number;
}

interface StaffOpt {
  id: string;
  nome: string;
  corAgenda: string;
  ativo: boolean;
}

interface ServiceOrderRow {
  id: string;
  numero: number;
  customerId: string;
  staffMemberId: string | null;
  servicePresetId: string | null;
  titulo: string;
  codigoLc116: string;
  codigoNbs: string | null;
  discriminacao: string;
  observacoesTecnicas: string | null;
  informacoesComplementares: string | null;
  valorServicos: number;
  aliquotaIss: number;
  issRetido: boolean;
  aliquotaIr: number;
  aliquotaPis: number;
  aliquotaCofins: number;
  aliquotaCsll: number;
  aliquotaInss: number;
  status: string;
  prioridade: string;
  localAtendimento?: string | null;
  localLatitude?: number | null;
  localLongitude?: number | null;
  dataPrevista: string | null;
  concluidaEm: string | null;
  invoiceId: string | null;
  createdAt: string;
  customer: {
    id: string;
    nome: string;
    documento: string;
    logradouro?: string | null;
    numero?: string | null;
    bairro?: string | null;
    cidade?: string | null;
    uf?: string | null;
  } | null;
  staff: { id: string; nome: string; corAgenda: string } | null;
  invoice: { id: string; numero: number; publicToken: string } | null;
}

const STATUS_META: Record<string, { label: string; cls: string }> = {
  aberta: { label: 'Aberta', cls: 'bg-[#eef4fb] text-[#1d4ed8] border-[#c8dcf6]' },
  agendada: { label: 'Agendada', cls: 'bg-[#f4f1fb] text-[#5b21b6] border-[#d8cef2]' },
  em_andamento: { label: 'Em andamento', cls: 'bg-[#fef6e7] text-[#9a5b00] border-[#f3d9a8]' },
  concluida: { label: 'Concluída', cls: 'bg-[#ecf6f2] text-[#0f6e56] border-[#bdded3]' },
  faturada: { label: 'NFS-e emitida', cls: 'bg-[#e8f5ef] text-[#0b5643] border-[#a7d5c3]' },
  cancelada: { label: 'Cancelada', cls: 'bg-[#f1efe8] text-[#525866] border-[#dcd7cb]' },
};

const PRIORITY_META: Record<string, { label: string; cls: string }> = {
  baixa: { label: 'Baixa', cls: 'text-[#525866]' },
  normal: { label: 'Normal', cls: 'text-[#1d4ed8]' },
  alta: { label: 'Alta', cls: 'text-[#9a5b00]' },
  urgente: { label: 'Urgente', cls: 'text-[#b42318]' },
};

export function ServiceOrdersClient({
  customers,
  services,
  staff,
  defaultAliquotaIss,
}: {
  customers: CustomerOpt[];
  services: ServiceOpt[];
  staff: StaffOpt[];
  defaultAliquotaIss: number;
}) {
  const [orders, setOrders] = useState<ServiceOrderRow[]>([]);
  const [customerList, setCustomerList] = useState<CustomerOpt[]>(customers);
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [openMapOsId, setOpenMapOsId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('todas');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceOrderRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const emptyForm = () => {
    const firstSvc = services[0];
    return {
      customerId: customerList[0]?.id ?? '',
      staffMemberId: staff[0]?.id ?? '',
      servicePresetId: firstSvc?.id ?? '',
      titulo: '',
      codigoLc116: firstSvc?.codigoLc116 ?? '17.01',
      codigoNbs: firstSvc?.codigoNbs ?? '',
      discriminacao: firstSvc?.descricaoPadrao ?? '',
      observacoesTecnicas: '',
      informacoesComplementares: '',
      valorServicos: firstSvc ? String(firstSvc.valorSugerido || '') : '',
      aliquotaIss: String(firstSvc?.aliquotaIss ?? defaultAliquotaIss),
      issRetido: Boolean(firstSvc?.issRetido),
      aliquotaIr: String(firstSvc?.aliquotaIr ?? 0),
      aliquotaPis: String(firstSvc?.aliquotaPis ?? 0),
      aliquotaCofins: String(firstSvc?.aliquotaCofins ?? 0),
      aliquotaCsll: String(firstSvc?.aliquotaCsll ?? 0),
      aliquotaInss: String(firstSvc?.aliquotaInss ?? 0),
      status: 'aberta',
      prioridade: 'normal',
      agendarInicioEm: '',
      agendarFimEm: '',
      localAtendimento: '',
      localLatitude: null as number | null,
      localLongitude: null as number | null,
    };
  };

  const [form, setForm] = useState(emptyForm);

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await fetch('/api/service-orders', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao carregar ordens de serviço.');
        return;
      }
      setOrders(data.orders ?? []);
    } catch {
      setError('Falha de rede ao carregar ordens de serviço.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openNew() {
    setEditing(null);
    setForm(emptyForm());
    setModalOpen(true);
  }

  function openEdit(o: ServiceOrderRow) {
    setEditing(o);
    setForm({
      customerId: o.customerId,
      staffMemberId: o.staffMemberId ?? '',
      servicePresetId: o.servicePresetId ?? '',
      titulo: o.titulo,
      codigoLc116: o.codigoLc116,
      codigoNbs: o.codigoNbs ?? '',
      discriminacao: o.discriminacao,
      observacoesTecnicas: o.observacoesTecnicas ?? '',
      informacoesComplementares: o.informacoesComplementares ?? '',
      valorServicos: String(o.valorServicos),
      aliquotaIss: String(o.aliquotaIss),
      issRetido: o.issRetido,
      aliquotaIr: String(o.aliquotaIr),
      aliquotaPis: String(o.aliquotaPis),
      aliquotaCofins: String(o.aliquotaCofins),
      aliquotaCsll: String(o.aliquotaCsll),
      aliquotaInss: String(o.aliquotaInss),
      status: o.status,
      prioridade: o.prioridade,
      agendarInicioEm: '',
      agendarFimEm: '',
      localAtendimento: o.localAtendimento ?? '',
      localLatitude: o.localLatitude ?? null,
      localLongitude: o.localLongitude ?? null,
    });
    setModalOpen(true);
  }

  function applyPreset(presetId: string) {
    const s = services.find((x) => x.id === presetId);
    if (!s) {
      setForm((f) => ({ ...f, servicePresetId: '' }));
      return;
    }
    setForm((f) => ({
      ...f,
      servicePresetId: s.id,
      titulo: f.titulo || s.nome,
      codigoLc116: s.codigoLc116,
      codigoNbs: s.codigoNbs,
      discriminacao: s.descricaoPadrao,
      valorServicos: s.valorSugerido > 0 ? String(s.valorSugerido) : f.valorServicos,
      aliquotaIss: String(s.aliquotaIss),
      issRetido: s.issRetido,
      aliquotaIr: String(s.aliquotaIr),
      aliquotaPis: String(s.aliquotaPis),
      aliquotaCofins: String(s.aliquotaCofins),
      aliquotaCsll: String(s.aliquotaCsll),
      aliquotaInss: String(s.aliquotaInss),
    }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload: Record<string, unknown> = {
        customerId: form.customerId,
        staffMemberId: form.staffMemberId || null,
        servicePresetId: form.servicePresetId || null,
        titulo: form.titulo,
        codigoLc116: form.codigoLc116,
        codigoNbs: form.codigoNbs || null,
        discriminacao: form.discriminacao,
        observacoesTecnicas: form.observacoesTecnicas || null,
        informacoesComplementares: form.informacoesComplementares || null,
        valorServicos: Number(form.valorServicos.replace(',', '.')) || 0,
        aliquotaIss: Number(form.aliquotaIss.replace(',', '.')) || 0,
        issRetido: form.issRetido,
        aliquotaIr: Number(form.aliquotaIr.replace(',', '.')) || 0,
        aliquotaPis: Number(form.aliquotaPis.replace(',', '.')) || 0,
        aliquotaCofins: Number(form.aliquotaCofins.replace(',', '.')) || 0,
        aliquotaCsll: Number(form.aliquotaCsll.replace(',', '.')) || 0,
        aliquotaInss: Number(form.aliquotaInss.replace(',', '.')) || 0,
        status: form.status,
        prioridade: form.prioridade,
        localAtendimento: form.localAtendimento || null,
        localLatitude: form.localLatitude,
        localLongitude: form.localLongitude,
      };
      if (!editing && form.agendarInicioEm) {
        payload.agendarInicioEm = new Date(form.agendarInicioEm).toISOString();
        if (form.agendarFimEm) {
          payload.agendarFimEm = new Date(form.agendarFimEm).toISOString();
        }
      }

      const res = await fetch(
        editing ? `/api/service-orders/${editing.id}` : '/api/service-orders',
        {
          method: editing ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Não foi possível salvar a ordem de serviço.');
        return;
      }
      setModalOpen(false);
      setFeedback(
        editing
          ? `OS #${editing.numero} atualizada.`
          : data.appointmentId
          ? `OS #${data.numero} criada e adicionada à agenda!`
          : `OS #${data.numero} criada com sucesso.`
      );
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function quickStatus(o: ServiceOrderRow, status: string) {
    setError('');
    const res = await fetch(`/api/service-orders/${o.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || 'Erro ao atualizar status.');
      return;
    }
    setFeedback(`OS #${o.numero} marcada como "${STATUS_META[status]?.label ?? status}".`);
    await load();
  }

  async function handleDelete(o: ServiceOrderRow) {
    if (!window.confirm(`Excluir a OS #${o.numero} ("${o.titulo}")?`)) return;
    await fetch(`/api/service-orders/${o.id}`, { method: 'DELETE' });
    setFeedback(`OS #${o.numero} excluída.`);
    await load();
  }

  const q = search.trim().toLowerCase();
  const filtered = orders.filter((o) => {
    if (statusFilter !== 'todas' && o.status !== statusFilter) return false;
    if (!q) return true;
    return (
      String(o.numero).includes(q) ||
      o.titulo.toLowerCase().includes(q) ||
      o.discriminacao.toLowerCase().includes(q) ||
      (o.customer?.nome ?? '').toLowerCase().includes(q) ||
      (o.staff?.nome ?? '').toLowerCase().includes(q)
    );
  });

  const counts = {
    abertas: orders.filter((o) => ['aberta', 'agendada'].includes(o.status)).length,
    andamento: orders.filter((o) => o.status === 'em_andamento').length,
    concluidas: orders.filter((o) => o.status === 'concluida').length,
    faturadas: orders.filter((o) => o.status === 'faturada').length,
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-[#0f6e56]" aria-hidden="true" />
            Ordens de Serviço
          </h1>
          <p className="text-sm text-[#525866]">
            Acompanhe pelo celular, agende na equipe e emita a NFS-e preenchida em 1 clique.
          </p>
        </div>
        <button type="button" onClick={openNew} className="btn-primary text-sm min-h-[44px] shrink-0">
          <Plus className="w-4 h-4" aria-hidden="true" />
          Nova OS
        </button>
      </div>

      {/* Resumo rápido */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="card p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6e7582]">Abertas / Agendadas</p>
          <p className="text-2xl font-bold font-mono tabular text-[#1d4ed8] mt-1">{counts.abertas}</p>
        </div>
        <div className="card p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6e7582]">Em andamento</p>
          <p className="text-2xl font-bold font-mono tabular text-[#9a5b00] mt-1">{counts.andamento}</p>
        </div>
        <div className="card p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6e7582]">Prontas p/ NFS-e</p>
          <p className="text-2xl font-bold font-mono tabular text-[#0f6e56] mt-1">{counts.concluidas}</p>
        </div>
        <div className="card p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6e7582]">Faturadas</p>
          <p className="text-2xl font-bold font-mono tabular text-[#14181f] mt-1">{counts.faturadas}</p>
        </div>
      </div>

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

      {/* Filtros */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            ['todas', 'Todas'],
            ['aberta', 'Abertas'],
            ['agendada', 'Agendadas'],
            ['em_andamento', 'Em andamento'],
            ['concluida', 'Concluídas'],
            ['faturada', 'Faturadas'],
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setStatusFilter(k)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                statusFilter === k
                  ? 'bg-[#0f6e56] text-white border-[#0f6e56]'
                  : 'bg-white text-[#525866] border-[#d5d0c5] hover:bg-[#f1efe8]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="relative w-full md:max-w-xs">
          <Search className="w-4 h-4 text-[#6e7582] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar OS, cliente ou serviço..."
            className="input-field pl-10 min-h-[40px] text-sm"
          />
        </div>
      </div>

      {/* Lista mobile-first em cards */}
      {loading ? (
        <div className="card p-8 text-center text-sm text-[#525866]">Carregando ordens de serviço...</div>
      ) : filtered.length === 0 ? (
        <div className="card p-8 text-center space-y-3">
          <p className="text-sm text-[#525866]">Nenhuma ordem de serviço encontrada.</p>
          <button type="button" onClick={openNew} className="btn-primary text-sm">
            <Plus className="w-4 h-4" aria-hidden="true" />
            Criar primeira OS
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((o) => {
            const st = STATUS_META[o.status] ?? { label: o.status, cls: 'bg-[#f1efe8] text-[#525866] border-[#dcd7cb]' };
            const pr = PRIORITY_META[o.prioridade] ?? PRIORITY_META.normal;
            return (
              <article key={o.id} className="card p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#f1efe8] text-[#14181f]">
                        OS #{String(o.numero).padStart(4, '0')}
                      </span>
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${st.cls}`}>
                        {st.label}
                      </span>
                      <span className={`text-xs font-semibold ${pr.cls}`}>
                        • Prioridade {pr.label}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-[#14181f]">{o.titulo}</h2>
                    <p className="text-xs text-[#525866]">
                      <strong>{o.customer?.nome ?? 'Cliente'}</strong>
                      {o.customer?.documento ? ` (${formatDocument(o.customer.documento)})` : ''}
                      {o.staff ? ` • Responsável: ${o.staff.nome}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-lg font-bold font-mono tabular text-[#14181f]">
                      {formatBRL(o.valorServicos)}
                    </p>
                    <p className="text-[11px] font-mono text-[#6e7582]">
                      LC 116: {o.codigoLc116} • ISS {o.aliquotaIss}%
                    </p>
                  </div>
                </div>

                <p className="text-xs text-[#374151] bg-[#faf9f5] border border-[#eeebe3] rounded-lg p-2.5 line-clamp-2">
                  {o.discriminacao}
                </p>

                {(() => {
                  const displayAddr =
                    o.localAtendimento || buildCustomerAddressString(o.customer);
                  if (!displayAddr && typeof o.localLatitude !== 'number') return null;
                  const mapExpanded = openMapOsId === o.id;
                  return (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#525866]">
                        <span className="inline-flex items-center gap-1 min-w-0">
                          <MapPin className="w-3.5 h-3.5 text-[#0f6e56] shrink-0" aria-hidden="true" />
                          <span className="truncate">{displayAddr || 'Localização GPS salva'}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setOpenMapOsId(mapExpanded ? null : o.id)}
                          className="text-xs font-semibold text-[#0f6e56] hover:underline cursor-pointer shrink-0"
                        >
                          {mapExpanded ? 'Ocultar mapa' : 'Ver mapa'}
                        </button>
                      </div>
                      {mapExpanded && (
                        <FreeMapViewer
                          address={displayAddr}
                          latitude={o.localLatitude}
                          longitude={o.localLongitude}
                          height={200}
                        />
                      )}
                    </div>
                  );
                })()}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-[#6e7582]">
                    Criada em {formatDateTimeBR(o.createdAt)}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {o.status !== 'em_andamento' && o.status !== 'concluida' && o.status !== 'faturada' && o.status !== 'cancelada' && (
                      <button
                        type="button"
                        onClick={() => quickStatus(o, 'em_andamento')}
                        className="btn-secondary min-h-[34px] px-2.5 text-xs"
                      >
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        Iniciar
                      </button>
                    )}
                    {o.status !== 'concluida' && o.status !== 'faturada' && o.status !== 'cancelada' && (
                      <button
                        type="button"
                        onClick={() => quickStatus(o, 'concluida')}
                        className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg text-xs font-semibold bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3] cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Concluir
                      </button>
                    )}
                    {o.status !== 'faturada' && o.status !== 'cancelada' && (
                      <Link
                        href={`/app/emitir?os=${o.id}`}
                        className="btn-primary min-h-[34px] px-3 text-xs"
                      >
                        <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Emitir NFS-e
                      </Link>
                    )}
                    {o.invoice && (
                      <Link
                        href={`/nf/${o.invoice.publicToken}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg text-xs font-semibold bg-[#e8f5ef] text-[#0b5643] border border-[#a7d5c3]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        NFS-e #{o.invoice.numero}
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(o)}
                      className="btn-secondary min-h-[34px] px-2 text-xs"
                      aria-label="Editar OS"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(o)}
                      className="btn-secondary min-h-[34px] px-2 text-xs text-[#b42318]"
                      aria-label="Excluir OS"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Criar / Editar OS */}
      <NativeDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar OS #${String(editing.numero).padStart(4, '0')}` : 'Nova Ordem de Serviço'}
        maxWidth="680px"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="os-cust" className="field-label mb-0">Cliente *</label>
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
                id="os-cust"
                required
                value={form.customerId}
                onChange={(e) => setForm((f) => ({ ...f, customerId: e.target.value }))}
                className="input-field"
              >
                <option value="">Selecione...</option>
                {customerList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome} ({formatDocument(c.documento)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="os-staff" className="field-label">Profissional responsável</label>
              <select
                id="os-staff"
                value={form.staffMemberId}
                onChange={(e) => setForm((f) => ({ ...f, staffMemberId: e.target.value }))}
                className="input-field"
              >
                <option value="">— Não atribuído —</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.nome}</option>
                ))}
              </select>
            </div>
          </div>

          {services.length > 0 && (
            <div>
              <label htmlFor="os-preset" className="field-label">Carregar serviço favorito (preenche dados fiscais)</label>
              <select
                id="os-preset"
                value={form.servicePresetId}
                onChange={(e) => applyPreset(e.target.value)}
                className="input-field"
              >
                <option value="">— Preencher manualmente —</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome} ({s.codigoLc116}) — {formatBRL(s.valorSugerido)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="os-title" className="field-label">Título da OS *</label>
              <input
                id="os-title"
                required
                value={form.titulo}
                onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
                placeholder="Ex: Manutenção de ar-condicionado"
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="os-prio" className="field-label">Prioridade</label>
              <select
                id="os-prio"
                value={form.prioridade}
                onChange={(e) => setForm((f) => ({ ...f, prioridade: e.target.value }))}
                className="input-field"
              >
                <option value="baixa">Baixa</option>
                <option value="normal">Normal</option>
                <option value="alta">Alta</option>
                <option value="urgente">Urgente</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="os-val" className="field-label">Valor (R$) *</label>
              <input
                id="os-val"
                required
                value={form.valorServicos}
                onChange={(e) => setForm((f) => ({ ...f, valorServicos: e.target.value }))}
                className="input-field font-mono tabular"
                placeholder="0,00"
              />
            </div>
            <div>
              <label htmlFor="os-lc" className="field-label">Código LC 116 *</label>
              <input
                id="os-lc"
                required
                value={form.codigoLc116}
                onChange={(e) => setForm((f) => ({ ...f, codigoLc116: e.target.value }))}
                className="input-field font-mono"
              />
            </div>
            <div>
              <label htmlFor="os-iss" className="field-label">ISS (%)</label>
              <input
                id="os-iss"
                value={form.aliquotaIss}
                onChange={(e) => setForm((f) => ({ ...f, aliquotaIss: e.target.value }))}
                className="input-field font-mono"
              />
            </div>
          </div>

          <div>
            <label htmlFor="os-desc" className="field-label">Descrição do serviço (sai na NFS-e) *</label>
            <textarea
              id="os-desc"
              rows={3}
              required
              value={form.discriminacao}
              onChange={(e) => setForm((f) => ({ ...f, discriminacao: e.target.value }))}
              placeholder="Descreva detalhadamente o serviço..."
              className="input-field"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="os-obs-tec" className="field-label">Observações internas / técnicas</label>
              <input
                id="os-obs-tec"
                value={form.observacoesTecnicas}
                onChange={(e) => setForm((f) => ({ ...f, observacoesTecnicas: e.target.value }))}
                placeholder="Ex: Equipamento, endereço, peça..."
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="os-status" className="field-label">Status</label>
              <select
                id="os-status"
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                className="input-field"
              >
                <option value="aberta">Aberta</option>
                <option value="agendada">Agendada</option>
                <option value="em_andamento">Em andamento</option>
                <option value="concluida">Concluída</option>
                <option value="cancelada">Cancelada</option>
              </select>
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-[#faf9f5] border border-[#e4e1d8]">
            <LocationPicker
              value={form.localAtendimento}
              latitude={form.localLatitude}
              longitude={form.localLongitude}
              customerAddress={buildCustomerAddressString(
                customerList.find((c) => c.id === form.customerId)
              )}
              onChange={(loc) =>
                setForm((f) => ({
                  ...f,
                  localAtendimento: loc.address,
                  localLatitude: loc.latitude,
                  localLongitude: loc.longitude,
                }))
              }
            />
          </div>

          {!editing && (
            <div className="p-3.5 rounded-lg bg-[#f4f8f6] border border-[#cde0d8] space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0f6e56] flex items-center gap-1.5">
                <CalendarPlus className="w-4 h-4" aria-hidden="true" />
                Já agendar na Agenda (opcional)
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="os-ag-ini" className="field-label">Início</label>
                  <input
                    id="os-ag-ini"
                    type="datetime-local"
                    value={form.agendarInicioEm}
                    onChange={(e) => setForm((f) => ({ ...f, agendarInicioEm: e.target.value }))}
                    className="input-field text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="os-ag-fim" className="field-label">Término (opcional)</label>
                  <input
                    id="os-ag-fim"
                    type="datetime-local"
                    value={form.agendarFimEm}
                    onChange={(e) => setForm((f) => ({ ...f, agendarFimEm: e.target.value }))}
                    className="input-field text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Salvando...' : editing ? 'Salvar OS' : 'Criar OS'}
            </button>
          </div>
        </form>
      </NativeDialog>

      <QuickCustomerModal
        open={quickCustOpen}
        onClose={() => setQuickCustOpen(false)}
        onCreated={(c: QuickCustomerCreated) => {
          setCustomerList((prev) => [c, ...prev]);
          setForm((f) => ({ ...f, customerId: c.id }));
          setFeedback(`Cliente "${c.nome}" cadastrado e selecionado!`);
        }}
      />
    </div>
  );
}
