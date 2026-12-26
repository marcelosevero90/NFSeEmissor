'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, ArrowRight } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

export default function ContadorEntrarPage() {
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
        setError(data.error || 'E-mail ou senha incorretos.');
        return;
      }
      if (data.isAccountant) {
        router.push('/contador');
      } else {
        router.push('/app');
      }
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
          <BrandLogo href="/" />
        </div>
        <div className="card p-6 sm:p-8">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3] mb-3">
            Portal do Contador
          </span>
          <h1 className="text-xl font-bold tracking-tight mb-1">Entrar na área contábil</h1>
          <p className="text-sm text-[#525866] mb-6">
            Acesse os clientes vinculados, dashboard de análise, DANFSEs e XMLs mensais.
          </p>

          {error && (
            <div role="alert" className="mb-4 p-3 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-sm text-[#b42318]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="ce-email" className="field-label">E-mail</label>
              <input
                id="ce-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="fiscal@suacontabilidade.com.br"
                className="input-field"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="ce-password" className="field-label mb-0">Senha</label>
                <Link href="/recuperar-senha" className="text-xs font-semibold text-[#0f6e56] hover:underline">
                  Esqueci minha senha
                </Link>
              </div>
              <div className="relative">
                <input
                  id="ce-password"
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
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#525866] hover:text-[#14181f] cursor-pointer"
                  aria-label={showPwd ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? 'Entrando...' : 'Entrar no Portal do Contador'}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#525866]">
            Ainda não tem cadastro de contador?{' '}
            <Link href="/contador/cadastro" className="font-semibold text-[#0f6e56] hover:underline">
              Cadastrar grátis
            </Link>
          </p>
          <p className="mt-3 pt-3 border-t border-[#eeebe3] text-center text-xs text-[#6e7582]">
            <Link href="/login" className="hover:underline">
              Sou empresa emissora de NFS-e
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
