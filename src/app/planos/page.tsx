'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, ArrowLeft, CreditCard, Info, Sparkles, Copy, CheckCircle2, Clock, ShieldAlert, QrCode, Loader2, RefreshCw, FileText, CalendarDays } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { FmsBrandBadge } from '@/components/FmsBrandBadge';
import { NativeDialog } from '@/components/NativeDialog';
import {
  CityCompatibilityBadge,
  CityCompatibilityChecker,
} from '@/components/CityCompatibilityChecker';
import { formatBRL, formatDateBR } from '@/lib/validators';

interface PlanItem {
  id: string;
  name: string;
  tagline: string;
  priceCents: number;
  osAgendaAddonCents?: number;
  monthlyLimit: number;
  recommended: boolean;
  isTestOnly?: boolean;
  features: string[];
}

interface CurrentSubscription {
  planId: string;
  planName: string;
  status: string;
  monthlyLimit: number;
  includeOsAgenda?: boolean;
  priceCents: number;
  currentPeriodEnd: string;
  isExpired: boolean;
  trialDaysRemaining: number | null;
}

export default function PlanosPage() {
  const router = useRouter();
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [mpConfigured, setMpConfigured] = useState(false);
  const [hasUsedTrial, setHasUsedTrial] = useState(false);
  const [currentSub, setCurrentSub] = useState<CurrentSubscription | null>(null);
  const [activeCompany, setActiveCompany] = useState<{
    razaoSocial: string;
    cidade: string | null;
    uf: string | null;
    codIbge: string | null;
  } | null>(null);
  const [showOtherCityChecker, setShowOtherCityChecker] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [billingMode, setBillingMode] = useState<'pix' | 'checkout_pro' | 'recurring'>('pix');
  const [error, setError] = useState('');
  const [testLinkCopied, setTestLinkCopied] = useState(false);
  const [pixModal, setPixModal] = useState<{
    subscriptionId: string;
    planName: string;
    amountCents: number;
    qrCode: string;
    qrCodeBase64: string | null;
    expiresAt: string | null;
    paid: boolean;
    expired?: boolean;
  } | null>(null);
  const [pixCopied, setPixCopied] = useState(false);
  const [checkingPix, setCheckingPix] = useState(false);

  useEffect(() => {
    const wantsOsAgenda =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('modulo') === 'os_agenda';
    fetch('/api/billing/plans')
      .then((r) => r.json())
      .then((d) => {
        setPlans(d.plans ?? []);
        setMpConfigured(Boolean(d.mercadopagoConfigured));
        setHasUsedTrial(Boolean(d.hasUsedTrial));
        setCurrentSub(d.currentSubscription ?? null);
        setActiveCompany(d.activeCompany ?? null);
      })
      .finally(() => {
        setLoading(false);
        if (wantsOsAgenda) {
          window.setTimeout(() => {
            document
              .getElementById('planos-os-agenda')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 120);
        }
      });
  }, []);

  const hasActivePaidPlan =
    currentSub?.status === 'active' && !currentSub.isExpired;
  const hasActiveTrial =
    currentSub?.status === 'trial' && !currentSub.isExpired;

  async function handleStartTrial() {
    setError('');
    setSubmitting('trial');
    try {
      const res = await fetch('/api/billing/trial', { method: 'POST' });
      const data = await res.json();
      if (res.status === 401) {
        router.push('/cadastro?plano=trial');
        return;
      }
      if (!res.ok) {
        setError(data.error || 'Não foi possível ativar o teste grátis.');
        return;
      }
      router.push('/app?teste=ativado');
      router.refresh();
    } catch {
      setError('Falha de comunicação ao ativar os 7 dias grátis.');
    } finally {
      setSubmitting(null);
    }
  }

  async function handleCopyTestLink(planId: string) {
    setError('');
    setTestLinkCopied(false);
    setSubmitting(`${planId}_copy`);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId, billingMode: 'checkout_pro' }),
      });
      const data = await res.json();
      if (!res.ok || !data.redirectUrl) {
        setError(data.error || 'Não foi possível gerar o link de teste.');
        return;
      }
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(data.redirectUrl);
        setTestLinkCopied(true);
      } else {
        window.prompt('Copie o link abaixo e abra em aba anônima:', data.redirectUrl);
      }
    } catch {
      setError('Falha ao gerar link de pagamento.');
    } finally {
      setSubmitting(null);
    }
  }

  useEffect(() => {
    if (!pixModal || pixModal.paid || pixModal.expired) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(
          `/api/billing/pix-status?subscriptionId=${encodeURIComponent(pixModal.subscriptionId)}`
        );
        if (!res.ok) return;
        const d = await res.json();
        if (cancelled) return;
        if (d.paid) {
          setPixModal((p) => (p ? { ...p, paid: true } : null));
          window.setTimeout(() => {
            router.push('/app?assinatura=ativada');
            router.refresh();
          }, 1200);
        } else if (d.expired) {
          setPixModal((p) => (p ? { ...p, expired: true } : null));
        }
      } catch {
        // segue tentando no próximo ciclo
      }
    };
    const timer = window.setInterval(poll, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [pixModal, router]);

  async function handleCheckPixNow() {
    if (!pixModal) return;
    setCheckingPix(true);
    try {
      const res = await fetch(
        `/api/billing/pix-status?subscriptionId=${encodeURIComponent(pixModal.subscriptionId)}`
      );
      if (!res.ok) return;
      const d = await res.json();
      if (d.paid) {
        setPixModal((p) => (p ? { ...p, paid: true } : null));
        window.setTimeout(() => {
          router.push('/app?assinatura=ativada');
          router.refresh();
        }, 1200);
      } else if (d.expired) {
        setPixModal((p) => (p ? { ...p, expired: true } : null));
      }
    } finally {
      setCheckingPix(false);
    }
  }

  async function handleSubscribe(planId: string, withOsAgenda: boolean) {
    setError('');
    const key = withOsAgenda ? `${planId}_os` : planId;
    setSubmitting(key);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId, billingMode, includeOsAgenda: withOsAgenda }),
      });
      const data = await res.json();
      if (res.status === 401) {
        router.push(`/cadastro?plano=${planId}`);
        return;
      }
      if (!res.ok) {
        setError(data.error || 'Erro ao iniciar assinatura.');
        return;
      }
      if (data.provider === 'mercadopago_pix' && data.qrCode) {
        setPixCopied(false);
        setPixModal({
          subscriptionId: data.subscriptionId,
          planName: data.planName,
          amountCents: data.amountCents,
          qrCode: data.qrCode,
          qrCodeBase64: data.qrCodeBase64 ?? null,
          expiresAt: data.expiresAt ?? null,
          paid: false,
        });
      } else if (data.provider === 'mercadopago' && data.redirectUrl) {
        window.location.href = data.redirectUrl;
      } else {
        router.push('/app?assinatura=ativada');
        router.refresh();
      }
    } catch {
      setError('Falha de comunicação ao iniciar pagamento.');
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <div className="min-h-dvh bg-[#f7f6f2]">
      <header className="bg-[#ffffff] border-b border-[#e4e1d8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <BrandLogo />
          <Link href="/app" className="text-sm font-medium text-[#525866] hover:text-[#14181f] inline-flex items-center gap-1.5">
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Voltar ao painel
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <div className="max-w-2xl mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mb-2">
            Escolha seu plano mensal
          </h1>
          <p className="text-sm sm:text-base text-[#525866]">
            {hasActivePaidPlan
              ? 'Seu plano está ativo. Você pode renovar ou fazer upgrade a qualquer momento via Mercado Pago, sem fidelidade.'
              : hasUsedTrial
              ? 'Assine ou reative seu plano mensal via Mercado Pago, sem fidelidade.'
              : 'Experimente por 7 dias grátis sem cartão ou assine direto via Mercado Pago, sem fidelidade.'}
          </p>
        </div>

        {/* Destaque dinâmico conforme status da assinatura */}
        {!loading && hasActivePaidPlan && currentSub && (
          <section className="mb-7 p-5 sm:p-6 rounded-xl bg-[#ecf6f2] border border-[#bdded3] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0f6e56]">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                Plano ativo
              </span>
              <h2 className="text-xl font-bold text-[#14181f]">
                Plano {currentSub.planName} ativo
              </h2>
              <p className="text-sm text-[#374151] max-w-2xl">
                Cota liberada de até <strong>{currentSub.monthlyLimit} notas/mês</strong>
                {currentSub.includeOsAgenda ? ' + Módulo OS e Agenda' : ''}, válido até{' '}
                <strong>{formatDateBR(currentSub.currentPeriodEnd)}</strong>. Você pode renovar ou mudar de plano abaixo quando desejar.
              </p>
            </div>
            <Link
              href="/app"
              className="btn-primary shrink-0 min-h-[48px] px-6 text-sm"
            >
              Ir para o painel
            </Link>
          </section>
        )}

        {!loading && !hasActivePaidPlan && hasActiveTrial && currentSub && (
          <section className="mb-7 p-5 sm:p-6 rounded-xl bg-[#ecf6f2] border border-[#bdded3] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0f6e56]">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                Período de teste em andamento
              </span>
              <h2 className="text-xl font-bold text-[#14181f]">
                {currentSub.trialDaysRemaining === 1
                  ? 'Resta 1 dia no seu teste grátis'
                  : `Restam ${currentSub.trialDaysRemaining ?? 0} dias no seu teste grátis`}
              </h2>
              <p className="text-sm text-[#374151] max-w-2xl">
                Cota atual de até <strong>{currentSub.monthlyLimit} notas</strong> até{' '}
                <strong>{formatDateBR(currentSub.currentPeriodEnd)}</strong>. Basta escolher um plano abaixo para assinar via Mercado Pago.
              </p>
            </div>
            <Link
              href="/app"
              className="btn-secondary shrink-0 min-h-[48px] px-6 text-sm"
            >
              Voltar ao painel
            </Link>
          </section>
        )}

        {!loading && !hasActivePaidPlan && !hasActiveTrial && hasUsedTrial && (
          <section className="mb-7 p-5 sm:p-6 rounded-xl bg-[#fef3f2] border border-[#f5ccc8] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#b42318]">
                <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                Assinatura inativa — Somente leitura
              </span>
              <h2 className="text-xl font-bold text-[#14181f]">
                Conta em modo Arquivo Fiscal
              </h2>
              <p className="text-sm text-[#374151] max-w-2xl">
                Seus XMLs e PDFs antigos continuam disponíveis para consulta e download no painel. Assine qualquer plano abaixo para reativar imediatamente a emissão e os cadastros.
              </p>
            </div>
            <Link
              href="/app"
              className="btn-secondary shrink-0 min-h-[48px] px-6 text-sm"
            >
              Baixar XMLs antigos
            </Link>
          </section>
        )}

        {!loading && !hasUsedTrial && (
          <section className="mb-7 p-5 sm:p-6 rounded-xl bg-[#ecf6f2] border border-[#bdded3] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0f6e56]">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                Opção recomendada para conhecer
              </span>
              <h2 className="text-xl font-bold text-[#14181f]">
                7 dias grátis — R$ 0,00
              </h2>
              <p className="text-sm text-[#374151] max-w-2xl">
                Emita até <strong>5 notas fiscais</strong> com autopreenchimento por CNPJ/CEP, acesso no celular, envio por WhatsApp e e-mail e XML arquivado. Sem pedir cartão de crédito.
              </p>
            </div>
            <button
              type="button"
              disabled={submitting !== null}
              onClick={handleStartTrial}
              className="btn-primary shrink-0 min-h-[48px] px-6 text-sm"
            >
              {submitting === 'trial' ? 'Ativando...' : 'Ativar 7 dias grátis'}
            </button>
          </section>
        )}

        {/* Compatibilidade da cidade com o Portal Nacional */}
        {!loading && (
          <section className="mb-6 card p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#14181f]">
                  Compatibilidade da cidade com o Portal Nacional
                </h2>
                <p className="text-xs text-[#6e7582]">
                  Confirme se seu município emite pelo Padrão Nacional da NFS-e antes de assinar.
                </p>
              </div>
              {activeCompany?.codIbge && (
                <button
                  type="button"
                  onClick={() => setShowOtherCityChecker((v) => !v)}
                  className="text-xs font-semibold text-[#0f6e56] hover:underline cursor-pointer"
                >
                  {showOtherCityChecker ? 'Ocultar busca' : 'Consultar outra cidade'}
                </button>
              )}
            </div>

            {activeCompany?.codIbge ? (
              <>
                <CityCompatibilityBadge
                  codIbge={activeCompany.codIbge}
                  cidade={activeCompany.cidade}
                  uf={activeCompany.uf}
                />
                {showOtherCityChecker && (
                  <div className="pt-2 border-t border-[#eeebe3]">
                    <CityCompatibilityChecker showCta={false} compact />
                  </div>
                )}
              </>
            ) : (
              <CityCompatibilityChecker showCta={false} compact />
            )}
          </section>
        )}

        {!mpConfigured && !loading && (
          <div className="mb-6 p-4 rounded-xl bg-[#fef6e7] border border-[#f3d9a8] text-sm text-[#7a4700] flex items-start gap-2.5">
            <Info className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <strong>Modo Sandbox ativo:</strong> a variável <code>MERCADOPAGO_ACCESS_TOKEN</code> ainda não foi preenchida. Ao clicar em assinar, o plano será ativado imediatamente em ambiente de teste para você validar todo o fluxo.
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="mb-6 p-4 rounded-xl bg-[#fef3f2] border border-[#f5ccc8] text-sm text-[#b42318]">
            {error}
          </div>
        )}

        <div className="mb-6 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#6e7582] mr-1">
            Forma de pagamento:
          </span>
          <button
            type="button"
            onClick={() => setBillingMode('pix')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold border cursor-pointer inline-flex items-center gap-1.5 ${
              billingMode === 'pix'
                ? 'bg-[#0f6e56] text-white border-[#0f6e56]'
                : 'bg-white text-[#525866] border-[#d5d0c5] hover:bg-[#f1efe8]'
            }`}
          >
            <QrCode className="w-4 h-4" aria-hidden="true" />
            Pix (QR Code na hora)
          </button>
          <button
            type="button"
            onClick={() => setBillingMode('checkout_pro')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold border cursor-pointer ${
              billingMode === 'checkout_pro'
                ? 'bg-[#0f6e56] text-white border-[#0f6e56]'
                : 'bg-white text-[#525866] border-[#d5d0c5] hover:bg-[#f1efe8]'
            }`}
          >
            Mercado Pago (Cartão / Boleto)
          </button>
          <button
            type="button"
            onClick={() => setBillingMode('recurring')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold border cursor-pointer ${
              billingMode === 'recurring'
                ? 'bg-[#0f6e56] text-white border-[#0f6e56]'
                : 'bg-white text-[#525866] border-[#d5d0c5] hover:bg-[#f1efe8]'
            }`}
          >
            Cartão recorrente automático
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-[#525866]">Carregando planos...</p>
        ) : (
          <div className="space-y-6">
            {plans
              .filter((p) => p.isTestOnly)
              .map((testPlan) => {
                const isCurrentTestPlan =
                  hasActivePaidPlan && currentSub?.planId === testPlan.id;
                return (
                <section
                  key={testPlan.id}
                  className="p-5 sm:p-6 rounded-xl bg-[#fef6e7] border border-[#e7c27d] flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#ffffff] text-[#9a5b00] border border-[#e7c27d]">
                        Exclusivo para testes (somente sua conta)
                      </span>
                      {isCurrentTestPlan && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3]">
                          Plano atual
                        </span>
                      )}
                    </div>
                    <h2 className="text-xl font-bold text-[#14181f]">
                      {testPlan.name} — {formatBRL(testPlan.priceCents / 100)}
                    </h2>
                    <p className="text-sm text-[#5f3d00]">
                      {testPlan.tagline} Libera até {testPlan.monthlyLimit} notas por 30 dias após aprovação do Mercado Pago.
                    </p>
                    <p className="text-xs text-[#7a4700] leading-relaxed">
                      <strong>Atenção:</strong> o Mercado Pago bloqueia pagar para a <strong>própria conta vendedora</strong> (botão &ldquo;Pagar&rdquo; desabilitado). Para testar o R$ 1,00, copie o link e abra em <strong>aba anônima</strong> usando Pix ou uma conta/cartão de outra pessoa.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={submitting !== null}
                      onClick={() => handleCopyTestLink(testPlan.id)}
                      className="btn-secondary min-h-[46px] px-4 text-sm border-[#d7b269] text-[#5f3d00]"
                    >
                      <Copy className="w-4 h-4" aria-hidden="true" />
                      {submitting === `${testPlan.id}_copy`
                        ? 'Gerando...'
                        : testLinkCopied
                        ? 'Link copiado!'
                        : 'Copiar link (aba anônima)'}
                    </button>
                    <button
                      type="button"
                      disabled={submitting !== null}
                      onClick={() => handleSubscribe(testPlan.id, true)}
                      className="btn-primary min-h-[46px] px-5 text-sm bg-[#9a5b00] hover:bg-[#7d4900]"
                    >
                      <CreditCard className="w-4 h-4" aria-hidden="true" />
                      {submitting === `${testPlan.id}_os`
                        ? 'Abrindo Mercado Pago...'
                        : isCurrentTestPlan
                        ? `Renovar ${testPlan.name}`
                        : 'Testar pagamento de R$ 1,00'}
                    </button>
                  </div>
                </section>
                );
              })}

            {/* 6 cards: 3 sem OS/Agenda + 3 com OS/Agenda */}
            {[false, true].map((withOsAgenda) => (
              <div
                key={withOsAgenda ? 'os' : 'base'}
                id={withOsAgenda ? 'planos-os-agenda' : 'planos-nfse'}
                className="space-y-4 scroll-mt-20"
              >
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 pb-2 ${
                    withOsAgenda
                      ? 'border-b-2 border-[#0f6e56]'
                      : 'border-b border-[#e4e1d8]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        withOsAgenda
                          ? 'bg-[#0f6e56] text-white'
                          : 'bg-[#f1efe8] text-[#14181f]'
                      }`}
                    >
                      {withOsAgenda ? (
                        <CalendarDays className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <FileText className="w-4 h-4" aria-hidden="true" />
                      )}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-[#14181f]">
                          {withOsAgenda
                            ? 'NFS-e + Ordens de Serviço e Agenda'
                            : 'Somente Emissor de NFS-e'}
                        </h2>
                        {withOsAgenda && (
                          <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3]">
                            Módulo integrado opcional
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#525866]">
                        {withOsAgenda
                          ? 'OS mobile, agenda por funcionário (ou sozinho), painel exclusivo da equipe, lembretes X dias antes, resumo diário e emissão da NFS-e em 1 clique.'
                          : 'Ideal se você precisa apenas emitir e enviar NFS-e pelo celular ou computador.'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid md:grid-cols-3 gap-5">
                  {plans
                    .filter((p) => !p.isTestOnly)
                    .map((plan) => {
                      const addonCents = withOsAgenda ? plan.osAgendaAddonCents ?? 0 : 0;
                      const totalPriceCents = plan.priceCents + addonCents;
                      const isCurrentPlan =
                        hasActivePaidPlan &&
                        currentSub?.planId === plan.id &&
                        Boolean(currentSub?.includeOsAgenda) === withOsAgenda;
                      const subKey = withOsAgenda ? `${plan.id}_os` : plan.id;
                      return (
                        <div
                          key={subKey}
                          className={`rounded-xl p-6 flex flex-col border ${
                            isCurrentPlan || (withOsAgenda && plan.recommended)
                              ? 'border-[#0f6e56] bg-[#f4fbf8] ring-2 ring-[#0f6e56]'
                              : withOsAgenda
                              ? 'border-[#bdded3] bg-[#fafdfb]'
                              : plan.recommended
                              ? 'border-[#0f6e56] bg-[#fafdfb] ring-1 ring-[#0f6e56]'
                              : 'border-[#e4e1d8] bg-[#ffffff]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <h3 className="text-lg font-bold">
                              {plan.name}
                              {withOsAgenda ? ' + OS e Agenda' : ''}
                            </h3>
                            {isCurrentPlan ? (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#0f6e56] text-white shrink-0">
                                Plano atual
                              </span>
                            ) : (
                              plan.recommended && (
                                <span
                                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                                    withOsAgenda
                                      ? 'bg-[#0f6e56] text-white'
                                      : 'bg-[#ecf6f2] text-[#0f6e56]'
                                  }`}
                                >
                                  {withOsAgenda ? 'Mais completo' : 'Recomendado'}
                                </span>
                              )
                            )}
                          </div>
                          <p className="text-xs text-[#525866] min-h-[36px] mb-4">{plan.tagline}</p>
                          <div className="mb-5">
                            <span className="text-3xl font-bold font-mono tabular">
                              {formatBRL(totalPriceCents / 100)}
                            </span>
                            <span className="text-xs text-[#6e7582]"> / mês</span>
                            <p className="text-xs font-semibold text-[#0f6e56] mt-1 font-mono tabular">
                              Até {plan.monthlyLimit} notas/mês{withOsAgenda ? ' + OS e Agenda' : ''}
                            </p>
                            {withOsAgenda && addonCents > 0 && (
                              <p className="text-[11px] text-[#6e7582] mt-0.5">
                                Base {formatBRL(plan.priceCents / 100)} + {formatBRL(addonCents / 100)} módulo opcional
                              </p>
                            )}
                          </div>
                          <ul className="space-y-2 text-sm text-[#374151] flex-1 mb-6">
                            {withOsAgenda && (
                              <li className="p-2.5 rounded-lg bg-[#ecf6f2] border border-[#cde0d8] space-y-1.5 mb-2">
                                <span className="block text-[11px] font-bold uppercase tracking-wider text-[#0f6e56]">
                                  Inclui módulo opcional:
                                </span>
                                {[
                                  'Ordens de Serviço (OS) mobile com dados fiscais prontos',
                                  'Agenda por funcionário (ou sozinho) com visão por período',
                                  'Painel exclusivo do funcionário (ativar/desativar)',
                                  'Lembretes X dias antes (e-mail auto + WhatsApp pronto)',
                                  'Resumo diário + emissão da NFS-e em 1 clique',
                                ].map((item) => (
                                  <span key={item} className="flex items-start gap-2 text-xs text-[#1f3b32] font-medium">
                                    <Check className="w-3.5 h-3.5 text-[#0f6e56] shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>{item}</span>
                                  </span>
                                ))}
                              </li>
                            )}
                            {plan.features.map((f) => (
                              <li key={f} className="flex items-start gap-2">
                                <Check className="w-4 h-4 text-[#0f6e56] shrink-0 mt-0.5" aria-hidden="true" />
                                <span>{f}</span>
                              </li>
                            ))}
                          </ul>
                          <button
                            type="button"
                            disabled={submitting !== null}
                            onClick={() => handleSubscribe(plan.id, withOsAgenda)}
                            className={
                              isCurrentPlan || plan.recommended
                                ? 'btn-primary w-full text-sm'
                                : 'btn-secondary w-full text-sm'
                            }
                          >
                            <CreditCard className="w-4 h-4" aria-hidden="true" />
                            {submitting === subKey
                              ? 'Processando...'
                              : isCurrentPlan
                              ? `Renovar ${plan.name}`
                              : `Assinar ${plan.name}${withOsAgenda ? ' + Agenda' : ''}`}
                          </button>
                        </div>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Modal Pix Transparente (QR Code + Copia e Cola + Confirmação automática) */}
      <NativeDialog
        open={Boolean(pixModal)}
        onClose={() => setPixModal(null)}
        title={
          pixModal?.paid
            ? 'Pagamento aprovado!'
            : `Pague com Pix — ${pixModal?.planName ?? ''}`
        }
        maxWidth="460px"
      >
        {pixModal && (
          pixModal.paid ? (
            <div className="py-6 text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#ecf6f2] border border-[#bdded3] flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-[#0f6e56]" aria-hidden="true" />
              </div>
              <p className="text-base font-bold text-[#0f6e56]">
                Assinatura {pixModal.planName} ativada automaticamente!
              </p>
              <p className="text-xs text-[#525866]">
                Liberando seu painel em instantes...
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="text-center">
                <p className="text-2xl font-bold font-mono tabular text-[#0f6e56]">
                  {formatBRL(pixModal.amountCents / 100)}
                </p>
                <p className="text-xs text-[#525866] mt-0.5">
                  Escaneie o QR Code no app do seu banco ou use o Pix Copia e Cola.
                </p>
              </div>

              {pixModal.qrCodeBase64 && (
                <div className="flex justify-center">
                  <div className="p-3 rounded-xl bg-white border border-[#e4e1d8]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`data:image/png;base64,${pixModal.qrCodeBase64}`}
                      alt="QR Code Pix para pagamento da assinatura"
                      className="w-52 h-52 block"
                    />
                  </div>
                </div>
              )}

              <div className="p-3 rounded-lg bg-[#faf9f5] border border-[#e4e1d8]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6e7582] mb-1">
                  Pix Copia e Cola
                </p>
                <p className="text-[11px] font-mono text-[#14181f] break-all max-h-20 overflow-y-auto select-all">
                  {pixModal.qrCode}
                </p>
              </div>

              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(pixModal.qrCode);
                    setPixCopied(true);
                    window.setTimeout(() => setPixCopied(false), 3000);
                  } catch {
                    window.prompt('Copie o código Pix abaixo:', pixModal.qrCode);
                  }
                }}
                className="btn-primary w-full text-sm"
              >
                {pixCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {pixCopied ? 'Código Pix copiado!' : 'Copiar código Pix'}
              </button>

              {pixModal.expired ? (
                <div className="p-3 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-xs text-[#b42318] text-center">
                  Este código Pix expirou. Feche esta janela e gere um novo Pix.
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#eeebe3] text-xs text-[#525866]">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 text-[#0f6e56] animate-spin" aria-hidden="true" />
                    Aguardando confirmação automática...
                  </span>
                  <button
                    type="button"
                    disabled={checkingPix}
                    onClick={handleCheckPixNow}
                    className="inline-flex items-center gap-1 font-semibold text-[#0f6e56] hover:underline cursor-pointer shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checkingPix ? 'animate-spin' : ''}`} />
                    Já paguei
                  </button>
                </div>
              )}
            </div>
          )
        )}
      </NativeDialog>

      <footer className="max-w-6xl mx-auto px-4 sm:px-6 py-8 mt-4 border-t border-[#e4e1d8] flex flex-wrap items-center justify-between gap-3 text-xs text-[#6e7582]">
        <FmsBrandBadge variant="compact" />
        <Link href="/privacidade" className="hover:text-[#14181f] underline">
          Política de Privacidade e LGPD
        </Link>
      </footer>
    </div>
  );
}
