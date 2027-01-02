'use client';

import { useEffect, useState } from 'react';
import {
  Rocket,
  ArrowUpRight,
  SearchCheck,
  ImagePlus,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';

export const IMPULSO_VENDAS_URL = 'https://impulsovendas.fmssistemas.com.br/';
const DISMISS_STORAGE_KEY = 'selonfs_hide_impulsovendas_banner_v1';

export function ImpulsoVendasPromo({
  variant = 'banner',
}: {
  variant?: 'section' | 'banner';
}) {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (variant !== 'banner') return;
    try {
      if (window.localStorage.getItem(DISMISS_STORAGE_KEY) === '1') {
        setDismissed(true);
      }
    } catch {
      // ignora erro de acesso ao localStorage
    }
  }, [variant]);

  function handleDismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, '1');
    } catch {
      // ignora erro de acesso ao localStorage
    }
  }

  if (variant === 'section') {
    return (
      <section
        id="impulsovendas"
        className="border-t border-[#e4e1d8] bg-[#f4fbf8] py-14"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="rounded-2xl border border-[#bdded3] bg-white p-6 sm:p-8 shadow-2xs grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#ecf6f2] text-[#0f6e56] border border-[#bdded3]">
                <Rocket className="w-3.5 h-3.5" aria-hidden="true" />
                Potencialize suas vendas • FMS Sistemas
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#14181f]">
                Prospecção B2B + NFS-e: venda mais com o ImpulsoVendas
              </h2>
              <p className="text-sm sm:text-base text-[#525866] leading-relaxed">
                Enquanto o <strong>Selo NFS</strong> emite suas notas em segundos, o{' '}
                <strong>ImpulsoVendas Desktop</strong> (Windows) encontra empresas reais
                por cidade e segmento e dispara ofertas personalizadas no{' '}
                <strong>WhatsApp (QR Code)</strong> e <strong>E-mail (SMTP)</strong> — sem
                depender de servidores caros. Use os dois juntos para fechar mais clientes
                e faturar mais.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href={IMPULSO_VENDAS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary text-sm min-h-[46px] px-5"
                >
                  Conhecer ImpulsoVendas (7 dias grátis)
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </a>
                <span className="text-xs text-[#6e7582]">
                  impulsovendas.fmssistemas.com.br
                </span>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 gap-3 text-xs">
              {[
                {
                  icon: SearchCheck,
                  title: 'Busca B2B real',
                  sub: 'Encontre empresas por cidade e segmento.',
                },
                {
                  icon: ImagePlus,
                  title: 'Criativos 1080×1080',
                  sub: 'Cadastre produtos e gere artes prontas.',
                },
                {
                  icon: Send,
                  title: 'WhatsApp + E-mail',
                  sub: 'Envio personalizado com imagem e anti-ban.',
                },
                {
                  icon: ShieldCheck,
                  title: '7 dias grátis',
                  sub: 'Roda direto no seu PC Windows.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="p-4 rounded-xl bg-[#faf9f5] border border-[#e4e1d8]"
                  >
                    <Icon
                      className="w-4 h-4 text-[#0f6e56] mb-2"
                      aria-hidden="true"
                    />
                    <p className="font-bold text-[#14181f] text-sm">{item.title}</p>
                    <p className="text-[#525866] mt-1 leading-relaxed">{item.sub}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (dismissed) return null;

  return (
    <aside
      aria-label="Conheça o ImpulsoVendas"
      className="relative rounded-xl border border-[#bdded3] bg-[#f4fbf8] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Ocultar aviso do ImpulsoVendas"
        title="Ocultar"
        className="absolute top-2.5 right-2.5 p-1 rounded-md text-[#6e7582] hover:bg-[#e3f1eb] hover:text-[#14181f] cursor-pointer"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>

      <div className="flex items-start gap-3 pr-6 sm:pr-0">
        <span className="w-10 h-10 rounded-lg bg-[#0f6e56] text-white flex items-center justify-center shrink-0">
          <Rocket className="w-5 h-5" aria-hidden="true" />
        </span>
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm sm:text-base font-bold text-[#14181f]">
              Quer atrair mais clientes para emitir mais notas?
            </h2>
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white text-[#0f6e56] border border-[#bdded3]">
              7 dias grátis
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#374151] leading-relaxed">
            Use junto com o <strong>ImpulsoVendas Desktop</strong> (FMS Sistemas):
            prospecte empresas B2B por cidade e dispare ofertas com imagem no{' '}
            <strong>WhatsApp e E-mail</strong> direto do seu PC.
          </p>
        </div>
      </div>

      <a
        href={IMPULSO_VENDAS_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="btn-primary text-xs sm:text-sm min-h-[42px] px-4 shrink-0 whitespace-nowrap"
      >
        Conhecer ImpulsoVendas
        <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
      </a>
    </aside>
  );
}
