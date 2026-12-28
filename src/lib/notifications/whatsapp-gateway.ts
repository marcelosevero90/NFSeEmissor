import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { platformSettings } from '@/db/schema';
import { decryptSecret } from '../crypto';
import { normalizeBrWhatsapp, buildWhatsappShareUrl } from './whatsapp';

export type PlatformWaProvider = 'link' | 'evolution' | 'zapi';

export interface PlatformWaConfig {
  provider: PlatformWaProvider;
  apiUrl: string;
  instance: string;
  token: string;
  clientToken: string;
  notifyWhatsappNumber: string | null;
  notifySenderName: string;
  connected: boolean;
  connectedAt: Date | null;
}

function safeDecrypt(enc: string | null | undefined): string {
  if (!enc) return '';
  try {
    return decryptSecret(enc);
  } catch {
    return '';
  }
}

export async function getPlatformWaConfig(): Promise<PlatformWaConfig> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, 'default'))
    .limit(1);

  if (!row) {
    return {
      provider: 'link',
      apiUrl: '',
      instance: '',
      token: '',
      clientToken: '',
      notifyWhatsappNumber: null,
      notifySenderName: 'Selo NFS Notificações',
      connected: false,
      connectedAt: null,
    };
  }

  const prov: PlatformWaProvider =
    row.whatsappProvider === 'evolution'
      ? 'evolution'
      : row.whatsappProvider === 'zapi'
      ? 'zapi'
      : 'link';

  return {
    provider: prov,
    apiUrl: (row.whatsappApiUrl ?? '').trim().replace(/\/$/, ''),
    instance: (row.whatsappInstance ?? '').trim(),
    token: safeDecrypt(row.whatsappTokenEnc).trim(),
    clientToken: safeDecrypt(row.whatsappClientTokenEnc).trim(),
    notifyWhatsappNumber: row.notifyWhatsappNumber,
    notifySenderName: row.notifySenderName || 'Selo NFS Notificações',
    connected: Boolean(row.whatsappConnected),
    connectedAt: row.whatsappConnectedAt ?? null,
  };
}

export function isPlatformWaConfigured(cfg: PlatformWaConfig): boolean {
  if (cfg.provider === 'evolution') {
    return Boolean(cfg.apiUrl && cfg.instance && cfg.token);
  }
  if (cfg.provider === 'zapi') {
    return Boolean(cfg.instance && cfg.token);
  }
  return false;
}

