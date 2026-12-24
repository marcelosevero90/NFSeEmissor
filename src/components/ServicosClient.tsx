'use client';

import { useState } from 'react';
import { Plus, Trash2, Search } from 'lucide-react';
import { formatBRL } from '@/lib/validators';
import { NativeDialog } from './NativeDialog';

interface Preset {
  id: string;
  nome: string;
  codigoLc116: string;
  codigoNbs: string | null;
  cnae: string | null;
  descricaoPadrao: string;
  valorSugerido: number;
  aliquotaIss: number;
  issRetido: boolean;
}

interface CatalogItem {
  codigo: string;
  descricao: string;
  categoria: string;
  codigoNbs: string;
  cnaeSugerido: string;
  aliquotaIssSugerida: number;
  retencaoIrSugerida: number;
}

export function ServicosClient({
  initialServices,
  catalog,
  regimeTributario,
}: {
  initialServices: Preset[];
  catalog: CatalogItem[];
  regimeTributario: string;
}) {
  const isSimplesOrMei =
    regimeTributario === 'simples_nacional' || regimeTributario === 'mei';
  const [services, setServices] = useState(initialServices);
  const [open, setOpen] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    nome: '',
    codigoLc116: '',
    codigoNbs: '',
    cnae: '',
    descricaoPadrao: '',
    valorSugerido: '0',
    aliquotaIss: '2',
    issRetido: false,
    aliquotaIr: '0',
  });

  const filteredCatalog = catalog.filter((c) => {
    if (!catalogSearch.trim()) return true;
    const q = catalogSearch.toLowerCase();
    return (
      c.codigo.toLowerCase().includes(q) ||
      c.descricao.toLowerCase().includes(q) ||
      c.categoria.toLowerCase().includes(q)
    );
  });

  function pickCatalog(item: CatalogItem) {
    setForm((p) => ({
      ...p,
      nome: p.nome || item.categoria + ' — ' + item.codigo,
      codigoLc116: item.codigo,
      codigoNbs: item.codigoNbs,
      cnae: item.cnaeSugerido,
      descricaoPadrao: item.descricao,
      aliquotaIss: String(item.aliquotaIssSugerida),
      aliquotaIr: isSimplesOrMei ? '0' : String(item.retencaoIrSugerida),
    }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/services', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          valorSugerido: Number(form.valorSugerido) || 0,
          aliquotaIss: Number(form.aliquotaIss) || 2,
          aliquotaIr: Number(form.aliquotaIr) || 0,
        }),
      });
      const d = await res.json();
      if (res.ok) {
        setServices((prev) => [d.service, ...prev]);
        setOpen(false);
        setForm({
          nome: '',
          codigoLc116: '',
          codigoNbs: '',
          cnae: '',
          descricaoPadrao: '',
          valorSugerido: '0',
          aliquotaIss: '2',
          issRetido: false,
          aliquotaIr: '0',
        });
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    await fetch(`/api/services?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    setServices((prev) => prev.filter((s) => s.id !== id));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Serviços favoritos</h1>
          <p className="text-sm text-[#525866]">
            Use nossa carga pronta de códigos LC 116 / NBS para emitir notas com 1 clique.
          </p>
        </div>
        <button type="button" onClick={() => setOpen(true)} className="btn-primary text-sm">
          <Plus className="w-4 h-4" aria-hidden="true" />
          Novo serviço favorito
        </button>
      </div>

      <section className="grid sm:grid-cols-2 gap-4">
        {services.map((s) => (
          <div key={s.id} className="card p-5 flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-bold text-base text-[#14181f]">{s.nome}</h2>
                <p className="text-xs font-mono text-[#0f6e56] mt-0.5">
                  LC 116: {s.codigoLc116} {s.codigoNbs ? `• NBS: ${s.codigoNbs}` : ''} • ISS {s.aliquotaIss}%
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(s.id)}
                aria-label={`Remover ${s.nome}`}
                className="p-1.5 rounded-lg text-[#b42318] hover:bg-[#fef3f2] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-sm text-[#525866] line-clamp-2">{s.descricaoPadrao}</p>
            {s.valorSugerido > 0 && (
              <p className="text-xs font-mono font-semibold text-[#14181f] mt-auto pt-2 border-t border-[#f1efe8]">
                Valor sugerido: {formatBRL(s.valorSugerido)}
              </p>
            )}
          </div>
        ))}
      </section>

      <NativeDialog open={open} onClose={() => setOpen(false)} title="Adicionar serviço favorito" maxWidth="640px">
        <div className="space-y-4">
          <div className="p-3.5 rounded-lg bg-[#faf9f5] border border-[#e4e1d8] space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#525866]">
              Atalho: escolher da tabela pronta LC 116 / NBS ({catalog.length} itens)
            </p>
            <div className="relative">
              <Search className="w-4 h-4 text-[#6e7582] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="search"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Ex: psicologia, suporte, marketing, 01.07..."
                className="input-field pl-10 min-h-[40px] text-sm"
              />
            </div>
            <div className="max-h-40 overflow-y-auto divide-y divide-[#e4e1d8] border border-[#e4e1d8] rounded-lg bg-white">
              {filteredCatalog.slice(0, 12).map((item) => (
                <button
                  key={item.codigo}
                  type="button"
                  onClick={() => pickCatalog(item)}
                  className="w-full text-left px-3 py-2 hover:bg-[#ecf6f2] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="font-mono text-[#0f6e56]">{item.codigo}</span>
                    <span className="text-[#6e7582]">{item.categoria}</span>
                  </div>
                  <p className="text-xs text-[#374151] truncate">{item.descricao}</p>
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-3.5">
            <div>
              <label htmlFor="srv-nome" className="field-label">Nome curto (para escolher rápido) *</label>
              <input
                id="srv-nome"
                required
                value={form.nome}
                onChange={(e) => setForm((p) => ({ ...p, nome: e.target.value }))}
                placeholder="Ex: Mensalidade Consultoria TI"
                className="input-field"
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label htmlFor="srv-lc" className="field-label">Código LC 116 *</label>
                <input
                  id="srv-lc"
                  required
                  value={form.codigoLc116}
                  onChange={(e) => setForm((p) => ({ ...p, codigoLc116: e.target.value }))}
                  className="input-field font-mono"
                />
              </div>
              <div>
                <label htmlFor="srv-iss" className="field-label">ISS (%)</label>
                <input
                  id="srv-iss"
                  type="number"
                  step="0.01"
                  value={form.aliquotaIss}
                  onChange={(e) => setForm((p) => ({ ...p, aliquotaIss: e.target.value }))}
                  className="input-field font-mono tabular"
                />
              </div>
              <div>
                <label htmlFor="srv-ir" className="field-label">IR (%)</label>
                <input
                  id="srv-ir"
                  type="number"
                  step="0.01"
                  min="0"
                  max="20"
                  value={form.aliquotaIr}
                  onChange={(e) => setForm((p) => ({ ...p, aliquotaIr: e.target.value }))}
                  className="input-field font-mono tabular"
                />
              </div>
              <div>
                <label htmlFor="srv-val" className="field-label">Valor sugerido (R$)</label>
                <input
                  id="srv-val"
                  type="number"
                  step="0.01"
                  value={form.valorSugerido}
                  onChange={(e) => setForm((p) => ({ ...p, valorSugerido: e.target.value }))}
                  className="input-field font-mono tabular"
                />
              </div>
            </div>
            <div>
              <label htmlFor="srv-desc" className="field-label">Descrição padrão *</label>
              <textarea
                id="srv-desc"
                required
                value={form.descricaoPadrao}
                onChange={(e) => setForm((p) => ({ ...p, descricaoPadrao: e.target.value }))}
                className="input-field"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setOpen(false)} className="btn-secondary">Cancelar</button>
              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? 'Salvando...' : 'Salvar serviço'}
              </button>
            </div>
          </form>
        </div>
      </NativeDialog>
    </div>
  );
}
