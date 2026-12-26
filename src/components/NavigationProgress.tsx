'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';

const NAV_START_EVENT = 'selonfs:nav-start';
const NAV_END_EVENT = 'selonfs:nav-end';

export function notifyNavigationStart(label?: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(NAV_START_EVENT, { detail: { label } }));
}

export function notifyNavigationEnd() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(NAV_END_EVENT));
}

function getLabelForPath(pathname: string): string {
  if (pathname === '/app') return 'Abrindo Painel...';
  if (pathname.startsWith('/app/emitir')) return 'Abrindo Emitir NFS-e...';
  if (pathname.startsWith('/app/recorrentes')) return 'Abrindo Recorrentes...';
  if (pathname.startsWith('/app/clientes')) return 'Abrindo Clientes...';
  if (pathname.startsWith('/app/servicos')) return 'Abrindo Serviços...';
  if (pathname.startsWith('/app/empresas')) return 'Abrindo Empresas...';
  if (pathname.startsWith('/app/configuracoes')) return 'Abrindo Ajustes...';
  if (pathname.startsWith('/planos')) return 'Abrindo Planos...';
  if (pathname.startsWith('/admin')) return 'Abrindo Painel Admin...';
  if (pathname.startsWith('/login')) return 'Acessando...';
  if (pathname.startsWith('/cadastro')) return 'Iniciando cadastro...';
  if (pathname.startsWith('/nf/')) return 'Abrindo DANFSE...';
  if (pathname.startsWith('/contador/cadastro')) return 'Abrindo cadastro de contador...';
  if (pathname.startsWith('/contador/entrar')) return 'Acessando Portal do Contador...';
  if (pathname.startsWith('/contador')) return 'Abrindo Portal do Contador...';
  if (pathname.startsWith('/privacidade')) return 'Abrindo Privacidade...';
  return 'Acessando...';
}

export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [active, setActive] = useState(false);
  const [label, setLabel] = useState('Acessando...');
  const timerRef = useRef<number | null>(null);

  const clearSafetyTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const startNav = (nextLabel: string) => {
    setLabel(nextLabel);
    setActive(true);
    clearSafetyTimer();
    timerRef.current = window.setTimeout(() => {
      setActive(false);
    }, 15000);
  };

  const stopNav = () => {
    clearSafetyTimer();
    setActive(false);
  };

  // Encerra assim que a rota ou query string mudar
  useEffect(() => {
    stopNav();
  }, [pathname, searchParams]);

  useEffect(() => {
    const onCustomStart = (e: Event) => {
      const detail = (e as CustomEvent<{ label?: string }>).detail;
      startNav(detail?.label || 'Acessando...');
    };
    const onCustomEnd = () => stopNav();
    const onPopState = () => stopNav();

    const onDocumentClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.hasAttribute('download')) return;
      if (anchor.target && anchor.target !== '_self') return;

      const rawHref = anchor.getAttribute('href');
      if (!rawHref || rawHref.startsWith('#')) return;
      if (/^(mailto:|tel:|javascript:)/i.test(rawHref)) return;

      let nextUrl: URL;
      try {
        nextUrl = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (nextUrl.origin !== window.location.origin) return;
      if (nextUrl.pathname.startsWith('/api/')) return;

      const currentFull = `${window.location.pathname}${window.location.search}`;
      const nextFull = `${nextUrl.pathname}${nextUrl.search}`;
      if (currentFull === nextFull) return;

      startNav(getLabelForPath(nextUrl.pathname));
    };

    window.addEventListener(NAV_START_EVENT, onCustomStart);
    window.addEventListener(NAV_END_EVENT, onCustomEnd);
    window.addEventListener('popstate', onPopState);
    document.addEventListener('click', onDocumentClick, true);

    return () => {
      clearSafetyTimer();
      window.removeEventListener(NAV_START_EVENT, onCustomStart);
      window.removeEventListener(NAV_END_EVENT, onCustomEnd);
      window.removeEventListener('popstate', onPopState);
      document.removeEventListener('click', onDocumentClick, true);
    };
  }, []);

  if (!active) return null;

  return (
    <>
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 h-[3px] z-[90] overflow-hidden bg-[#d8efe7]"
      >
        <div className="nav-progress-bar h-full w-2/5 bg-[#0f6e56]" />
      </div>

      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="fixed inset-0 z-[80] bg-[#14181f]/18 backdrop-blur-[1.5px] flex items-center justify-center p-4 pointer-events-auto"
      >
        <div className="bg-white border border-[#e4e1d8] rounded-xl shadow-[0_16px_44px_rgba(20,24,31,0.16)] px-5 py-3.5 flex items-center gap-3 min-w-[230px]">
          <Loader2 className="w-5 h-5 text-[#0f6e56] animate-spin shrink-0" aria-hidden="true" />
          <div className="leading-tight">
            <p className="text-sm font-semibold text-[#14181f]">{label}</p>
            <p className="text-[11px] text-[#6e7582] mt-0.5">Carregando informações</p>
          </div>
        </div>
      </div>
    </>
  );
}