export async function getPlatformWhatsappStatus(): Promise<{
  provider: PlatformWaProvider;
  configured: boolean;
  connected: boolean;
  state: string;
  phoneNumber: string | null;
  senderName: string;
  connectedAt: string | null;
  error?: string;
}> {
  const cfg = await getPlatformWaConfig();
  if (!isPlatformWaConfigured(cfg)) {
    return {
      provider: cfg.provider,
      configured: false,
      connected: false,
      state: cfg.provider === 'link' ? 'manual' : 'not_configured',
      phoneNumber: cfg.notifyWhatsappNumber,
      senderName: cfg.notifySenderName,
      connectedAt: null,
    };
  }

  try {
    let connected = false;
    let state = 'close';

    if (cfg.provider === 'evolution') {
      const res = await fetch(
        `${cfg.apiUrl}/instance/connectionState/${encodeURIComponent(cfg.instance)}`,
        {
          headers: { apikey: cfg.token },
          signal: AbortSignal.timeout(10000),
          cache: 'no-store',
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          instance?: { state?: string };
          state?: string;
        };
        state = String(data.instance?.state || data.state || 'close').toLowerCase();
        connected = state === 'open' || state === 'connected';
      } else {
        state = `http_${res.status}`;
      }
    } else if (cfg.provider === 'zapi') {
      const headers: Record<string, string> = {};
      if (cfg.clientToken) headers['Client-Token'] = cfg.clientToken;
      const res = await fetch(
        `https://api.z-api.io/instances/${encodeURIComponent(cfg.instance)}/token/${encodeURIComponent(cfg.token)}/status`,
        { headers, signal: AbortSignal.timeout(10000), cache: 'no-store' }
      );
      if (res.ok) {
        const data = (await res.json()) as { connected?: boolean; smartphoneConnected?: boolean };
        connected = Boolean(data.connected);
        state = connected ? 'open' : 'disconnected';
      } else {
        state = `http_${res.status}`;
      }
    }

    const db = await getDb();
    await db
      .update(platformSettings)
      .set({
        whatsappConnected: connected,
        whatsappConnectedAt: connected ? cfg.connectedAt ?? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(platformSettings.id, 'default'));

    return {
      provider: cfg.provider,
      configured: true,
      connected,
      state,
      phoneNumber: cfg.notifyWhatsappNumber,
      senderName: cfg.notifySenderName,
      connectedAt: connected ? (cfg.connectedAt ?? new Date()).toISOString() : null,
    };
  } catch (err) {
    return {
      provider: cfg.provider,
      configured: true,
      connected: cfg.connected,
      state: 'error',
      phoneNumber: cfg.notifyWhatsappNumber,
      senderName: cfg.notifySenderName,
      connectedAt: cfg.connectedAt ? cfg.connectedAt.toISOString() : null,
      error: err instanceof Error ? err.message : 'Falha ao consultar gateway WhatsApp.',
    };
  }
}

export async function fetchPlatformWhatsappQrCode(): Promise<{
  connected: boolean;
  qrCodeBase64: string | null;
  pairingCode: string | null;
  message: string;
}> {
  const cfg = await getPlatformWaConfig();
  if (!isPlatformWaConfigured(cfg)) {
    throw new Error(
      'Configure e salve primeiro o provedor (Evolution API ou Z-API), URL/Instância e Token.'
    );
  }

  if (cfg.provider === 'evolution') {
    let res = await fetch(
      `${cfg.apiUrl}/instance/connect/${encodeURIComponent(cfg.instance)}`,
      {
        headers: { apikey: cfg.token },
        signal: AbortSignal.timeout(15000),
        cache: 'no-store',
      }
    );

    // Se a instância ainda não existe na Evolution API, tenta criar com qrcode=true
    if (res.status === 404) {
      const createRes = await fetch(`${cfg.apiUrl}/instance/create`, {
        method: 'POST',
        headers: {
          apikey: cfg.token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          instanceName: cfg.instance,
          qrcode: true,
          integration: 'WHATSAPP-BAILEYS',
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!createRes.ok) {
        throw new Error(`Não foi possível criar a instância na Evolution API: ${await createRes.text()}`);
      }
      const createdData = (await createRes.json()) as {
        qrcode?: { base64?: string; pairingCode?: string };
        base64?: string;
        pairingCode?: string;
      };
      const qr = createdData.qrcode?.base64 || createdData.base64 || null;
      if (qr) {
        return {
          connected: false,
          qrCodeBase64: qr.startsWith('data:image') ? qr : `data:image/png;base64,${qr}`,
          pairingCode: createdData.qrcode?.pairingCode || createdData.pairingCode || null,
          message: 'Escaneie o QR Code com o WhatsApp que fará os disparos diários.',
        };
      }
      res = await fetch(
        `${cfg.apiUrl}/instance/connect/${encodeURIComponent(cfg.instance)}`,
        {
          headers: { apikey: cfg.token },
          signal: AbortSignal.timeout(15000),
          cache: 'no-store',
        }
      );
    }

    if (!res.ok) {
      throw new Error(`Erro ao obter QR Code da Evolution API (HTTP ${res.status}): ${await res.text()}`);
    }

    const data = (await res.json()) as {
      base64?: string;
      pairingCode?: string;
      instance?: { state?: string };
    };
    if (data.instance?.state === 'open') {
      return {
        connected: true,
        qrCodeBase64: null,
        pairingCode: null,
        message: 'WhatsApp já está conectado e pronto para envios automáticos!',
      };
    }
    const rawB64 = data.base64 || null;
    return {
      connected: false,
      qrCodeBase64: rawB64
        ? rawB64.startsWith('data:image')
          ? rawB64
          : `data:image/png;base64,${rawB64}`
        : null,
      pairingCode: data.pairingCode || null,
      message: rawB64
        ? 'Abra o WhatsApp no celular → Aparelhos conectados → Conectar aparelho e leia o QR Code.'
        : 'Aguardando geração do QR Code pelo servidor...',
    };
  }

  // Z-API
  const headers: Record<string, string> = {};
  if (cfg.clientToken) headers['Client-Token'] = cfg.clientToken;
  const res = await fetch(
    `https://api.z-api.io/instances/${encodeURIComponent(cfg.instance)}/token/${encodeURIComponent(cfg.token)}/qr-code/image`,
    { headers, signal: AbortSignal.timeout(15000), cache: 'no-store' }
  );
  if (!res.ok) {
    throw new Error(`Erro ao obter QR Code da Z-API (HTTP ${res.status}): ${await res.text()}`);
  }
  const data = (await res.json()) as { value?: string; connected?: boolean };
  if (data.connected) {
    return {
      connected: true,
      qrCodeBase64: null,
      pairingCode: null,
      message: 'WhatsApp já está conectado via Z-API!',
    };
  }
  const raw = data.value || null;
  return {
    connected: false,
    qrCodeBase64: raw
      ? raw.startsWith('data:image')
        ? raw
        : `data:image/png;base64,${raw}`
      : null,
    pairingCode: null,
    message: raw
      ? 'Abra o WhatsApp no celular → Aparelhos conectados → Conectar aparelho e leia o QR Code.'
      : 'QR Code não retornado pela Z-API. Verifique se a instância está ativa.',
  };
}

export async function disconnectPlatformWhatsapp(): Promise<void> {
  const cfg = await getPlatformWaConfig();
  if (isPlatformWaConfigured(cfg)) {
    try {
      if (cfg.provider === 'evolution') {
        await fetch(
          `${cfg.apiUrl}/instance/logout/${encodeURIComponent(cfg.instance)}`,
          {
            method: 'DELETE',
            headers: { apikey: cfg.token },
            signal: AbortSignal.timeout(10000),
          }
        );
      } else if (cfg.provider === 'zapi') {
        const headers: Record<string, string> = {};
        if (cfg.clientToken) headers['Client-Token'] = cfg.clientToken;
        await fetch(
          `https://api.z-api.io/instances/${encodeURIComponent(cfg.instance)}/token/${encodeURIComponent(cfg.token)}/disconnect`,
          { headers, signal: AbortSignal.timeout(10000) }
        );
      }
    } catch {
      // mesmo se o remoto já estiver desconectado, limpamos o flag local
    }
  }
  const db = await getDb();
  await db
    .update(platformSettings)
    .set({ whatsappConnected: false, whatsappConnectedAt: null, updatedAt: new Date() })
    .where(eq(platformSettings.id, 'default'));
}

export async function sendPlatformWhatsappMessage(input: {
  phone: string;
  message: string;
}): Promise<{ dispatched: boolean; provider: PlatformWaProvider; shareUrl: string; error?: string }> {
  const normalized = normalizeBrWhatsapp(input.phone);
  const shareUrl = buildWhatsappShareUrl(normalized, input.message);
  if (!normalized) {
    return { dispatched: false, provider: 'link', shareUrl, error: 'Telefone não informado.' };
  }

  const cfg = await getPlatformWaConfig();
  if (!isPlatformWaConfigured(cfg)) {
    return { dispatched: false, provider: 'link', shareUrl };
  }

  try {
    if (cfg.provider === 'evolution') {
      const res = await fetch(
        `${cfg.apiUrl}/message/sendText/${encodeURIComponent(cfg.instance)}`,
        {
          method: 'POST',
          headers: {
            apikey: cfg.token,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            number: normalized,
            text: input.message,
          }),
          signal: AbortSignal.timeout(12000),
        }
      );
      if (!res.ok) {
        return {
          dispatched: false,
          provider: 'evolution',
          shareUrl,
          error: `Evolution API HTTP ${res.status}`,
        };
      }
      return { dispatched: true, provider: 'evolution', shareUrl };
    }

    if (cfg.provider === 'zapi') {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (cfg.clientToken) headers['Client-Token'] = cfg.clientToken;
      const res = await fetch(
        `https://api.z-api.io/instances/${encodeURIComponent(cfg.instance)}/token/${encodeURIComponent(cfg.token)}/send-text`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            phone: normalized,
            message: input.message,
          }),
          signal: AbortSignal.timeout(12000),
        }
      );
      if (!res.ok) {
        return {
          dispatched: false,
          provider: 'zapi',
          shareUrl,
          error: `Z-API HTTP ${res.status}`,
        };
      }
      return { dispatched: true, provider: 'zapi', shareUrl };
    }
  } catch (err) {
    return {
      dispatched: false,
      provider: cfg.provider,
      shareUrl,
      error: err instanceof Error ? err.message : 'Erro de rede no WhatsApp gateway.',
    };
  }

  return { dispatched: false, provider: 'link', shareUrl };
}
