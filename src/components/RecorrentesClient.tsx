'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Play,
  Pause,
  Pencil,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  CalendarClock,
  ExternalLink,
} from 'lucide-react';
import { formatBRL, formatDocument } from '@/lib/validators';
import { NativeDialog } from './NativeDialog';

interface RecurringItem {
  id: string;
  customerId: string;
  customerName: string;
  customerDoc: string;
  servicePresetId: string | null;
  titulo: string;
  diaEmissao: number;
  codigoLc116: string;
  codigoNbs: string | null;
  discriminacao: string;
  informacoesComplementares: string | null;
  valorServicos: number;
  aliquotaIss: number;
  issRetido: boolean;
  aliquotaIr: number;
  aliquotaPis: number;
  aliquotaCofins: number;
  aliquotaCsll: number;
  aliquotaInss: number;
  incluirPix: boolean;
  enviarEmail: boolean;
  enviarWhatsapp: boolean;
  ativo: boolean;
  ultimaCompetenciaEmitida: string | null;
}

interface CustomerOption {
  id: string;
  nome: string;
  documento: string;
}

interface ServiceOption {
  id: string;
  nome: string;
  codigoLc116: string;
  codigoNbs: string | null;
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

interface BatchResult {
  id: string;
  titulo: string;
  ok: boolean;
  numero?: number;
  publicUrl?: string;
  error?: string;
}

export function RecorrentesClient(props: {
  initialItems: RecurringItem[];
  customers: CustomerOption[];
  services: ServiceOption[];
  competencia: string;
  defaultAliquotaIss: number;
  regimeTributario: string;
  pixConfigured: boolean;
}) {
  const router = useRouter();
  const isSimplesOrMei =
    props.regimeTributario === 'simples_nacional' || props.regimeTributario === 'mei';

  const [items, setItems] = useState(props.initialItems);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [batchState, setBatchState] = useState<{
    mode: 'idle' | 'processing' | 'done';
    results: BatchResult[];
    error?: string;
  }>({ mode: 'idle', results: [] });

  const makeEmptyForm = () => ({
    titulo: '',
    customerId: props.customers[0]?.id || '',
    servicePresetId: '',
    diaEmissao: '5',
    codigoLc116: props.services[0]?.codigoLc116 || '17.01',
    codigoNbs: props.services[0]?.codigoNbs || '',
    discriminacao:
      props.services[0]?.descricaoPadrao ||
      'Prestação de serviços referente ao mês {MES}.',
    informacoesComplementares: '',
    valorServicos: props.services[0]?.valorSugerido
      ? String(props.services[0].valorSugerido)
      : '',
    aliquotaIss: String(props.services[0]?.aliquotaIss ?? props.defaultAliquotaIss),
    issRetido: false,
    aliquotaIr: '0',
    aliquotaPis: '0',
    aliquotaCofins: '0',
    aliquotaCsll: '0',
    aliquotaInss: '0',
    incluirPix: props.pixConfigured,
    enviarEmail: true,
    enviarWhatsapp: true,
    ativo: true,
  });

  const [form, setForm] = useState(makeEmptyForm);

  const pendingItems = items.filter(
    (i) => i.ativo && i.ultimaCompetenciaEmitida !== props.competencia
  );

  function openCreate() {
    setEditingId(null);
    setForm(makeEmptyForm());
    setError('');
    setOpen(true);
  }

  function openEdit(item: RecurringItem) {
    setEditingId(item.id);
    setForm({
      titulo: item.titulo,
      customerId: item.customerId,
      servicePresetId: item.servicePresetId || '',
      diaEmissao: String(item.diaEmissao),
      codigoLc116: item.codigoLc116,
      codigoNbs: item.codigoNbs || '',
      discriminacao: item.discriminacao,
      informacoesComplementares: item.informacoesComplementares || '',
      valorServicos: String(item.valorServicos),
      aliquotaIss: String(item.aliquotaIss),
      issRetido: item.issRetido,
      aliquotaIr: String(item.aliquotaIr),
      aliquotaPis: String(item.aliquotaPis),
      aliquotaCofins: String(item.aliquotaCofins),
      aliquotaCsll: String(item.aliquotaCsll),
      aliquotaInss: String(item.aliquotaInss),
      incluirPix: item.incluirPix,
      enviarEmail: item.enviarEmail,
      enviarWhatsapp: item.enviarWhatsapp,
      ativo: item.ativo,
    });
    setError('');
    setOpen(true);
  }

  function applyServicePreset(svcId: string) {
    const s = props.services.find((x) => x.id === svcId);
    if (!s) {
      setForm((p) => ({ ...p, servicePresetId: '' }));
      return;
    }
    setForm((p) => ({
      ...p,
      servicePresetId: svcId,
      titulo: p.titulo || s.nome,
      codigoLc116: s.codigoLc116,
      codigoNbs: s.codigoNbs || '',
      discriminacao: s.descricaoPadrao,
      valorServicos: s.valorSugerido > 0 ? String(s.valorSugerido) : p.valorServicos,
      aliquotaIss: String(s.aliquotaIss),
      issRetido: s.issRetido,
      aliquotaIr: isSimplesOrMei ? '0' : String(s.aliquotaIr),
      aliquotaPis: isSimplesOrMei ? '0' : String(s.aliquotaPis),
      aliquotaCofins: isSimplesOrMei ? '0' : String(s.aliquotaCofins),
      aliquotaCsll: isSimplesOrMei ? '0' : String(s.aliquotaCsll),
      aliquotaInss: String(s.aliquotaInss),
    }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        ...form,
        diaEmissao: Number(form.diaEmissao) || 5,
        valorServicos: Number(String(form.valorServicos).replace(',', '.')) || 0,
        aliquotaIss: Number(form.aliquotaIss) || 0,
        aliquotaIr: Number(form.aliquotaIr) || 0,
        aliquotaPis: Number(form.aliquotaPis) || 0,
        aliquotaCofins: Number(form.aliquotaCofins) || 0,
        aliquotaCsll: Number(form.aliquotaCsll) || 0,
        aliquotaInss: Number(form.aliquotaInss) || 0,
      };
      const url = editingId ? `/api/recurring/${editingId}` : '/api/recurring';
      const res = await fetch(url, {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Erro ao salvar recorrência.');
        return;
      }
      if (editingId) {
        setItems((prev) => prev.map((x) => (x.id === editingId ? d.item : x)));
      } else {
        setItems((prev) => [d.item, ...prev]);
      }
      setOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(item: RecurringItem) {
    const res = await fetch(`/api/recurring/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ativo: !item.ativo }),
    });
    if (res.ok) {
      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, ativo: !x.ativo } : x))
      );
    }
  }

  async function handleDelete(item: RecurringItem) {
    if (!window.confirm(`Excluir o contrato recorrente "${item.titulo}"?`)) return;
    const res = await fetch(`/api/recurring/${item.id}`, { method: 'DELETE' });
    if (res.ok) {
      setItems((prev) => prev.filter((x) => x.id !== item.id));
    }
  }

  async function handleEmitBatch(ids?: string[]) {
    setBatchState({ mode: 'processing', results: [] });
    try {
      const res = await fetch('/api/recurring/emit-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ids ? { ids } : {}),
      });
      const d = await res.json();
      if (!res.ok && !d.results) {
        setBatchState({
          mode: 'done',
          results: [],
          error: d.error || 'Erro ao emitir lote.',
        });
        return;
      }
      const results = (d.results ?? []) as BatchResult[];
      const okIds = new Set(results.filter((r) => r.ok).map((r) => r.id));
      if (okIds.size > 0) {
        setItems((prev) =>
          prev.map((x) =>
            okIds.has(x.id) ? { ...x, ultimaCompetenciaEmitida: props.competencia } : x
          )
        );
      }
      setBatchState({ mode: 'done', results });
      router.refresh();
    } catch {
      setBatchState({
        mode: 'done',
        results: [],
        error: 'Falha de comunicação durante a emissão em lote.',
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Notas recorrentes</h1>
          <p className="text-sm text-[#525866]">
            Cadastre contratos fixos mensais e emita todas as notas de{' '}
            <span className="font-mono font-semibold">{props.competencia}</span> em 1 clique.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {pendingItems.length > 0 && (
            <button
              type="button"
              onClick={() => handleEmitBatch()}
              className="btn-primary text-sm"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              Emitir pendentes ({pendingItems.length})
            </button>
          )}
          <button
            type="button"
            onClick={openCreate}
            disabled={props.customers.length === 0}
            className={pendingItems.length > 0 ? 'btn-secondary text-sm' : 'btn-primary text-sm'}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Nova recorrência
          </button>
        </div>
      </div>

      {props.customers.length === 0 && (
        <div className="p-4 rounded-xl bg-[#fef6e7] border border-[#f3d9a8] text-sm text-[#7a4700]">
          Cadastre pelo menos um cliente antes de criar um contrato recorrente.
        </div>
      )}

      {items.length === 0 ? (
        <div className="card p-10 text-center space-y-3">
          <CalendarClock className="w-8 h-8 text-[#0f6e56] mx-auto" aria-hidden="true" />
          <p className="text-base font-semibold text-[#14181f]">
            Nenhuma nota recorrente cadastrada ainda.
          </p>
          <p className="text-sm text-[#525866] max-w-md mx-auto">
            Use para mensalidades de consultoria, TI, marketing ou contratos fixos. Use{' '}
            <code className="font-mono bg-[#f1efe8] px-1 rounded">{'{MES}'}</code> na descrição para preencher o mês automaticamente.
          </p>
        </div>
      ) : (
        <section className="grid sm:grid-cols-2 gap-4">
          {items.map((item) => {
            const emittedThisMonth = item.ultimaCompetenciaEmitida === props.competencia;
            return (
              <div key={item.id} className="card p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-bold text-base text-[#14181f] truncate">{item.titulo}</h2>
                    <p className="text-xs text-[#525866] truncate">
                      {item.customerName} •{' '}
                      <span className="font-mono">{formatDocument(item.customerDoc)}</span>
                    </p>
                  </div>
                  {!item.ativo ? (
                    <span className="shrink-0 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#f1efe8] text-[#525866] border border-[#dcd7cb]">
                      Pausada
                    </span>
                  ) : emittedThisMonth ? (
                    <span className="shrink-0 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3]">
                      Emitida em {props.competencia}
                    </span>
                  ) : (
                    <span className="shrink-0 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#fef6e7] text-[#9a5b00] border border-[#f3d9a8]">
                      Pronta este mês
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#525866]">
                  <span className="text-base font-bold font-mono text-[#0f6e56] tabular">
                    {formatBRL(item.valorServicos)}
                  </span>
                  <span>Todo dia <strong>{item.diaEmissao}</strong></span>
                  <span className="font-mono">LC {item.codigoLc116}</span>
                </div>

                <p className="text-xs text-[#6e7582] line-clamp-2">{item.discriminacao}</p>

                <div className="flex flex-wrap items-center gap-2 pt-2 mt-auto border-t border-[#eeebe3]">
                  {item.ativo && (
                    <button
                      type="button"
                      onClick={() => handleEmitBatch([item.id])}
                      className={
                        emittedThisMonth
                          ? 'btn-secondary min-h-[36px] px-3 text-xs'
                          : 'btn-primary min-h-[36px] px-3 text-xs'
                      }
                    >
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      {emittedThisMonth ? 'Emitir novamente' : 'Emitir agora'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="btn-secondary min-h-[36px] px-3 text-xs"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(item)}
                    className="btn-secondary min-h-[36px] px-3 text-xs"
                  >
                    {item.ativo ? (
                      <>
                        <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                        Pausar
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        Reativar
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    aria-label={`Excluir ${item.titulo}`}
                    className="ml-auto p-2 rounded-lg text-[#b42318] hover:bg-[#fef3f2] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Modal criar/editar recorrência */}
      <NativeDialog
        open={open}
        onClose={() => setOpen(false)}
        title={editingId ? 'Editar nota recorrente' : 'Nova nota recorrente'}
        maxWidth="640px"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-xs text-[#b42318]">
              {error}
            </div>
          )}

          <div className="grid sm:grid-cols-12 gap-3">
            <div className="sm:col-span-9">
              <label htmlFor="rec-titulo" className="field-label">Título do contrato *</label>
              <input
                id="rec-titulo"
                required
                value={form.titulo}
                onChange={(e) => setForm((p) => ({ ...p, titulo: e.target.value }))}
                placeholder="Ex: Mensalidade Consultoria TI — Cliente X"
                className="input-field"
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="rec-dia" className="field-label">Dia do mês *</label>
              <input
                id="rec-dia"
                type="number"
                min="1"
                max="28"
                required
                value={form.diaEmissao}
                onChange={(e) => setForm((p) => ({ ...p, diaEmissao: e.target.value }))}
                className="input-field font-mono tabular"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rec-cli" className="field-label">Cliente *</label>
              <select
                id="rec-cli"
                required
                value={form.customerId}
                onChange={(e) => setForm((p) => ({ ...p, customerId: e.target.value }))}
                className="input-field"
              >
                {props.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rec-svc" className="field-label">Carregar serviço favorito</label>
              <select
                id="rec-svc"
                value={form.servicePresetId}
                onChange={(e) => applyServicePreset(e.target.value)}
                className="input-field"
              >
                <option value="">Opcional...</option>
                {props.services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome} ({s.codigoLc116})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="rec-val" className="field-label">Valor (R$) *</label>
              <input
                id="rec-val"
                required
                type="number"
                step="0.01"
                min="0.01"
                value={form.valorServicos}
                onChange={(e) => setForm((p) => ({ ...p, valorServicos: e.target.value }))}
                className="input-field font-mono tabular"
              />
            </div>
            <div>
              <label htmlFor="rec-lc" className="field-label">LC 116 *</label>
              <input
                id="rec-lc"
                required
                value={form.codigoLc116}
                onChange={(e) => setForm((p) => ({ ...p, codigoLc116: e.target.value }))}
                className="input-field font-mono"
              />
            </div>
            <div>
              <label htmlFor="rec-iss" className="field-label">ISS (%)</label>
              <input
                id="rec-iss"
                type="number"
                step="0.01"
                min="0"
                max="5"
                value={form.aliquotaIss}
                onChange={(e) => setForm((p) => ({ ...p, aliquotaIss: e.target.value }))}
                className="input-field font-mono tabular"
              />
            </div>
            <div>
              <label htmlFor="rec-ir" className="field-label">IR (%)</label>
              <input
                id="rec-ir"
                type="number"
                step="0.01"
                min="0"
                max="20"
                value={form.aliquotaIr}
                onChange={(e) => setForm((p) => ({ ...p, aliquotaIr: e.target.value }))}
                className="input-field font-mono tabular"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rec-desc" className="field-label">Descrição do serviço *</label>
            <span className="field-hint">
              Dica: use <code>{'{MES}'}</code> para substituir automaticamente (ex: Dezembro/2026).
            </span>
            <textarea
              id="rec-desc"
              required
              minLength={5}
              rows={2}
              value={form.discriminacao}
              onChange={(e) => setForm((p) => ({ ...p, discriminacao: e.target.value }))}
              className="input-field min-h-[70px]"
            />
          </div>

          <div>
            <label htmlFor="rec-inf" className="field-label">Informações complementares (opcional)</label>
            <textarea
              id="rec-inf"
              rows={2}
              value={form.informacoesComplementares}
              onChange={(e) => setForm((p) => ({ ...p, informacoesComplementares: e.target.value }))}
              className="input-field min-h-[60px]"
            />
          </div>

          <div className="flex flex-wrap gap-4 text-xs sm:text-sm text-[#374151]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.issRetido}
                onChange={(e) => setForm((p) => ({ ...p, issRetido: e.target.checked }))}
                className="accent-[#0f6e56]"
              />
              ISS retido
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.incluirPix}
                onChange={(e) => setForm((p) => ({ ...p, incluirPix: e.target.checked }))}
                className="accent-[#0f6e56]"
              />
              Incluir Pix
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.enviarEmail}
                onChange={(e) => setForm((p) => ({ ...p, enviarEmail: e.target.checked }))}
                className="accent-[#0f6e56]"
              />
              Enviar por e-mail
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.enviarWhatsapp}
                onChange={(e) => setForm((p) => ({ ...p, enviarWhatsapp: e.target.checked }))}
                className="accent-[#0f6e56]"
              />
              Preparar WhatsApp
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Criar recorrência'}
            </button>
          </div>
        </form>
      </NativeDialog>

      {/* Overlay de emissão em lote */}
      {batchState.mode !== 'idle' && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#14181f]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#e4e1d8] rounded-xl shadow-[0_24px_60px_rgba(20,24,31,0.22)] w-full max-w-md p-6 space-y-4">
            {batchState.mode === 'processing' ? (
              <div className="flex items-center gap-3">
                <Loader2 className="w-6 h-6 text-[#0f6e56] animate-spin shrink-0" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-bold text-[#14181f]">
                    Emitindo notas recorrentes...
                  </h2>
                  <p className="text-xs text-[#6e7582]">
                    Transmitindo uma por uma na Sefin Nacional e arquivando no Drive. Aguarde.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <h2 className="text-lg font-bold text-[#14181f]">Resultado da emissão</h2>
                {batchState.error && (
                  <div className="p-3 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-xs text-[#b42318]">
                    {batchState.error}
                  </div>
                )}
                <ul className="space-y-2 max-h-60 overflow-y-auto">
                  {batchState.results.map((r) => (
                    <li
                      key={r.id}
                      className={`p-3 rounded-lg border text-xs flex items-start justify-between gap-2 ${
                        r.ok
                          ? 'bg-[#ecf6f2] border-[#bdded3] text-[#0f6e56]'
                          : 'bg-[#fef3f2] border-[#f5ccc8] text-[#b42318]'
                      }`}
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        {r.ok ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        ) : (
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{r.titulo}</p>
                          <p>{r.ok ? `Autorizada — NFS-e nº ${r.numero}` : r.error}</p>
                        </div>
                      </div>
                      {r.publicUrl && (
                        <a
                          href={r.publicUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 p-1 rounded hover:bg-white/60"
                          title="Abrir DANFSE"
                        >
                          <ExternalLink className="w-4 h-4" aria-hidden="true" />
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => setBatchState({ mode: 'idle', results: [] })}
                  className="btn-primary w-full text-sm"
                >
                  Fechar
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
