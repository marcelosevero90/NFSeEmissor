'use client';

import { Printer } from 'lucide-react';

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="btn-secondary min-h-[40px] text-sm"
    >
      <Printer className="w-4 h-4" aria-hidden="true" />
      Imprimir / PDF
    </button>
  );
}
