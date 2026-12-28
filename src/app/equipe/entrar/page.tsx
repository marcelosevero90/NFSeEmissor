'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarCheck2, ArrowLeft, LogIn } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

export default function EquipeEntrarPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/equipe/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Não foi possível entrar.');
        return;
      }
      router.push('/equipe');
      router.refresh();
    } catch {
      setError('Falha de rede ao acessar a agenda.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#f7f6f2] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center gap-2">
          <BrandLogo href="/" />
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3] mt-1">
            <CalendarCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
            Painel do Funcionário
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-[#14181f]">
            Acessar minha agenda
          </h1>
          <p className="text-sm text-[#525866]">
            Use o e-mail e a senha cadastrados pelo administrador da sua empresa.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="card p-6 space-y-4">
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-sm text-[#b42318]">
              {error}
            </div>
          )}
          <div>
            <label htmlFor="eq-email" className="field-label">E-mail</label>
            <input
              id="eq-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@empresa.com.br"
              className="input-field"
            />
          </div>
          <div>
            <label htmlFor="eq-pwd" className="field-label">Senha</label>
            <input
              id="eq-pwd"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="input-field"
            />
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full min-h-[46px]">
            <LogIn className="w-4 h-4" aria-hidden="true" />
            {loading ? 'Entrando...' : 'Entrar na minha agenda'}
          </button>
        </form>

        <div className="text-center">
          <Link href="/" className="text-xs font-medium text-[#525866] hover:text-[#14181f] inline-flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Voltar para o site
          </Link>
        </div>
      </div>
    </div>
  );
}
