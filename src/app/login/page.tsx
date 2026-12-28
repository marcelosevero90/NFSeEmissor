'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, ArrowRight } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { FmsBrandBadge } from '@/components/FmsBrandBadge';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Não foi possível entrar.');
        return;
      }
      router.push(data.redirectTo || '/app');
      router.refresh();
    } catch {
      setError('Falha de rede. Tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#f7f6f2] flex flex-col justify-center px-4 py-10">
      <div className="w-full max-w-md mx-auto">
        <div className="mb-6 text-center">
          <BrandLogo />
        </div>
        <div className="card p-6 sm:p-8">
          <h1 className="text-xl font-bold tracking-tight mb-1">Entrar na sua conta</h1>
          <p className="text-sm text-[#525866] mb-6">
            Acesse seu painel para emitir e acompanhar suas NFS-e.
          </p>

          {error && (
            <div role="alert" className="mb-4 p-3 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-sm text-[#b42318]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="field-label">E-mail</label>
              <input
                id="login-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@suaempresa.com.br"
                className="input-field"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="login-password" className="field-label mb-0">Senha</label>
                <Link href="/recuperar-senha" className="text-xs font-semibold text-[#0f6e56] hover:underline">
                  Esqueci minha senha
                </Link>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPwd ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-pressed={showPwd}
                  aria-label={showPwd ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#525866] hover:text-[#14181f] cursor-pointer"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? 'Entrando...' : 'Entrar'}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#525866]">
            Ainda não tem conta?{' '}
            <Link href="/cadastro" className="font-semibold text-[#0f6e56] hover:underline">
              Criar conta grátis
            </Link>
          </p>
          <p className="mt-3 pt-3 border-t border-[#eeebe3] text-center text-xs text-[#6e7582] space-y-1.5">
            <Link href="/contador/entrar" className="block font-semibold text-[#0f6e56] hover:underline">
              Sou contador — acessar ou cadastrar escritório
            </Link>
            <Link href="/equipe/entrar" className="block font-medium text-[#525866] hover:text-[#0f6e56] hover:underline">
              Sou funcionário — acessar minha agenda
            </Link>
          </p>
        </div>
        <div className="mt-5 flex justify-center">
          <FmsBrandBadge variant="compact" />
        </div>
      </div>
    </div>
  );
}
