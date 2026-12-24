'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ExternalLink,
  MessageCircle,
  ArrowRight,
  MapPin,
} from 'lucide-react';
import { formatCep, formatCnpj, onlyDigits } from '@/lib/validators';
import { SUPPORT_WHATSAPP_URL } from '@/lib/support';

export type MunicipalityStatus =
  | 'ativo_automatico'
  | 'ativo_verificacao'
  | 'nao_aderente';

export interface MunicipalityResult {
  codIbge: string;
  cidade: string;
  uf: string;
  status: MunicipalityStatus;
  title: string;
  description: string;
  canEmit: boolean;
  cached?: boolean;
}

function formatCepOrCnpj(raw: string): string {
  const digits = onlyDigits(raw).slice(0, 14);
  if (digits.length <= 8) return formatCep(digits);
  return formatCnpj(digits);
}

function StatusCard({
  result,
  showCta,
  compact,
}: {
  result: MunicipalityResult;
  showCta?: boolean;
  compact?: boolean;
}) {
  const isOk = result.status === 'ativo_automatico';
  const isWarn = result.status === 'ativo_verificacao';

  const containerClass = isOk
    ? 'bg-[#ecf6f2] border-[#bdded3] text-[#0b4f3e]'
    : isWarn
    ? 'bg-[#fef6e7] border-[#f3d9a8] text-[#7a4700]'
    : 'bg-[#fef3f2] border-[#f5ccc8] text-[#b42318]';

  const Icon = isOk ? CheckCircle2 : isWarn ? AlertTriangle : XCircle;
  const cityLabel =
    result.cidade && result.uf
      ? `${result.cidade}/${result.uf}`
      : result.cidade || `IBGE ${result.codIbge}`;

  return (
    <div
      role="status"
      className={`rounded-xl border ${compact ? 'p-3.5 text-xs' : 'p-4 sm:p-5 text-sm'} ${containerClass}`}
    >
      <div className="flex items-start gap-2.5">
        <Icon className={`${compact ? 'w-4 h-4 mt-0.5' : 'w-5 h-5 mt-0.5'} shrink-0`} aria-hidden="true" />
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <strong className="font-bold">{result.title}</strong>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-full bg-white/75 border border-current/15">
              <MapPin className="w-3 h-3" aria-hidden="true" />
              {cityLabel} • IBGE {result.codIbge}
            </span>
          </div>
          <p className="leading-relaxed opacity-95">{result.description}</p>

          {(showCta || isWarn || !result.canEmit) && (
            <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
              {showCta && isOk && (
                <Link href="/cadastro?plano=trial" className="btn-primary min-h-[38px] px-4 text-xs sm:text-sm">
                  Começar 7 dias grátis
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              )}
              {showCta && isWarn && (
                <Link href="/cadastro?plano=trial" className="btn-primary min-h-[38px] px-4 text-xs sm:text-sm">
                  Testar 7 dias grátis sem cartão
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              )}
              {isWarn && (
                <a
                  href="https://www.nfse.gov.br/EmissorNacional"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold underline hover:opacity-80"
                >
                  Conferir no portal nfse.gov.br
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
              {!result.canEmit && (
                <a
                  href={SUPPORT_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold underline hover:opacity-80"
                >
                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  Falar com suporte no WhatsApp
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function CityCompatibilityChecker({
  showCta = true,
  compact = false,
}: {
  showCta?: boolean;
  compact?: boolean;
}) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<MunicipalityResult | null>(null);

  async function handleCheck(e: React.FormEvent) {
    e.preventDefault();
    const digits = onlyDigits(input);
    if (digits.length !== 8 && digits.length !== 14 && digits.length !== 7) {
      setError('Digite um CEP (8 dígitos) ou CNPJ (14 dígitos) válido.');
      setResult(null);
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await fetch(
        `/api/lookup/municipio-nacional?q=${encodeURIComponent(digits)}`
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Não foi possível verificar esta cidade agora.');
        return;
      }
      setResult(data as MunicipalityResult);
    } catch {
      setError('Falha de conexão ao consultar o Portal Nacional. Tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleCheck}
        className={`flex flex-col sm:flex-row gap-2.5 ${compact ? '' : 'max-w-xl'}`}
      >
        <div className="relative flex-1">
          <label htmlFor="check-city-input" className="visually-hidden">
            CEP ou CNPJ da sua empresa
          </label>
          <Search
            className="w-4 h-4 text-[#6e7582] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="check-city-input"
            type="text"
            inputMode="numeric"
            value={input}
            onChange={(e) => setInput(formatCepOrCnpj(e.target.value))}
            placeholder="Digite seu CEP (8 dígitos) ou CNPJ (14 dígitos)"
            className={`input-field pl-10 font-mono tabular ${compact ? 'min-h-[42px] text-sm' : ''}`}
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className={`btn-primary shrink-0 ${compact ? 'min-h-[42px] text-sm px-4' : 'min-h-[46px] px-5'}`}
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              Verificando...
            </>
          ) : (
            'Verificar cidade'
          )}
        </button>
      </form>

      {error && (
        <div role="alert" className="p-3.5 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-xs sm:text-sm text-[#b42318]">
          {error}
        </div>
      )}

      {result && <StatusCard result={result} showCta={showCta} compact={compact} />}
    </div>
  );
}

export function CityCompatibilityBadge({
  codIbge,
  cidade,
  uf,
  onStatusChange,
}: {
  codIbge: string;
  cidade?: string | null;
  uf?: string | null;
  onStatusChange?: (status: MunicipalityStatus | null) => void;
}) {
  const cleanIbge = onlyDigits(codIbge);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<MunicipalityResult | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (cleanIbge.length !== 7) {
      setResult(null);
      setError('');
      onStatusChange?.(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError('');
    setResult(null);

    const params = new URLSearchParams({ ibge: cleanIbge });
    if (cidade?.trim()) params.set('cidade', cidade.trim());
    if (uf?.trim()) params.set('uf', uf.trim());

    fetch(`/api/lookup/municipio-nacional?${params.toString()}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Erro ao verificar compatibilidade da cidade.');
        }
        return data as MunicipalityResult;
      })
      .then((data) => {
        setResult(data);
        onStatusChange?.(data.status);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Falha ao verificar a cidade.');
        onStatusChange?.(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [cleanIbge, cidade, uf, onStatusChange]);

  if (cleanIbge.length !== 7) return null;

  if (loading) {
    return (
      <div className="p-3 rounded-lg bg-[#faf9f5] border border-[#e4e1d8] text-xs text-[#525866] flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-[#0f6e56] shrink-0" aria-hidden="true" />
        <span>
          Verificando se {cidade && uf ? `${cidade}/${uf}` : `IBGE ${cleanIbge}`} emite pelo Portal Nacional...
        </span>
      </div>
    );
  }

  if (error) {
    return (
      <div role="status" className="p-3 rounded-lg bg-[#faf9f5] border border-[#e4e1d8] text-xs text-[#525866]">
        Não foi possível consultar o status oficial desta cidade agora. ({error})
      </div>
    );
  }

  if (!result) return null;

  return <StatusCard result={result} compact />;
}
