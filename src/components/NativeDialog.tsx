'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface NativeDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}

export function NativeDialog({
  open,
  onClose,
  title,
  children,
  maxWidth,
}: NativeDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = `dlg-title-${title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 18)}`;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback para light-dismiss em navegadores sem suporte nativo a closedby="any"
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && outside(e)) {
        dialog.close();
      }
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={() => {
        if (ref.current) ref.current.returnValue = '';
        onClose();
      }}
      style={maxWidth ? { width: `min(${maxWidth}, calc(100vw - 2rem))` } : undefined}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-[#e4e1d8]">
        <h2 id={titleId} className="text-base font-bold text-[#14181f]">
          {title}
        </h2>
        <button
          type="button"
          onClick={() => ref.current?.close()}
          aria-label="Fechar janela"
          className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#525866] hover:bg-[#f1efe8] hover:text-[#14181f] cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}
