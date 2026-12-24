'use client';

import { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, Loader2, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { CityCompatibilityBadge } from '@/components/CityCompatibilityChecker';
import { formatCnpj, formatCep, formatPhone, onlyDigits } from '@/lib/validators';

function CadastroForm() {
  const router = useRouter();
  const params = useSearchParams();
  const initialPlan = params.get('plano') || 'trial';

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    cnpj: '',
    razaoSocial: '',
    nomeFantasia: '',
    cnaePrincipal: '',
    inscricaoMunicipal: '',
    regimeTributario: 'simples_nacional',
    telefone: '',
    cep: '',
    logradouro: '',
    numero: '',
    complemento: '',
    bairro: '',
    cidade: '',
    uf: '',
    codIbge: '',
    planId: ['trial', 'start', 'pro', 'business', 'corporativo'].includes(initialPlan)
      ? initialPlan
      : 'trial',
    lgpdAccepted: false,
  });

  const [showPwd, setShowPwd] = useState(false);
  const [lookingUpCnpj, setLookingUpCnpj] = useState(false);
  const [lookingUpCep, setLookingUpCep] = useState(false);
  const [lookupMsg, setLookupMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const set = (key: string, value: string | boolean) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  async function handleLookupCnpj(raw?: string) {
    const digits = onlyDigits(raw ?? form.cnpj);
    if (digits.length !== 14) return;
    setLookingUpCnpj(true);
    setLookupMsg('');
    setError('');
    try {
      const res = await fetch(`/api/lookup/cnpj/${digits}`);
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'CNPJ não encontrado.');
        return;
      }
      setForm((prev) => ({
        ...prev,
        cnpj: formatCnpj(digits),
        razaoSocial: d.razaoSocial || prev.razaoSocial,
        nomeFantasia: d.nomeFantasia || prev.nomeFantasia,
        cnaePrincipal: d.cnaePrincipal || prev.cnaePrincipal,
        telefone: d.telefone ? formatPhone(d.telefone) : prev.telefone,
        cep: d.cep ? formatCep(d.cep) : prev.cep,
        logradouro: d.logradouro || prev.logradouro,
        numero: d.numero || prev.numero,
        complemento: d.complemento || prev.complemento,
        bairro: d.bairro || prev.bairro,
        cidade: d.cidade || prev.cidade,
        uf: d.uf || prev.uf,
        codIbge: d.codIbge || prev.codIbge,
        regimeTributario: d.optanteMei
          ? 'mei'
          : d.optanteSimples
          ? 'simples_nacional'
          : prev.regimeTributario,
      }));
      setLookupMsg(`Dados carregados automaticamente (${d.situacao || 'Receita Federal'}). Confira e conclua.`);
    } catch {
      setError('Falha ao consultar CNPJ. Você pode preencher os campos manualmente.');
    } finally {
      setLookingUpCnpj(false);
    }
  }

  async function handleLookupCep(raw?: string) {
    const digits = onlyDigits(raw ?? form.cep);
    if (digits.length !== 8) return;
    setLookingUpCep(true);
    try {
      const res = await fetch(`/api/lookup/cep/${digits}`);
      if (!res.ok) return;
      const d = await res.json();
      setForm((prev) => ({
        ...prev,
        cep: formatCep(digits),
        logradouro: d.logradouro || prev.logradouro,
        bairro: d.bairro || prev.bairro,
        cidade: d.cidade || prev.cidade,
        uf: d.uf || prev.uf,
        codIbge: d.codIbge || prev.codIbge,
      }));
    } finally {
      setLookingUpCep(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Não foi possível criar a conta.');
        return;
      }
      if (data.devCode) {
        sessionStorage.setItem('selonfs_dev_verify_code', data.devCode);
      }
      router.push('/verificar-email');
      router.refresh();
    } catch {
      setError('Erro de comunicação ao criar sua conta.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#f7f6f2] px-4 py-8">
      <div className="max-w-2xl mx-auto">
        <div className="mb-6 flex items-center justify-between">
          <BrandLogo />
          <Link href="/login" className="text-sm font-medium text-[#525866] hover:text-[#14181f]">
            Já tenho conta
          </Link>
        </div>

        <div className="card p-6 sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight mb-1">
            Crie sua conta em 1 minuto
          </h1>
          <p className="text-sm text-[#525866] mb-6">
            Você começa com <strong>7 dias grátis</strong> (até 5 notas para testar no celular, sem cartão). Digite o CNPJ e preenchermos sua empresa automaticamente.
          </p>

          {error && (
            <div role="alert" className="mb-5 p-3.5 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-sm text-[#b42318]">
              {error}
            </div>
          )}

          {lookupMsg && (
            <div role="status" className="mb-5 p-3.5 rounded-lg bg-[#ecf6f2] border border-[#bdded3] text-sm text-[#0f6e56] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              {lookupMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <fieldset className="space-y-4">
              <legend className="text-sm font-bold text-[#14181f] border-b border-[#e4e1d8] w-full pb-2 mb-3">
                1. Seu acesso
              </legend>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="reg-name" className="field-label">Seu nome completo *</label>
                  <input
                    id="reg-name"
                    name="name"
                    required
                    autoComplete="name"
                    value={form.name}
                    onChange={(e) => set('name', e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label htmlFor="reg-email" className="field-label">E-mail de acesso *</label>
                  <input
                    id="reg-email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    autoCorrect="off"
                    autoCapitalize="none"
                    value={form.email}
                    onChange={(e) => set('email', e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="reg-password" className="field-label">Crie uma senha *</label>
                  <span id="reg-pwd-hint" className="field-hint">Mínimo de 8 caracteres.</span>
                  <div className="relative">
                    <input
                      id="reg-password"
                      name="password"
                      type={showPwd ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      aria-describedby="reg-pwd-hint"
                      value={form.password}
                      onChange={(e) => set('password', e.target.value)}
                      className="input-field pr-12"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      aria-pressed={showPwd}
                      aria-label={showPwd ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#525866] cursor-pointer"
                    >
                      {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label htmlFor="reg-plan" className="field-label">Plano desejado</label>
                  <span className="field-hint">Você só paga após o teste grátis.</span>
                  <select
                    id="reg-plan"
                    name="planId"
                    value={form.planId}
                    onChange={(e) => set('planId', e.target.value)}
                    className="input-field"
                  >
                    <option value="trial">7 dias grátis — R$ 0,00 (até 5 notas, sem cartão)</option>
                    <option value="start">Start — R$ 29,90/mês (20 notas)</option>
                    <option value="pro">Pro — R$ 59,90/mês (80 notas)</option>
                    <option value="business">Business — R$ 119,90/mês (250 notas)</option>
                    <option value="corporativo">Corporativo — R$ 249,90/mês (600 notas)</option>
                  </select>
                </div>
              </div>
            </fieldset>

            <fieldset className="space-y-4">
              <legend className="text-sm font-bold text-[#14181f] border-b border-[#e4e1d8] w-full pb-2 mb-3">
                2. Dados da sua empresa
              </legend>

              <div className="grid sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-8">
                  <label htmlFor="reg-cnpj" className="field-label">CNPJ *</label>
                  <span id="cnpj-hint" className="field-hint">Ao completar os 14 dígitos, buscamos os dados automaticamente.</span>
                  <input
                    id="reg-cnpj"
                    name="cnpj"
                    type="text"
                    inputMode="numeric"
                    required
                    aria-describedby="cnpj-hint"
                    value={form.cnpj}
                    onChange={(e) => {
                      const masked = formatCnpj(e.target.value);
                      set('cnpj', masked);
                      if (onlyDigits(masked).length === 14) {
                        handleLookupCnpj(masked);
                      }
                    }}
                    placeholder="00.000.000/0001-00"
                    className="input-field font-mono tabular"
                  />
                </div>
                <div className="sm:col-span-4">
                  <button
                    type="button"
                    onClick={() => handleLookupCnpj()}
                    disabled={lookingUpCnpj || onlyDigits(form.cnpj).length !== 14}
                    className="btn-secondary w-full min-h-[46px]"
                  >
                    {lookingUpCnpj ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Search className="w-4 h-4" aria-hidden="true" />
                    )}
                    Buscar CNPJ
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="reg-razao" className="field-label">Razão social *</label>
                  <input
                    id="reg-razao"
                    name="razaoSocial"
                    required
                    value={form.razaoSocial}
                    onChange={(e) => set('razaoSocial', e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label htmlFor="reg-fantasia" className="field-label">Nome fantasia</label>
                  <input
                    id="reg-fantasia"
                    name="nomeFantasia"
                    value={form.nomeFantasia}
                    onChange={(e) => set('nomeFantasia', e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="reg-regime" className="field-label">Regime tributário</label>
                  <select
                    id="reg-regime"
                    value={form.regimeTributario}
                    onChange={(e) => set('regimeTributario', e.target.value)}
                    className="input-field"
                  >
                    <option value="simples_nacional">Simples Nacional</option>
                    <option value="mei">MEI</option>
                    <option value="lucro_presumido">Lucro Presumido</option>
                    <option value="lucro_real">Lucro Real</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="reg-im" className="field-label">Inscrição municipal</label>
                  <input
                    id="reg-im"
                    value={form.inscricaoMunicipal}
                    onChange={(e) => set('inscricaoMunicipal', e.target.value)}
                    className="input-field font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="reg-tel" className="field-label">WhatsApp / Telefone</label>
                  <input
                    id="reg-tel"
                    type="tel"
                    autoComplete="tel"
                    value={form.telefone}
                    onChange={(e) => set('telefone', formatPhone(e.target.value))}
                    placeholder="(11) 99999-9999"
                    className="input-field font-mono tabular"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-12 gap-4">
                <div className="sm:col-span-4">
                  <label htmlFor="reg-cep" className="field-label">CEP</label>
                  <div className="relative">
                    <input
                      id="reg-cep"
                      type="text"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      value={form.cep}
                      onChange={(e) => {
                        const masked = formatCep(e.target.value);
                        set('cep', masked);
                        if (onlyDigits(masked).length === 8) handleLookupCep(masked);
                      }}
                      placeholder="00000-000"
                      className="input-field font-mono tabular"
                    />
                    {lookingUpCep && (
                      <Loader2 className="w-4 h-4 animate-spin absolute right-3 top-1/2 -translate-y-1/2 text-[#0f6e56]" />
                    )}
                  </div>
                </div>
                <div className="sm:col-span-6">
                  <label htmlFor="reg-lgr" className="field-label">Logradouro</label>
                  <input
                    id="reg-lgr"
                    value={form.logradouro}
                    onChange={(e) => set('logradouro', e.target.value)}
                    className="input-field"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="reg-num" className="field-label">Número</label>
                  <input
                    id="reg-num"
                    value={form.numero}
                    onChange={(e) => set('numero', e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-12 gap-4">
                <div className="sm:col-span-5">
                  <label htmlFor="reg-bairro" className="field-label">Bairro</label>
                  <input
                    id="reg-bairro"
                    value={form.bairro}
                    onChange={(e) => set('bairro', e.target.value)}
                    className="input-field"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label htmlFor="reg-cidade" className="field-label">Cidade</label>
                  <input
                    id="reg-cidade"
                    value={form.cidade}
                    onChange={(e) => set('cidade', e.target.value)}
                    className="input-field"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="reg-uf" className="field-label">UF</label>
                  <input
                    id="reg-uf"
                    maxLength={2}
                    value={form.uf}
                    onChange={(e) => set('uf', e.target.value.toUpperCase())}
                    className="input-field uppercase"
                  />
                </div>
              </div>

              {onlyDigits(form.codIbge).length === 7 && (
                <CityCompatibilityBadge
                  codIbge={form.codIbge}
                  cidade={form.cidade}
                  uf={form.uf}
                />
              )}
            </fieldset>

            <div className="p-4 rounded-lg bg-[#faf9f5] border border-[#e4e1d8] flex items-start gap-3">
              <input
                id="reg-lgpd"
                type="checkbox"
                required
                checked={form.lgpdAccepted}
                onChange={(e) => set('lgpdAccepted', e.target.checked)}
                className="mt-1 w-4 h-4 accent-[#0f6e56] shrink-0"
              />
              <label htmlFor="reg-lgpd" className="text-xs sm:text-sm text-[#374151] leading-relaxed">
                Li e aceito a{' '}
                <Link href="/privacidade" target="_blank" className="font-semibold text-[#0f6e56] underline">
                  Política de Privacidade e LGPD
                </Link>
                , autorizando o tratamento dos dados fiscais e armazenamento seguro dos XMLs conforme a Lei nº 13.709/2018.
              </label>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full min-h-[50px] text-base">
              {loading ? 'Criando sua conta...' : 'Criar conta e validar e-mail'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function CadastroPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#f7f6f2]" />}>
      <CadastroForm />
    </Suspense>
  );
}
