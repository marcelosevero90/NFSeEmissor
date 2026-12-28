'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  UsersRound,
  Plus,
  Pencil,
  Trash2,
  Power,
  KeyRound,
  Copy,
  CheckCircle2,
  XCircle,
  UserCheck,
} from 'lucide-react';
import { NativeDialog } from './NativeDialog';

interface StaffRow {
  id: string;
  nome: string;
  cargo: string | null;
  email: string | null;
  telefoneWhatsapp: string | null;
  corAgenda: string;
  isOwner: boolean;
  ativo: boolean;
  portalEnabled: boolean;
  hasPassword: boolean;
}

const COLORS = ['#0f6e56', '#1d4ed8', '#7c3aed', '#b45309', '#be123c', '#0e7490'];

export function StaffClient({
  ownerName,
  ownerEmail,
  ownerPhone,
}: {
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
}) {
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    nome: '',
    cargo: '',
    email: '',
    telefoneWhatsapp: '',
    corAgenda: '#0f6e56',
    isOwner: false,
    ativo: true,
    portalEnabled: false,
    portalPassword: '',
  });

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await fetch('/api/staff', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao carregar equipe.');
        return;
      }
      setStaff(data.staff ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openNew(asOwner = false) {
    setEditing(null);
    setForm({
      nome: asOwner ? ownerName : '',
      cargo: asOwner ? 'Titular / Responsável' : '',
      email: asOwner ? ownerEmail : '',
      telefoneWhatsapp: asOwner ? ownerPhone : '',
      corAgenda: COLORS[staff.length % COLORS.length],
      isOwner: asOwner,
      ativo: true,
      portalEnabled: false,
      portalPassword: '',
    });
    setModalOpen(true);
  }

  function openEdit(s: StaffRow) {
    setEditing(s);
    setForm({
      nome: s.nome,
      cargo: s.cargo ?? '',
      email: s.email ?? '',
      telefoneWhatsapp: s.telefoneWhatsapp ?? '',
      corAgenda: s.corAgenda,
      isOwner: s.isOwner,
      ativo: s.ativo,
      portalEnabled: s.portalEnabled,
      portalPassword: '',
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        nome: form.nome,
        cargo: form.cargo || null,
        email: form.email || null,
        telefoneWhatsapp: form.telefoneWhatsapp || null,
        corAgenda: form.corAgenda,
        isOwner: form.isOwner,
        ativo: form.ativo,
        portalEnabled: form.portalEnabled,
        portalPassword: form.portalPassword || null,
      };
      const res = await fetch(editing ? `/api/staff/${editing.id}` : '/api/staff', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Não foi possível salvar o profissional.');
        return;
      }
      setModalOpen(false);
      setFeedback(editing ? 'Profissional atualizado.' : 'Profissional cadastrado.');
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(s: StaffRow) {
    setError('');
    const res = await fetch(`/api/staff/${s.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ativo: !s.ativo }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || 'Erro ao alterar status.');
      return;
    }
    setFeedback(`${s.nome} foi ${s.ativo ? 'desativado' : 'ativado'}.`);
    await load();
  }

  async function handleDelete(s: StaffRow) {
    if (!window.confirm(`Remover "${s.nome}" da equipe? Os agendamentos antigos continuarão salvos.`)) return;
    await fetch(`/api/staff/${s.id}`, { method: 'DELETE' });
    setFeedback(`${s.nome} removido.`);
    await load();
  }

  const portalUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/equipe/entrar`
      : 'https://selonfs-seven.vercel.app/equipe/entrar';

  const hasOwnerProfile = staff.some((s) => s.isOwner);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <UsersRound className="w-6 h-6 text-[#0f6e56]" aria-hidden="true" />
            Equipe &amp; Acesso à Agenda
          </h1>
          <p className="text-sm text-[#525866]">
            Cadastre funcionários (ou você mesmo), ative/desative e crie o login exclusivo para ver apenas a própria agenda.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!hasOwnerProfile && (
            <button type="button" onClick={() => openNew(true)} className="btn-secondary text-sm min-h-[42px]">
              <UserCheck className="w-4 h-4" aria-hidden="true" />
              Incluir meu perfil
            </button>
          )}
          <button type="button" onClick={() => openNew(false)} className="btn-primary text-sm min-h-[42px]">
            <Plus className="w-4 h-4" aria-hidden="true" />
            Novo funcionário
          </button>
        </div>
      </div>

      {/* Link do portal dos funcionários */}
      <div className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#ecf6f2] border-[#bdded3]">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-[#0f6e56]">
            Link do Painel do Funcionário
          </p>
          <p className="text-sm font-mono text-[#14181f] truncate mt-0.5">{portalUrl}</p>
          <p className="text-xs text-[#374151] mt-0.5">
            Compartilhe com quem tem o acesso liberado abaixo. Eles não veem notas, faturamento nem clientes de outros colegas.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(portalUrl);
            setFeedback('Link do painel do funcionário copiado!');
          }}
          className="btn-secondary text-xs min-h-[38px] bg-white shrink-0"
        >
          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
          Copiar link
        </button>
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

      {loading ? (
        <div className="card p-8 text-center text-sm text-[#525866]">Carregando equipe...</div>
      ) : staff.length === 0 ? (
        <div className="card p-8 text-center space-y-3">
          <p className="text-sm text-[#525866]">
            Você ainda não cadastrou ninguém na agenda. Inclua seu próprio perfil (se trabalha sozinho) ou seus funcionários.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => openNew(true)} className="btn-primary text-sm">
              Incluir meu perfil (dono)
            </button>
            <button type="button" onClick={() => openNew(false)} className="btn-secondary text-sm">
              Cadastrar funcionário
            </button>
          </div>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {staff.map((s) => (
            <article key={s.id} className={`card p-4 sm:p-5 space-y-3 ${!s.ativo ? 'opacity-70' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-10 h-10 rounded-full text-white font-bold flex items-center justify-center shrink-0"
                    style={{ backgroundColor: s.corAgenda }}
                  >
                    {s.nome.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="font-bold text-[#14181f] truncate">{s.nome}</h2>
                      {s.isOwner && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#14181f] text-white">
                          Dono
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#525866] truncate">{s.cargo || 'Profissional'}</p>
                  </div>
                </div>
                {s.ativo ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3] shrink-0">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    Ativo
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#f1efe8] text-[#525866] border border-[#dcd7cb] shrink-0">
                    <XCircle className="w-3 h-3" aria-hidden="true" />
                    Inativo
                  </span>
                )}
              </div>

              <div className="text-xs text-[#525866] space-y-1">
                <p>E-mail: <strong className="text-[#14181f]">{s.email || 'Não informado'}</strong></p>
                <p>WhatsApp: <strong className="font-mono text-[#14181f]">{s.telefoneWhatsapp || 'Não informado'}</strong></p>
                <p className="flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#0f6e56]" aria-hidden="true" />
                  Painel do funcionário:{' '}
                  {s.portalEnabled ? (
                    <strong className="text-[#0f6e56]">Liberado</strong>
                  ) : (
                    <span>Desabilitado</span>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => toggleActive(s)}
                  className={`inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                    s.ativo
                      ? 'bg-[#fef3f2] text-[#b42318] border-[#f5ccc8]'
                      : 'bg-[#ecf6f2] text-[#0f6e56] border-[#bdded3]'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" aria-hidden="true" />
                  {s.ativo ? 'Desativar' : 'Ativar'}
                </button>
                <button type="button" onClick={() => openEdit(s)} className="btn-secondary min-h-[34px] px-3 text-xs">
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  Editar / Acesso
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(s)}
                  className="btn-secondary min-h-[34px] px-2 text-xs text-[#b42318]"
                  aria-label="Excluir profissional"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <NativeDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar: ${editing.nome}` : form.isOwner ? 'Incluir meu perfil na agenda' : 'Novo funcionário'}
        maxWidth="540px"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="stf-name" className="field-label">Nome *</label>
              <input
                id="stf-name"
                required
                value={form.nome}
                onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="stf-cargo" className="field-label">Cargo / Especialidade</label>
              <input
                id="stf-cargo"
                value={form.cargo}
                onChange={(e) => setForm((f) => ({ ...f, cargo: e.target.value }))}
                placeholder="Ex: Técnico, Dentista..."
                className="input-field"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="stf-email" className="field-label">E-mail (resumo diário e login)</label>
              <input
                id="stf-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="stf-phone" className="field-label">WhatsApp (resumo diário)</label>
              <input
                id="stf-phone"
                value={form.telefoneWhatsapp}
                onChange={(e) => setForm((f) => ({ ...f, telefoneWhatsapp: e.target.value }))}
                placeholder="(49) 99999-9999"
                className="input-field"
              />
            </div>
          </div>

          <div>
            <span className="field-label">Cor na agenda</span>
            <div className="flex items-center gap-2 mt-1">
              {COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, corAgenda: hex }))}
                  className={`w-7 h-7 rounded-full cursor-pointer border-2 ${
                    form.corAgenda === hex ? 'border-[#14181f] scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: hex }}
                  aria-label={`Cor ${hex}`}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-sm text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                checked={form.isOwner}
                onChange={(e) => setForm((f) => ({ ...f, isOwner: e.target.checked }))}
                className="w-4 h-4 accent-[#0f6e56]"
              />
              É o próprio dono / titular
            </label>
            <label className="flex items-center gap-2 text-sm text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                checked={form.ativo}
                onChange={(e) => setForm((f) => ({ ...f, ativo: e.target.checked }))}
                className="w-4 h-4 accent-[#0f6e56]"
              />
              Profissional ativo
            </label>
          </div>

          <div className="p-3.5 rounded-lg bg-[#f4f8f6] border border-[#cde0d8] space-y-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-[#14181f] cursor-pointer">
              <input
                type="checkbox"
                checked={form.portalEnabled}
                onChange={(e) => setForm((f) => ({ ...f, portalEnabled: e.target.checked }))}
                className="w-4 h-4 accent-[#0f6e56]"
              />
              Liberar acesso ao Painel exclusivo do Funcionário
            </label>
            {form.portalEnabled && (
              <div>
                <label htmlFor="stf-pwd" className="field-label">
                  {editing?.hasPassword ? 'Nova senha (deixe vazio para manter a atual)' : 'Senha de acesso (mín. 6 caracteres) *'}
                </label>
                <input
                  id="stf-pwd"
                  type="password"
                  value={form.portalPassword}
                  onChange={(e) => setForm((f) => ({ ...f, portalPassword: e.target.value }))}
                  placeholder="••••••••"
                  className="input-field"
                />
                <p className="text-xs text-[#525866] mt-1">
                  Login será feito em <strong>/equipe/entrar</strong> usando o e-mail acima e esta senha.
                </p>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </NativeDialog>
    </div>
  );
}
