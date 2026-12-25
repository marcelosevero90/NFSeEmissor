'use client';

import { useState } from 'react';
import { Copy, Check, QrCode } from 'lucide-react';
import { formatBRL } from '@/lib/validators';

export function PixPaymentCard(props: {
  qrDataUrl: string;
  brCode: string;
  valorLiquido: number;
  titular: string;
  chave: string | null;
  numero: number;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(props.brCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 3000);
    } catch {
      window.prompt('Copie o código Pix abaixo:', props.brCode);
    }
  }

  return (
    <section
      aria-label="Pagamento via Pix"
      className="p-5 rounded-xl bg-[#ecf6f2] border border-[#bdded3] space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-5">
        <div className="bg-white p-2.5 rounded-xl border border-[#bdded3] shrink-0 self-center sm:self-start">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={props.qrDataUrl}
            alt={`QR Code Pix para pagamento da NFS-e número ${props.numero}`}
            width={176}
            height={176}
            className="w-44 h-44 block"
          />
        </div>

        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0f6e56]">
            <QrCode className="w-4 h-4" aria-hidden="true" />
            Pagar esta NFS-e via Pix
          </div>
          <p className="text-2xl font-bold font-mono tabular text-[#0f6e56]">
            {formatBRL(props.valorLiquido)}
          </p>
          <p className="text-xs text-[#374151] leading-relaxed">
            Favorecido: <strong>{props.titular}</strong>
            {props.chave ? (
              <>
                <br />
                Chave Pix: <span className="font-mono break-all">{props.chave}</span>
              </>
            ) : null}
            <br />
            Escaneie o QR Code no aplicativo do seu banco ou use o botão abaixo (Pix Copia e Cola).
          </p>

          <button
            type="button"
            onClick={handleCopy}
            className="btn-primary min-h-[42px] text-sm no-print"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                Código Pix copiado!
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" aria-hidden="true" />
                Copiar código Pix
              </>
            )}
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#d5d0c5] rounded-lg p-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6e7582] mb-1">
          Pix Copia e Cola (padrão Banco Central)
        </p>
        <p className="text-[11px] font-mono text-[#14181f] break-all leading-relaxed select-all">
          {props.brCode}
        </p>
      </div>
    </section>
  );
}
