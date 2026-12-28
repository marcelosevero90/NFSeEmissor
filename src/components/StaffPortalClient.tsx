'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  CalendarDays,
  Clock,
  MapPin,
  Phone,
  LogOut,
  CheckCircle2,
  Play,
  RefreshCw,
  Navigation,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { FreeMapViewer, buildCustomerAddressString, buildNavigationUrls } from './FreeMapViewer';
import { formatPhone } from '@/lib/validators';

interface StaffAppointment {
  id: string;
  titulo: string;
  descricaoServico: string;
  localAtendimento: string | null;
  localLatitude?: number | null;
  localLongitude?: number | null;
  inicioEm: string;
  fimEm: string;
  status: string;
  observacoes: string | null;
  customer: {
    id: string;
    nome: string;
    telefoneWhatsapp: string | null;
    logradouro: string | null;
    numero: string | null;
    bairro: string | null;
    cidade: string | null;
    uf: string | null;
  } | null;
  serviceOrder: { id: string; numero: number; status: string } | null;
}

const STATUS_META: Record<string, { label: string; cls: string }> = {
  agendado: { label: 'Agendado', cls: 'bg-[#eef4fb] text-[#1d4ed8] border-[#c8dcf6]' },
  confirmado: { label: 'Confirmado', cls: 'bg-[#f4f1fb] text-[#5b21b6] border-[#d8cef2]' },
  em_atendimento: { label: 'Em atendimento', cls: 'bg-[#fef6e7] text-[#9a5b00] border-[#f3d9a8]' },
  concluido: { label: 'Concluído', cls: 'bg-[#ecf6f2] text-[#0f6e56] border-[#bdded3]' },
  cancelado: { label: 'Cancelado', cls: 'bg-[#f1efe8] text-[#525866] border-[#dcd7cb]' },
  nao_compareceu: { label: 'Não compareceu', cls: 'bg-[#fef3f2] text-[#b42318] border-[#f5ccc8]' },
};

function todayBr(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  return `${parts.find((p) => p.type === 'year')?.value}-${parts.find((p) => p.type === 'month')?.value}-${parts.find((p) => p.type === 'day')?.value}`;
}

function addDays(base: string, days: number): string {
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function fmtDateHeading(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  }).format(new Date(iso));
}

function fmtTime(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

function keyFromIso(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(iso));
  return `${parts.find((p) => p.type === 'year')?.value}-${parts.find((p) => p.type === 'month')?.value}-${parts.find((p) => p.type === 'day')?.value}`;
}

