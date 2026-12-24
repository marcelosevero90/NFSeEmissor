'use client';

import { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

function RedefinirContent() {
  const params = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Link inválido ou expirado.');
        return;
      }
      setDone(true);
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
          {done ? (
            <div className="text-center space-y-4">
              <CheckCircle2 className="w-10 h-10 text-[#0f6e56] mx-auto" />
              <h1 className="text-xl font-bold">Senha atualizada</h1>
              <p className="text-sm text-[#525866]">Você já pode entrar com sua nova senha.</p>
              <Link href="/login" className="btn-primary w-full">Ir para o login</Link>
            </div>
          ) : (
            <>
              <h1 className="text-xl font-bold mb-1">Criar nova senha</h1>
              <p className="text-sm text-[#525866] mb-6">
                Escolha uma senha segura com pelo menos 8 caracteres.
              </p>
              {error && (
                <div role="alert" className="mb-4 p-3 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-sm text-[#b42318]">
                  {error}
                </div>
              )}
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="new-pwd" className="field-label">Nova senha</label>
                  <input
                    id="new-pwd"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="input-field"
                  />
                </div>
                <button type="submit" disabled={loading || !token} className="btn-primary w-full">
                  {loading ? 'Salvando...' : 'Salvar nova senha'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function RedefinirSenhaPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#f7f6f2]" />}>
      <RedefinirContent />
    </Suspense>
  );
}
