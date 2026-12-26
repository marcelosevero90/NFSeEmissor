'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, Loader2, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { formatCnpj, formatCpf, formatPhone, onlyDigits } from '@/lib/validators';

export default function ContadorCadastroPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    name: '',
    nomeEscritorio: '',
    documento: '',
    crc: '',
    email: '',
    telefoneWhatsapp: '',
    cidade: '',
    uf: '',
    password: '',
  });
  const [showPwd, setShowPwd] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function lookupCnpj(raw?: string) {
    const digits = onlyDigits(raw ?? form.documento);
    if (digits.length !== 14) return;
    setLookingUp(true);
    setError('');
    try {
      const res = await fetch(`/api/lookup/cnpj/${digits}`);
      if (!res.ok) return;
      const d = await res.json();
      setForm((p) => ({
        ...p,
        documento: formatCnpj(digits),
        nomeEscritorio: d.nomeFantasia || d.razaoSocial || p.nomeEscritorio,
        email: p.email || d.email || '',
        telefoneWhatsapp: p.telefoneWhatsapp || (d.telefone ? formatPhone(d.telefone) : ''),
        cidade: d.cidade || p.cidade,
        uf: d.uf || p.uf,
      }));
    } finally {
      setLookingUp(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/contador/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Não foi possível criar sua conta.');
        return;
      }
      router.push(data.redirectTo || '/contador');
      router.refresh();
    } catch {
      setError('Falha de conexão. Tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#f7f6f2] px-4 py-10">
      <div className="w-full max-w-lg mx-auto">
        <div className="mb-6 flex items-center justify-between">
          <BrandLogo href="/" />
          <Link href="/contador/entrar" className="text-sm font-semibold text-[#0f6e56] hover:underline">
            Já tenho conta
          </Link>
        </div>

        <div className="card p-6 sm:p-8 space-y-5">
          <div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3] mb-2">
              Gratuito para contabilidades
            </span>
            <h1 className="text-2xl font-bold tracking-tight">Criar Portal do Contador</h1>
            <p className="text-sm text-[#525866] mt-1">
              Acompanhe todos os clientes vinculados, baixe XMLs, visualize DANFSEs e analise o faturamento da carteira em um só lugar.
            </p>
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-sm text-[#b42318]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <label htmlFor="acc-doc" className="field-label">CNPJ do escritório ou CPF *</label>
                <input
                  id="acc-doc"
                  required
                  inputMode="numeric"
                  value={form.documento}
                  onChange={(e) => {
                    const digits = onlyDigits(e.target.value);
                    const masked = digits.length > 11 ? formatCnpj(digits) : formatCpf(digits);
                    setForm((p) => ({ ...p, documento: masked }));
                    if (digits.length === 14) lookupCnpj(masked);
                  }}
                  placeholder="00.000.000/0001-00 ou CPF"
                  className="input-field font-mono tabular"
                />
              </div>
              {onlyDigits(form.documento).length === 14 && (
                <button
                  type="button"
                  onClick={() => lookupCnpj()}
                  disabled={lookingUp}
                  className="btn-secondary min-h-[46px]"
                >
                  {lookingUp ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  Buscar
                </button>
              )}
            </div>

            <div>
              <label htmlFor="acc-escritorio" className="field-label">Nome do escritório / contabilidade *</label>
              <input
                id="acc-escritorio"
                required
                value={form.nomeEscritorio}
                onChange={(e) => setForm((p) => ({ ...p, nomeEscritorio: e.target.value }))}
                placeholder="Ex: Contabilidade Silva & Associados"
                className="input-field"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="acc-name" className="field-label">Seu nome *</label>
                <input
                  id="acc-name"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="acc-crc" className="field-label">CRC (opcional)</label>
                <input
                  id="acc-crc"
                  value={form.crc}
                  onChange={(e) => setForm((p) => ({ ...p, crc: e.target.value }))}
                  placeholder="Ex: SC-012345/O"
                  className="input-field font-mono"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="acc-email" className="field-label">E-mail de acesso *</label>
                <input
                  id="acc-email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="fiscal@suacontabilidade.com.br"
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="acc-wa" className="field-label">WhatsApp</label>
                <input
                  id="acc-wa"
                  type="tel"
                  value={form.telefoneWhatsapp}
                  onChange={(e) => setForm((p) => ({ ...p, telefoneWhatsapp: formatPhone(e.target.value) }))}
                  placeholder="(49) 99999-9999"
                  className="input-field font-mono tabular"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3">
              <div className="col-span-3">
                <label htmlFor="acc-cidade" className="field-label">Cidade</label>
                <input
                  id="acc-cidade"
                  value={form.cidade}
                  onChange={(e) => setForm((p) => ({ ...p, cidade: e.target.value }))}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="acc-uf" className="field-label">UF</label>
                <input
                  id="acc-uf"
                  maxLength={2}
                  value={form.uf}
                  onChange={(e) => setForm((p) => ({ ...p, uf: e.target.value.toUpperCase() }))}
                  className="input-field uppercase text-center"
                />
              </div>
            </div>

            <div>
              <label htmlFor="acc-pwd" className="field-label">Crie uma senha (mínimo 8 caracteres) *</label>
              <div className="relative">
                <input
                  id="acc-pwd"
                  type={showPwd ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                  className="input-field pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#525866] hover:text-[#14181f] cursor-pointer"
                  aria-label={showPwd ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full min-h-[48px]">
              {loading ? 'Criando portal...' : 'Criar Portal do Contador grátis'}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          <p className="text-xs text-center text-[#6e7582]">
            Você receberá um código exclusivo (ex.: <span className="font-mono font-semibold">CNT-4821</span>) para enviar aos seus clientes vincularem a empresa em 1 clique.
          </p>
        </div>
      </div>
    </div>
  );
}