export function StaffPortalClient({
  staffName,
  staffCargo,
  staffColor,
  companyName,
}: {
  staffName: string;
  staffCargo: string;
  staffColor: string;
  companyName: string;
}) {
  const router = useRouter();
  const today = todayBr();
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(addDays(today, 6));
  const [items, setItems] = useState<StaffAppointment[]>([]);
  const [openMapId, setOpenMapId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ from: fromDate, to: toDate });
      const res = await fetch(`/api/equipe/agenda?${qs.toString()}`, { cache: 'no-store' });
      if (res.status === 401) {
        router.push('/equipe/entrar');
        return;
      }
      const data = await res.json();
      setItems(data.appointments ?? []);
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, router]);

  useEffect(() => {
    load();
  }, [load]);

  async function changeStatus(id: string, status: string) {
    const res = await fetch(`/api/equipe/agenda/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setFeedback(
        status === 'concluido'
          ? 'Atendimento concluído! O administrador já foi liberado para emitir a NFS-e.'
          : 'Status atualizado.'
      );
      await load();
    }
  }

  async function handleLogout() {
    await fetch('/api/equipe/auth/logout', { method: 'POST' });
    router.push('/equipe/entrar');
    router.refresh();
  }

  const grouped = new Map<string, StaffAppointment[]>();
  for (const a of items) {
    const k = keyFromIso(a.inicioEm);
    const list = grouped.get(k) ?? [];
    list.push(a);
    grouped.set(k, list);
  }
  const dayKeys = Array.from(grouped.keys()).sort();

  return (
    <div className="min-h-dvh bg-[#f7f6f2] text-[#14181f]">
      <header className="sticky top-0 z-20 bg-white border-b border-[#e4e1d8]">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo href="/equipe" compact />
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#14181f] truncate">{companyName}</p>
              <p className="text-[11px] text-[#525866] truncate">
                <span
                  className="inline-block w-2 h-2 rounded-full mr-1"
                  style={{ backgroundColor: staffColor }}
                />
                {staffName} • {staffCargo}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={load}
              aria-label="Atualizar agenda"
              className="btn-secondary min-h-[36px] px-2.5 text-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="btn-secondary min-h-[36px] px-2.5 text-xs"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-[#0f6e56]" aria-hidden="true" />
              Minha Agenda
            </h1>
            <p className="text-xs text-[#525866]">Visualização exclusiva dos seus atendimentos.</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <button
              type="button"
              onClick={() => {
                setFromDate(today);
                setToDate(today);
              }}
              className="btn-secondary min-h-[36px] px-3 text-xs"
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => {
                setFromDate(today);
                setToDate(addDays(today, 6));
              }}
              className="btn-secondary min-h-[36px] px-3 text-xs"
            >
              7 dias
            </button>
            <input
              type="date"
              aria-label="Data inicial"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="input-field min-h-[36px] text-xs w-auto"
            />
            <input
              type="date"
              aria-label="Data final"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="input-field min-h-[36px] text-xs w-auto"
            />
          </div>
        </div>

        {feedback && (
          <div role="status" className="p-3 rounded-lg bg-[#ecf6f2] border border-[#bdded3] text-xs sm:text-sm text-[#0f6e56] flex justify-between items-center">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback('')} className="text-xs font-semibold underline cursor-pointer">
              Fechar
            </button>
          </div>
        )}

        {loading ? (
          <div className="card p-8 text-center text-sm text-[#525866]">Carregando sua agenda...</div>
        ) : dayKeys.length === 0 ? (
          <div className="card p-8 text-center text-sm text-[#525866]">
            Nenhum atendimento programado para você neste período.
          </div>
        ) : (
          <div className="space-y-5">
            {dayKeys.map((dk) => {
              const list = grouped.get(dk) ?? [];
              return (
                <section key={dk} className="space-y-2.5">
                  <h2 className="text-sm font-bold capitalize text-[#14181f] border-b border-[#e4e1d8] pb-1">
                    {fmtDateHeading(list[0].inicioEm)} ({list.length})
                  </h2>
                  {list.map((a) => {
                    const st = STATUS_META[a.status] ?? STATUS_META.agendado;
                    const addr =
                      a.localAtendimento || buildCustomerAddressString(a.customer);
                    const hasLocation =
                      Boolean(addr) ||
                      (typeof a.localLatitude === 'number' && typeof a.localLongitude === 'number');
                    const mapExpanded = openMapId === a.id;
                    const navUrls = hasLocation
                      ? buildNavigationUrls(addr, a.localLatitude, a.localLongitude)
                      : null;

                    return (
                      <article
                        key={a.id}
                        className="card p-4 border-l-4 space-y-2.5"
                        style={{ borderLeftColor: staffColor }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#0f6e56]">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            {fmtTime(a.inicioEm)} - {fmtTime(a.fimEm)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {a.serviceOrder && (
                              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#f1efe8]">
                                OS #{String(a.serviceOrder.numero).padStart(4, '0')}
                              </span>
                            )}
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${st.cls}`}>
                              {st.label}
                            </span>
                          </div>
                        </div>

                        <h3 className="text-base font-bold text-[#14181f]">{a.titulo}</h3>
                        <p className="text-xs text-[#374151]">{a.descricaoServico}</p>

                        <div className="text-xs text-[#525866] space-y-1">
                          <p>
                            Cliente: <strong className="text-[#14181f]">{a.customer?.nome ?? '—'}</strong>
                          </p>
                          {a.customer?.telefoneWhatsapp && (
                            <p className="inline-flex items-center gap-1 mr-3">
                              <Phone className="w-3.5 h-3.5 text-[#0f6e56]" aria-hidden="true" />
                              {formatPhone(a.customer.telefoneWhatsapp)}
                            </p>
                          )}
                          {hasLocation && (
                            <div className="space-y-2 pt-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="inline-flex items-center gap-1 min-w-0">
                                  <MapPin className="w-3.5 h-3.5 text-[#0f6e56] shrink-0" aria-hidden="true" />
                                  <span className="truncate">{addr || 'Localização GPS marcada'}</span>
                                </p>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setOpenMapId(mapExpanded ? null : a.id)}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f6e56] hover:underline cursor-pointer"
                                  >
                                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                                    {mapExpanded ? 'Ocultar mapa' : 'Ver mapa'}
                                  </button>
                                  {navUrls && (
                                    <a
                                      href={navUrls.googleRoute}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3] text-[11px] font-semibold"
                                    >
                                      <Navigation className="w-3 h-3" aria-hidden="true" />
                                      Rota
                                    </a>
                                  )}
                                </div>
                              </div>
                              {mapExpanded && (
                                <FreeMapViewer
                                  address={addr}
                                  latitude={a.localLatitude}
                                  longitude={a.localLongitude}
                                  height={210}
                                />
                              )}
                            </div>
                          )}
                        </div>

                        {a.status !== 'concluido' && a.status !== 'cancelado' && (
                          <div className="flex flex-wrap gap-2 pt-2 border-t border-[#f0ede5]">
                            {a.status !== 'em_atendimento' && (
                              <button
                                type="button"
                                onClick={() => changeStatus(a.id, 'em_atendimento')}
                                className="btn-secondary min-h-[36px] px-3 text-xs"
                              >
                                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                                Iniciar atendimento
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => changeStatus(a.id, 'concluido')}
                              className="btn-primary min-h-[36px] px-3 text-xs"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Marcar como concluído
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </section>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
