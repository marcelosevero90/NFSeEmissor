'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, MailCheck } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

function VerificarEmailContent() {
  const router = useRouter();
  const params = useSearchParams();
  const tokenFromUrl = params.get('token');

  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'verifying' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [resending, setResending] = useState(false);

  useEffect(() => {
    const savedDev = sessionStorage.getItem('notaclara_dev_verify_code');
    if (savedDev) setDevCode(savedDev);
  }, []);

  useEffect(() => {
    if (!tokenFromUrl) return;
    setStatus('verifying');
    fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: tokenFromUrl }),
    })
      .then(async (res) => {
        const d = await res.json();
        if (res.ok) {
          setStatus('done');
          sessionStorage.removeItem('notaclara_dev_verify_code');
        } else {
          setStatus('error');
          setMessage(d.error || 'Link inválido ou expirado.');
        }
      })
      .catch(() => {
        setStatus('error');
        setMessage('Erro de conexão ao verificar e-mail.');
      });
  }, [tokenFromUrl]);

  async function handleVerifyCode(e: React.FormEvent) {
    e.preventDefault();
    setStatus('verifying');
    setMessage('');
    try {
      const res = await fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const d = await res.json();
      if (!res.ok) {
        setStatus('error');
        setMessage(d.error || 'Código incorreto.');
        return;
      }
      sessionStorage.removeItem('notaclara_dev_verify_code');
      setStatus('done');
    } catch {
      setStatus('error');
      setMessage('Erro de conexão.');
    }
  }

  async function handleResend() {
    setResending(true);
    setMessage('');
    try {
      const res = await fetch('/api/auth/resend-verification', { method: 'POST' });
      const d = await res.json();
      if (!res.ok) {
        setMessage(d.error || 'Não foi possível reenviar.');
        return;
      }
      if (d.devCode) setDevCode(d.devCode);
      setMessage('Enviamos um novo código para o seu e-mail.');
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="min-h-dvh bg-[#f7f6f2] flex flex-col justify-center px-4 py-10">
      <div className="w-full max-w-md mx-auto">
        <div className="mb-6 text-center">
          <BrandLogo />
        </div>
        <div className="card p-6 sm:p-8 text-center">
          {status === 'done' ? (
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#ecf6f2] text-[#0f6e56] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <h1 className="text-xl font-bold">E-mail confirmado</h1>
              <p className="text-sm text-[#525866]">
                Sua conta está validada e pronta para uso.
              </p>
              <button
                type="button"
                onClick={() => {
                  router.push('/app');
                  router.refresh();
                }}
                className="btn-primary w-full"
              >
                Acessar meu painel
              </button>
            </div>
          ) : (
            <div className="text-left">
              <div className="w-11 h-11 rounded-xl bg-[#ecf6f2] text-[#0f6e56] flex items-center justify-center mb-4">
                <MailCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <h1 className="text-xl font-bold mb-1">Confirme seu e-mail</h1>
              <p className="text-sm text-[#525866] mb-5">
                Enviamos um código de 6 dígitos e um link de confirmação para o seu e-mail cadastrado.
              </p>

              {devCode && (
                <div className="mb-4 p-3 rounded-lg bg-[#fef6e7] border border-[#f3d9a8] text-xs text-[#7a4700]">
                  <strong>Ambiente local (sem SMTP/Resend):</strong> use o código{' '}
                  <span className="font-mono font-bold text-sm">{devCode}</span>
                </div>
              )}

              {message && (
                <div
                  role={status === 'error' ? 'alert' : 'status'}
                  className={`mb-4 p-3 rounded-lg text-sm border ${
                    status === 'error'
                      ? 'bg-[#fef3f2] border-[#f5ccc8] text-[#b42318]'
                      : 'bg-[#ecf6f2] border-[#bdded3] text-[#0f6e56]'
                  }`}
                >
                  {message}
                </div>
              )}

              <form onSubmit={handleVerifyCode} className="space-y-4">
                <div>
                  <label htmlFor="verify-code" className="field-label">Código de 6 dígitos</label>
                  <input
                    id="verify-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="input-field font-mono text-center text-xl tracking-[0.25em] tabular"
                  />
                </div>
                <button type="submit" disabled={status === 'verifying'} className="btn-primary w-full">
                  {status === 'verifying' ? 'Validando...' : 'Validar acesso'}
                </button>
              </form>

              <div className="mt-5 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resending}
                  className="font-semibold text-[#0f6e56] hover:underline cursor-pointer"
                >
                  {resending ? 'Reenviando...' : 'Reenviar código'}
                </button>
                <Link href="/app" className="text-[#525866] hover:underline">
                  Fazer depois
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function VerificarEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#f7f6f2]" />}>
      <VerificarEmailContent />
    </Suspense>
  );
}
