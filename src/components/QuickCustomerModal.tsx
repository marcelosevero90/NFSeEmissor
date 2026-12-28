'use client';

import { useState } from 'react';
import { Search, Loader2, UserPlus } from 'lucide-react';
import { NativeDialog } from './NativeDialog';
import { formatCnpj, formatCpf, formatCep, formatPhone, onlyDigits } from '@/lib/validators';

export interface QuickCustomerCreated {
  id: string;
  tipoPessoa: string;
  documento: string;
  nome: string;
  email: string | null;
  telefoneWhatsapp: string | null;
  logradouro: string | null;
  numero: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
}

export function QuickCustomerModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (customer: QuickCustomerCreated) => void;
}) {
  const [tipoPessoa, setTipoPessoa] = useState<'PJ' | 'PF'>('PJ');
  const [documento, setDocumento] = useState('');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [telefoneWhatsapp, setTelefoneWhatsapp] = useState('');
  const [cep, setCep] = useState('');
  const [logradouro, setLogradouro] = useState('');
  const [numero, setNumero] = useState('');
  const [bairro, setBairro] = useState('');
  const [cidade, setCidade] = useState('');
  const [uf, setUf] = useState('');
  const [codIbge, setCodIbge] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function reset() {
    setTipoPessoa('PJ');
    setDocumento('');
    setNome('');
    setEmail('');
    setTelefoneWhatsapp('');
    setCep('');
    setLogradouro('');
    setNumero('');
    setBairro('');
    setCidade('');
    setUf('');
    setCodIbge('');
    setError('');
  }

  async function handleLookupCnpj() {
    const digits = onlyDigits(documento);
    if (digits.length !== 14) {
      setError('Digite um CNPJ completo (14 dígitos) para buscar.');
      return;
    }
    setError('');
    setLookupLoading(true);
    try {
      const res = await fetch(`/api/lookup/cnpj/${digits}`);
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Não foi possível consultar o CNPJ.');
        return;
      }
      setNome(d.razaoSocial || d.nomeFantasia || '');
      if (d.email) setEmail(d.email);
      if (d.telefone) setTelefoneWhatsapp(formatPhone(d.telefone));
      if (d.cep) setCep(formatCep(d.cep));
      if (d.logradouro) setLogradouro(d.logradouro);
      if (d.numero) setNumero(d.numero);
      if (d.bairro) setBairro(d.bairro);
      if (d.cidade) setCidade(d.cidade);
      if (d.uf) setUf(d.uf);
      if (d.codIbge) setCodIbge(d.codIbge);
    } catch {
      setError('Falha ao consultar CNPJ.');
    } finally {
      setLookupLoading(false);
    }
  }

  async function handleLookupCep() {
    const digits = onlyDigits(cep);
    if (digits.length !== 8) {
      setError('Digite um CEP completo (8 dígitos).');
      return;
    }
    setError('');
    setCepLoading(true);
    try {
      const res = await fetch(`/api/lookup/cep/${digits}`);
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'CEP não encontrado.');
        return;
      }
      if (d.logradouro) setLogradouro(d.logradouro);
      if (d.bairro) setBairro(d.bairro);
      if (d.cidade) setCidade(d.cidade);
      if (d.uf) setUf(d.uf);
      if (d.codIbge) setCodIbge(d.codIbge);
    } catch {
      setError('Falha ao consultar CEP.');
    } finally {
      setCepLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipoPessoa,
          documento,
          nome,
          email: email || null,
          telefoneWhatsapp: telefoneWhatsapp || null,
          cep: cep || null,
          logradouro: logradouro || null,
          numero: numero || null,
          bairro: bairro || null,
          cidade: cidade || null,
          uf: uf || null,
          codIbge: codIbge || null,
        }),
      });
      const d = await res.json();
      if (!res.ok || !d.customer) {
        setError(d.error || 'Não foi possível cadastrar o cliente.');
        return;
      }
      onCreated({
        id: d.customer.id,
        tipoPessoa: d.customer.tipoPessoa,
        documento: d.customer.documento,
        nome: d.customer.nome,
        email: d.customer.email ?? null,
        telefoneWhatsapp: d.customer.telefoneWhatsapp ?? null,
        logradouro: d.customer.logradouro ?? null,
        numero: d.customer.numero ?? null,
        bairro: d.customer.bairro ?? null,
        cidade: d.customer.cidade ?? null,
        uf: d.customer.uf ?? null,
      });
      reset();
      onClose();
    } catch {
      setError('Falha de rede ao salvar cliente.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <NativeDialog
      open={open}
      onClose={() => {
        reset();
        onClose();
      }}
      title="Cadastrar novo cliente"
      maxWidth="560px"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {error && (
          <div role="alert" className="p-2.5 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-xs text-[#b42318]">
            {error}
          </div>
        )}

        <div className="inline-flex rounded-lg bg-[#eae7de] p-1 gap-1">
          {(['PJ', 'PF'] as const).map((tp) => (
            <button
              key={tp}
              type="button"
              onClick={() => {
                setTipoPessoa(tp);
                setDocumento('');
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                tipoPessoa === tp ? 'bg-white text-[#14181f] shadow-xs' : 'text-[#525866]'
              }`}
            >
              {tp === 'PJ' ? 'Pessoa Jurídica (CNPJ)' : 'Pessoa Física (CPF)'}
            </button>
          ))}
        </div>

        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <label htmlFor="qc-doc" className="field-label">
              {tipoPessoa === 'PJ' ? 'CNPJ *' : 'CPF *'}
            </label>
            <input
              id="qc-doc"
              required
              value={documento}
              onChange={(e) =>
                setDocumento(
                  tipoPessoa === 'PJ' ? formatCnpj(e.target.value) : formatCpf(e.target.value)
                )
              }
              placeholder={tipoPessoa === 'PJ' ? '00.000.000/0001-00' : '000.000.000-00'}
              className="input-field font-mono"
            />
          </div>
          {tipoPessoa === 'PJ' && (
            <button
              type="button"
              disabled={lookupLoading}
              onClick={handleLookupCnpj}
              className="btn-secondary min-h-[44px] px-3 text-xs shrink-0"
            >
              {lookupLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Search className="w-4 h-4" aria-hidden="true" />
              )}
              Buscar CNPJ
            </button>
          )}
        </div>

        <div>
          <label htmlFor="qc-nome" className="field-label">
            {tipoPessoa === 'PJ' ? 'Razão social / Nome *' : 'Nome completo *'}
          </label>
          <input
            id="qc-nome"
            required
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Nome do cliente"
            className="input-field"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="qc-wa" className="field-label">WhatsApp / Telefone</label>
            <input
              id="qc-wa"
              value={telefoneWhatsapp}
              onChange={(e) => setTelefoneWhatsapp(formatPhone(e.target.value))}
              placeholder="(49) 99999-9999"
              className="input-field font-mono"
            />
          </div>
          <div>
            <label htmlFor="qc-email" className="field-label">E-mail (opcional)</label>
            <input
              id="qc-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="cliente@email.com"
              className="input-field"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 items-end">
          <div className="col-span-2">
            <label htmlFor="qc-cep" className="field-label">CEP</label>
            <input
              id="qc-cep"
              value={cep}
              onChange={(e) => setCep(formatCep(e.target.value))}
              placeholder="00000-000"
              className="input-field font-mono"
            />
          </div>
          <button
            type="button"
            disabled={cepLoading}
            onClick={handleLookupCep}
            className="btn-secondary min-h-[44px] px-2 text-xs"
          >
            {cepLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Buscar CEP'}
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2">
          <div className="col-span-3">
            <label htmlFor="qc-rua" className="field-label">Logradouro / Rua</label>
            <input
              id="qc-rua"
              value={logradouro}
              onChange={(e) => setLogradouro(e.target.value)}
              className="input-field text-sm"
            />
          </div>
          <div>
            <label htmlFor="qc-num" className="field-label">Nº</label>
            <input
              id="qc-num"
              value={numero}
              onChange={(e) => setNumero(e.target.value)}
              className="input-field text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-5 gap-2">
          <div className="col-span-2">
            <label htmlFor="qc-bairro" className="field-label">Bairro</label>
            <input
              id="qc-bairro"
              value={bairro}
              onChange={(e) => setBairro(e.target.value)}
              className="input-field text-sm"
            />
          </div>
          <div className="col-span-2">
            <label htmlFor="qc-cid" className="field-label">Cidade</label>
            <input
              id="qc-cid"
              value={cidade}
              onChange={(e) => setCidade(e.target.value)}
              className="input-field text-sm"
            />
          </div>
          <div>
            <label htmlFor="qc-uf" className="field-label">UF</label>
            <input
              id="qc-uf"
              maxLength={2}
              value={uf}
              onChange={(e) => setUf(e.target.value.toUpperCase())}
              className="input-field text-sm uppercase"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => {
              reset();
              onClose();
            }}
            className="btn-secondary text-sm"
          >
            Cancelar
          </button>
          <button type="submit" disabled={saving} className="btn-primary text-sm">
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            {saving ? 'Salvando...' : 'Salvar e selecionar'}
          </button>
        </div>
      </form>
    </NativeDialog>
  );
}
