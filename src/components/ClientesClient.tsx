'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UserPlus, Search, Loader2, Trash2, FilePlus2, Pencil } from 'lucide-react';
import {
  formatCnpj,
  formatCpf,
  formatCep,
  formatPhone,
  formatDocument,
  onlyDigits,
} from '@/lib/validators';
import { NativeDialog } from './NativeDialog';

interface CustomerRow {
  id: string;
  tipoPessoa: string;
  documento: string;
  nome: string;
  nomeFantasia?: string | null;
  inscricaoMunicipal?: string | null;
  email: string | null;
  telefoneWhatsapp: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento?: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  codIbge?: string | null;
  observacaoPadraoNf?: string | null;
}

const EMPTY_FORM = {
  tipoPessoa: 'PJ' as 'PJ' | 'PF',
  documento: '',
  nome: '',
  nomeFantasia: '',
  inscricaoMunicipal: '',
  email: '',
  telefoneWhatsapp: '',
  cep: '',
  logradouro: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  uf: '',
  codIbge: '',
  observacaoPadraoNf: '',
};

export function ClientesClient({ initialCustomers }: { initialCustomers: CustomerRow[] }) {
  const router = useRouter();
  const [list, setList] = useState(initialCustomers);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [lookingUp, setLookingUp] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const filtered = list.filter((c) => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return (
      c.nome.toLowerCase().includes(q) ||
      c.documento.includes(onlyDigits(q) || q) ||
      (c.email ?? '').toLowerCase().includes(q)
    );
  });

  async function lookupCnpjData(raw?: string) {
    const digits = onlyDigits(raw ?? form.documento);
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
        documento: formatCnpj(digits),
        nome: d.razaoSocial || p.nome,
        nomeFantasia: d.nomeFantasia || p.nomeFantasia,
        email: d.email || p.email,
        telefoneWhatsapp: d.telefone ? formatPhone(d.telefone) : p.telefoneWhatsapp,
        cep: d.cep ? formatCep(d.cep) : p.cep,
        logradouro: d.logradouro || p.logradouro,
        numero: d.numero || p.numero,
        complemento: d.complemento || p.complemento,
        bairro: d.bairro || p.bairro,
        cidade: d.cidade || p.cidade,
        uf: d.uf || p.uf,
        codIbge: d.codIbge || p.codIbge,
      }));
    } finally {
      setLookingUp(false);
    }
  }

  async function lookupCepData(raw?: string) {
    const digits = onlyDigits(raw ?? form.cep);
    if (digits.length !== 8) return;
    const res = await fetch(`/api/lookup/cep/${digits}`);
    if (!res.ok) return;
    const d = await res.json();
    setForm((p) => ({
      ...p,
      cep: formatCep(digits),
      logradouro: d.logradouro || p.logradouro,
      bairro: d.bairro || p.bairro,
      cidade: d.cidade || p.cidade,
      uf: d.uf || p.uf,
      codIbge: d.codIbge || p.codIbge,
    }));
  }

  function openCreateDialog() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError('');
    setOpen(true);
  }

  function openEditDialog(c: CustomerRow) {
    const tipo = c.tipoPessoa === 'PF' ? 'PF' : 'PJ';
    setEditingId(c.id);
    setForm({
      tipoPessoa: tipo,
      documento: tipo === 'PJ' ? formatCnpj(c.documento) : formatCpf(c.documento),
      nome: c.nome ?? '',
      nomeFantasia: c.nomeFantasia ?? '',
      inscricaoMunicipal: c.inscricaoMunicipal ?? '',
      email: c.email ?? '',
      telefoneWhatsapp: c.telefoneWhatsapp ? formatPhone(c.telefoneWhatsapp) : '',
      cep: c.cep ? formatCep(c.cep) : '',
      logradouro: c.logradouro ?? '',
      numero: c.numero ?? '',
      complemento: c.complemento ?? '',
      bairro: c.bairro ?? '',
      cidade: c.cidade ?? '',
      uf: c.uf ?? '',
      codIbge: c.codIbge ?? '',
      observacaoPadraoNf: c.observacaoPadraoNf ?? '',
    });
    setError('');
    setOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const url = editingId ? `/api/customers/${editingId}` : '/api/customers';
      const method = editingId ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Erro ao salvar cliente.');
        return;
      }
      if (editingId) {
        setList((prev) => prev.map((c) => (c.id === editingId ? d.customer : c)));
        setFeedback('Cliente atualizado com sucesso.');
      } else {
        setList((prev) => [d.customer, ...prev]);
        setFeedback('Cliente cadastrado com sucesso.');
      }
      setEditingId(null);
      setForm(EMPTY_FORM);
      setOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Deseja remover este cliente?')) return;
    const res = await fetch(`/api/customers/${id}`, { method: 'DELETE' });
    const d = await res.json();
    if (!res.ok) {
      setFeedback(d.error || 'Não foi possível excluir.');
      return;
    }
    setList((prev) => prev.filter((c) => c.id !== id));
    setFeedback('Cliente removido.');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Clientes</h1>
          <p className="text-sm text-[#525866]">
            Cadastre pelo CNPJ ou CEP e os dados de endereço já vêm preenchidos.
          </p>
        </div>
        <button type="button" onClick={openCreateDialog} className="btn-primary text-sm">
          <UserPlus className="w-4 h-4" aria-hidden="true" />
          Novo cliente
        </button>
      </div>

      {feedback && (
        <div role="status" className="p-3.5 rounded-lg bg-[#ecf6f2] border border-[#bdded3] text-sm text-[#0f6e56]">
          {feedback}
        </div>
      )}

      <div className="card p-4">
        <search className="relative max-w-md">
          <label htmlFor="search-cli" className="visually-hidden">Buscar clientes</label>
          <Search className="w-4 h-4 text-[#6e7582] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            id="search-cli"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nome, CNPJ/CPF ou e-mail..."
            className="input-field pl-10 min-h-[42px]"
          />
        </search>
      </div>

      <section className="card overflow-hidden" aria-label="Lista de clientes">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-[#525866]">Nenhum cliente cadastrado ainda.</p>
            <button type="button" onClick={openCreateDialog} className="btn-primary text-sm">
              Cadastrar primeiro cliente
            </button>
          </div>
        ) : (
          <div tabIndex={0} role="region" aria-label="Tabela de clientes" className="responsive-table-wrap">
            <table className="responsive-table">
              <thead>
                <tr>
                  <th scope="col">Nome / Documento</th>
                  <th scope="col">Cidade</th>
                  <th scope="col">Contato</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.id}>
                    <th scope="row" className="text-left font-normal">
                      <p className="font-semibold text-[#14181f]">{c.nome}</p>
                      <p className="text-xs font-mono text-[#6e7582] tabular">
                        {formatDocument(c.documento)}
                      </p>
                    </th>
                    <td data-label="Cidade" className="text-sm text-[#525866]">
                      {c.cidade ? `${c.cidade}/${c.uf}` : '—'}
                    </td>
                    <td data-label="Contato" className="text-xs text-[#525866]">
                      <div>{c.email || '—'}</div>
                      {c.telefoneWhatsapp && (
                        <div className="font-mono tabular">{formatPhone(c.telefoneWhatsapp)}</div>
                      )}
                    </td>
                    <td data-label="Ações">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          href={`/app/emitir?cliente=${c.id}`}
                          className="btn-secondary min-h-[36px] px-3 text-xs"
                        >
                          <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Emitir nota
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEditDialog(c)}
                          aria-label={`Editar ${c.nome}`}
                          className="btn-secondary min-h-[36px] px-3 text-xs"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(c.id)}
                          aria-label={`Excluir ${c.nome}`}
                          className="p-2 rounded-lg text-[#b42318] hover:bg-[#fef3f2] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <NativeDialog
        open={open}
        onClose={() => {
          setOpen(false);
          setEditingId(null);
          setError('');
        }}
        title={editingId ? 'Editar cliente' : 'Novo cliente'}
        maxWidth="620px"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-xs text-[#b42318]">
              {error}
            </div>
          )}

          <div className="flex gap-4">
            <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input
                type="radio"
                checked={form.tipoPessoa === 'PJ'}
                onChange={() => setForm((p) => ({ ...p, tipoPessoa: 'PJ', documento: '' }))}
                className="accent-[#0f6e56]"
              />
              Pessoa Jurídica (CNPJ)
            </label>
            <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input
                type="radio"
                checked={form.tipoPessoa === 'PF'}
                onChange={() => setForm((p) => ({ ...p, tipoPessoa: 'PF', documento: '' }))}
                className="accent-[#0f6e56]"
              />
              Pessoa Física (CPF)
            </label>
          </div>

          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <label htmlFor="cli-doc" className="field-label">{form.tipoPessoa === 'PJ' ? 'CNPJ *' : 'CPF *'}</label>
              <input
                id="cli-doc"
                required
                inputMode="numeric"
                value={form.documento}
                onChange={(e) => {
                  if (form.tipoPessoa === 'PJ') {
                    const m = formatCnpj(e.target.value);
                    setForm((p) => ({ ...p, documento: m }));
                    if (onlyDigits(m).length === 14) lookupCnpjData(m);
                  } else {
                    setForm((p) => ({ ...p, documento: formatCpf(e.target.value) }));
                  }
                }}
                className="input-field font-mono tabular"
              />
            </div>
            {form.tipoPessoa === 'PJ' && (
              <button
                type="button"
                onClick={() => lookupCnpjData()}
                disabled={lookingUp}
                className="btn-secondary min-h-[46px]"
              >
                {lookingUp ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                Buscar
              </button>
            )}
          </div>

          <div>
            <label htmlFor="cli-nome" className="field-label">Nome ou Razão social *</label>
            <input
              id="cli-nome"
              required
              value={form.nome}
              onChange={(e) => setForm((p) => ({ ...p, nome: e.target.value }))}
              className="input-field"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cli-email" className="field-label">E-mail</label>
              <input
                id="cli-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="cli-wa" className="field-label">WhatsApp</label>
              <input
                id="cli-wa"
                type="tel"
                value={form.telefoneWhatsapp}
                onChange={(e) => setForm((p) => ({ ...p, telefoneWhatsapp: formatPhone(e.target.value) }))}
                className="input-field font-mono tabular"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label htmlFor="cli-cep" className="field-label">CEP</label>
              <input
                id="cli-cep"
                inputMode="numeric"
                value={form.cep}
                onChange={(e) => {
                  const m = formatCep(e.target.value);
                  setForm((p) => ({ ...p, cep: m }));
                  if (onlyDigits(m).length === 8) lookupCepData(m);
                }}
                className="input-field font-mono tabular"
              />
            </div>
            <div className="sm:col-span-6">
              <label htmlFor="cli-lgr" className="field-label">Logradouro</label>
              <input
                id="cli-lgr"
                value={form.logradouro}
                onChange={(e) => setForm((p) => ({ ...p, logradouro: e.target.value }))}
                className="input-field"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="cli-num" className="field-label">Nº</label>
              <input
                id="cli-num"
                value={form.numero}
                onChange={(e) => setForm((p) => ({ ...p, numero: e.target.value }))}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label htmlFor="cli-comp" className="field-label">Complemento</label>
              <input
                id="cli-comp"
                value={form.complemento}
                onChange={(e) => setForm((p) => ({ ...p, complemento: e.target.value }))}
                className="input-field"
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="cli-bairro" className="field-label">Bairro</label>
              <input
                id="cli-bairro"
                value={form.bairro}
                onChange={(e) => setForm((p) => ({ ...p, bairro: e.target.value }))}
                className="input-field"
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="cli-cidade" className="field-label">Cidade</label>
              <input
                id="cli-cidade"
                value={form.cidade}
                onChange={(e) => setForm((p) => ({ ...p, cidade: e.target.value }))}
                className="input-field"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="cli-uf" className="field-label">UF</label>
              <input
                id="cli-uf"
                maxLength={2}
                value={form.uf}
                onChange={(e) => setForm((p) => ({ ...p, uf: e.target.value.toUpperCase() }))}
                className="input-field uppercase"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cli-obs-nf" className="field-label">
              Observação padrão na NFS-e (opcional)
            </label>
            <span className="field-hint">
              Se preenchida, já vem carregada automaticamente nas notas emitidas para este cliente (ex: nº do contrato ou pedido fixo).
            </span>
            <textarea
              id="cli-obs-nf"
              rows={2}
              maxLength={2000}
              value={form.observacaoPadraoNf}
              onChange={(e) => setForm((p) => ({ ...p, observacaoPadraoNf: e.target.value }))}
              placeholder="Ex: Contrato nº 2026/015 — Vencimento todo dia 10."
              className="input-field min-h-[68px]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setEditingId(null);
                setError('');
              }}
              className="btn-secondary"
            >
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Salvar cliente'}
            </button>
          </div>
        </form>
      </NativeDialog>
    </div>
  );
}
