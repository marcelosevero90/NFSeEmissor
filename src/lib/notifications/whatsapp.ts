import { onlyDigits, formatBRL } from '../validators';

export type WhatsappProvider = 'link' | 'evolution' | 'zapi' | 'meta';

export function getWhatsappProvider(): WhatsappProvider {
  const env = (process.env.WHATSAPP_PROVIDER || 'link').toLowerCase();
  if (env === 'evolution' && process.env.EVOLUTION_API_URL && process.env.EVOLUTION_API_KEY && process.env.EVOLUTION_INSTANCE) {
    return 'evolution';
  }
  if (env === 'zapi' && process.env.ZAPI_INSTANCE_ID && process.env.ZAPI_TOKEN) {
    return 'zapi';
  }
  if (env === 'meta' && process.env.META_WA_PHONE_NUMBER_ID && process.env.META_WA_ACCESS_TOKEN) {
    return 'meta';
  }
  return 'link';
}

export function normalizeBrWhatsapp(rawPhone: string): string {
  const d = onlyDigits(rawPhone);
  if (!d) return '';
  if (d.startsWith('55') && d.length >= 12) return d;
  return `55${d}`;
}

export function buildNfseWhatsappMessage(input: {
  tomadorNome: string;
  prestadorNome: string;
  numero: number;
  valor: number;
  valorLiquido?: number;
  publicUrl: string;
  pixPayload?: string | null;
}): string {
  const lines = [
    `Olá, ${input.tomadorNome}!`,
    `Sua Nota Fiscal de Serviço (NFS-e nº ${input.numero}) emitida por *${input.prestadorNome}* já está disponível.`,
    `Valor: *${formatBRL(input.valor)}*`,
  ];
  if (input.pixPayload) {
    lines.push(
      ``,
      `Valor líquido para Pix: *${formatBRL(input.valorLiquido ?? input.valor)}*`,
      `Acesse a nota, PDF, XML e QR Code Pix pelo link:`,
      input.publicUrl,
      ``,
      `Pix Copia e Cola:`,
      input.pixPayload
    );
  } else {
    lines.push(``, `Acesse, imprima em PDF ou baixe o XML pelo link:`, input.publicUrl);
  }
  return lines.join('\n');
}

export function buildWhatsappShareUrl(phone: string | null | undefined, message: string): string {
  const normalized = normalizeBrWhatsapp(phone ?? '');
  const encoded = encodeURIComponent(message);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export async function sendWhatsappInvoiceLink(input: {
  phone: string;
  message: string;
}): Promise<{ dispatched: boolean; provider: WhatsappProvider; shareUrl: string }> {
  const provider = getWhatsappProvider();
  const normalized = normalizeBrWhatsapp(input.phone);
  const shareUrl = buildWhatsappShareUrl(normalized, input.message);

  if (!normalized || provider === 'link') {
    return { dispatched: false, provider: 'link', shareUrl };
  }

  if (provider === 'evolution') {
    const url = `${process.env.EVOLUTION_API_URL!.replace(/\/$/, '')}/message/sendText/${process.env.EVOLUTION_INSTANCE}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        apikey: process.env.EVOLUTION_API_KEY!,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        number: normalized,
        text: input.message,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      throw new Error(`Erro Evolution API: ${await res.text()}`);
    }
    return { dispatched: true, provider, shareUrl };
  }

  if (provider === 'zapi') {
    const url = `https://api.z-api.io/instances/${process.env.ZAPI_INSTANCE_ID}/token/${process.env.ZAPI_TOKEN}/send-text`;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.ZAPI_CLIENT_TOKEN) {
      headers['Client-Token'] = process.env.ZAPI_CLIENT_TOKEN;
    }
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        phone: normalized,
        message: input.message,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      throw new Error(`Erro Z-API: ${await res.text()}`);
    }
    return { dispatched: true, provider, shareUrl };
  }

  if (provider === 'meta') {
    const url = `https://graph.facebook.com/v21.0/${process.env.META_WA_PHONE_NUMBER_ID}/messages`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.META_WA_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: normalized,
        type: 'text',
        text: { preview_url: true, body: input.message },
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      throw new Error(`Erro WhatsApp Cloud API: ${await res.text()}`);
    }
    return { dispatched: true, provider, shareUrl };
  }

  return { dispatched: false, provider: 'link', shareUrl };
}
