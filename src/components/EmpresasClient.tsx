'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, Plus, CheckCircle2, Search, Loader2 } from 'lucide-react';
import { formatCnpj, formatCep, onlyDigits } from '@/lib/validators';
import { NativeDialog } from './NativeDialog';
import { notifyNavigationStart, notifyNavigationEnd } from './NavigationProgress';

interface CompanyItem {
  id: string;
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  cidade: string | null;
  uf: string | null;
  role: string;
}

export function EmpresasClient({
  companies,
  activeCompanyId,
}: {
  companies: CompanyItem[];
  activeCompanyId: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    cnpj: '',
    razaoSocial: '',
    nomeFantasia: '',
    cnaePrincipal: '',
    regimeTributario: 'simples_nacional',
    cep: '',
    logradouro: '',
    numero: '',
    bairro: '',
    cidade: '',
    uf: '',
    codIbge: '',
  });

  async function switchCompany(id: string) {
    notifyNavigationStart('Trocando empresa...');
    try {
      await fetch('/api/companies/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId: id }),
      });
      router.refresh();
    } finally {
      window.setTimeout(() => notifyNavigationEnd(), 450);
    }
  }

  async function handleLookup(raw?: string) {
    const digits = onlyDigits(raw ?? form.cnpj);
    if (digits.length !== 14) return;
    setLookingUp(true);
    setError('');
    try {
      const res = await fetch(`/api/lookup/cnpj/${digits}`);
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'CNPJ não encontrado.');
        return;
      }
      setForm((p) => ({
        ...p,
        cnpj: formatCnpj(digits),
        razaoSocial: d.razaoSocial || p.razaoSocial,
        nomeFantasia: d.nomeFantasia || p.nomeFantasia,
        cnaePrincipal: d.cnaePrincipal || p.cnaePrincipal,
        cep: d.cep ? formatCep(d.cep) : p.cep,
        logradouro: d.logradouro || p.logradouro,
        numero: d.numero || p.numero,
        bairro: d.bairro || p.bairro,
        cidade: d.cidade || p.cidade,
        uf: d.uf || p.uf,
        codIbge: d.codIbge || p.codIbge,
        regimeTributario: d.optanteMei ? 'mei' : d.optanteSimples ? 'simples_nacional' : p.regimeTributario,
      }));
    } finally {
      setLookingUp(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/companies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Erro ao adicionar empresa.');
        return;
      }
      setOpen(false);
      router.push(d.redirectUrl || '/app');
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Minhas empresas</h1>
          <p className="text-sm text-[#525866]">
            Gerencie múltiplos CNPJs com dados, clientes e notas 100% isolados.
          </p>
        </div>
        <button type="button" onClick={() => setOpen(true)} className="btn-primary text-sm">
          <Plus className="w-4 h-4" aria-hidden="true" />
          Adicionar empresa
        </button>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        {companies.map((c) => {
          const isActive = c.id === activeCompanyId;
          return (
            <div
              key={c.id}
              className={`card p-5 space-y-3 ${isActive ? 'border-[#0f6e56] ring-1 ring-[#0f6e56]' : ''}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-[#ecf6f2] text-[#0f6e56] flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-bold text-[#14181f] truncate">
                      {c.nomeFantasia || c.razaoSocial}
                    </h2>
                    <p className="text-xs font-mono text-[#525866] tabular">{formatCnpj(c.cnpj)}</p>
                  </div>
                </div>
                {isActive && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f6e56]">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    Ativa
                  </span>
                )}
              </div>
              <p className="text-xs text-[#6e7582]">
                {c.cidade ? `${c.cidade}/${c.uf}` : 'Endereço não informado'} • Perfil: {c.role}
              </p>
              {!isActive && (
                <button
                  type="button"
                  onClick={() => switchCompany(c.id)}
                  className="btn-secondary w-full min-h-[38px] text-xs"
                >
                  Alternar para esta empresa
                </button>
              )}
            </div>
          );
        })}
      </div>

      <NativeDialog open={open} onClose={() => setOpen(false)} title="Adicionar nova empresa">
        <form onSubmit={handleCreate} className="space-y-4">
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-xs text-[#b42318]">
              {error}
            </div>
          )}
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <label htmlFor="emp-cnpj" className="field-label">CNPJ *</label>
              <input
                id="emp-cnpj"
                required
                inputMode="numeric"
                value={form.cnpj}
                onChange={(e) => {
                  const m = formatCnpj(e.target.value);
                  setForm((p) => ({ ...p, cnpj: m }));
                  if (onlyDigits(m).length === 14) handleLookup(m);
                }}
                placeholder="00.000.000/0001-00"
                className="input-field font-mono tabular"
              />
            </div>
            <button type="button" onClick={() => handleLookup()} disabled={lookingUp} className="btn-secondary min-h-[46px]">
              {lookingUp ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Buscar
            </button>
          </div>
          <div>
            <label htmlFor="emp-razao" className="field-label">Razão social *</label>
            <input
              id="emp-razao"
              required
              value={form.razaoSocial}
              onChange={(e) => setForm((p) => ({ ...p, razaoSocial: e.target.value }))}
              className="input-field"
            />
          </div>
          <div>
            <label htmlFor="emp-fant" className="field-label">Nome fantasia</label>
            <input
              id="emp-fant"
              value={form.nomeFantasia}
              onChange={(e) => setForm((p) => ({ ...p, nomeFantasia: e.target.value }))}
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">Cancelar</button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Salvando...' : 'Criar empresa'}
            </button>
          </div>
        </form>
      </NativeDialog>
    </div>
  );
}
