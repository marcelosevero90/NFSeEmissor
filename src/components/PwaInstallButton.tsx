'use client';

import { useEffect, useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { NativeDialog } from './NativeDialog';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function PwaInstallButton({ compact = false }: { compact?: boolean }) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [isStandalone, setIsStandalone] = useState(true);
  const [iosHelpOpen, setIosHelpOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const ios = /iphone|ipad|ipod/.test(ua);
    setIsIos(ios);

    if ('serviceWorker' in window.navigator) {
      window.navigator.serviceWorker.register('/sw.js').catch(() => {
        // Registro silencioso
      });
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (isStandalone) return null;
  if (!deferredPrompt && !isIos) return null;

  async function handleClick() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
      return;
    }
    if (isIos) {
      setIosHelpOpen(true);
    }
  }

  return (
    <>
      {compact ? (
        <button
          type="button"
          onClick={handleClick}
          aria-label="Instalar app no celular"
          title="Instalar app"
          className="shrink-0 p-1.5 rounded-md text-[#0f6e56] bg-[#ecf6f2] border border-[#bdded3] hover:bg-[#d8efe7]"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f6e56] hover:underline cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
          Instalar app
        </button>
      )}

      <NativeDialog
        open={iosHelpOpen}
        onClose={() => setIosHelpOpen(false)}
        title="Instalar Selo NFS no iPhone"
        maxWidth="400px"
      >
        <ol className="space-y-3 text-sm text-[#374151] list-decimal pl-5">
          <li>
            No Safari, toque no botão <strong>Compartilhar</strong> (quadrado com seta para cima na barra inferior).
          </li>
          <li>
            Role para baixo e toque em <strong>&ldquo;Adicionar à Tela de Início&rdquo;</strong>.
          </li>
        </ol>
        <p className="text-xs text-[#6e7582] mt-4">
          O Selo NFS aparecerá com ícone próprio e abrirá em tela cheia como aplicativo.
        </p>
      </NativeDialog>
    </>
  );
}
