'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Mail } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

export default function RecuperarSenhaPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [devResetUrl, setDevResetUrl] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');
    setDevResetUrl('');
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Erro ao solicitar recuperação.');
        return;
      }
      setMessage(d.message);
      if (d.devResetUrl) setDevResetUrl(d.devResetUrl);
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
          <h1 className="text-xl font-bold mb-1">Recuperar senha</h1>
          <p className="text-sm text-[#525866] mb-6">
            Informe o e-mail da sua conta para receber o link de redefinição.
          </p>

          {error && (
            <div role="alert" className="mb-4 p-3 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-sm text-[#b42318]">
              {error}
            </div>
          )}

          {message && (
            <div role="status" className="mb-4 p-3 rounded-lg bg-[#ecf6f2] border border-[#bdded3] text-sm text-[#0f6e56] space-y-2">
              <p className="flex items-start gap-2">
                <Mail className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                {message}
              </p>
              {devResetUrl && (
                <a href={devResetUrl} className="block text-xs font-mono underline break-all text-[#7a4700]">
                  [Link dev]: {devResetUrl}
                </a>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="rec-email" className="field-label">Seu e-mail</label>
              <input
                id="rec-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input-field"
              />
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? 'Enviando...' : 'Enviar link de recuperação'}
            </button>
          </form>

          <Link href="/login" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-[#525866] hover:text-[#14181f]">
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Voltar ao login
          </Link>
        </div>
      </div>
    </div>
  );
}
