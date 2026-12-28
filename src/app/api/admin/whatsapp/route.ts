import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSuperAdmin } from '@/lib/auth';
import {
  getPlatformWhatsappStatus,
  fetchPlatformWhatsappQrCode,
  disconnectPlatformWhatsapp,
  sendPlatformWhatsappMessage,
  getPlatformWaConfig,
} from '@/lib/notifications/whatsapp-gateway';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito ao administrador.' }, { status: 403 });
  }
  const status = await getPlatformWhatsappStatus();
  return NextResponse.json(status);
}

const actionSchema = z.object({
  action: z.enum(['qrcode', 'disconnect', 'test']),
  testPhone: z.string().trim().optional(),
});

export async function POST(req: Request) {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito ao administrador.' }, { status: 403 });
  }

  const body = await req.json();
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 });
  }

  try {
    if (parsed.data.action === 'qrcode') {
      const qr = await fetchPlatformWhatsappQrCode();
      return NextResponse.json({ ok: true, ...qr });
    }

    if (parsed.data.action === 'disconnect') {
      await disconnectPlatformWhatsapp();
      return NextResponse.json({ ok: true, connected: false });
    }

    // test
    const cfg = await getPlatformWaConfig();
    const target = parsed.data.testPhone?.trim() || cfg.notifyWhatsappNumber || '';
    if (!target) {
      return NextResponse.json(
        { error: 'Informe um número de telefone para receber a mensagem de teste.' },
        { status: 400 }
      );
    }
    const res = await sendPlatformWhatsappMessage({
      phone: target,
      message: `*Selo NFS — Teste de disparo automático*\n\nSeu WhatsApp central está conectado e pronto para enviar lembretes e resumos diários de agenda automaticamente!`,
    });
    if (!res.dispatched) {
      return NextResponse.json(
        { error: res.error || 'Gateway não conectado. Verifique as credenciais e leia o QR Code.' },
        { status: 400 }
      );
    }
    return NextResponse.json({ ok: true, dispatched: true, provider: res.provider });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao comunicar com o gateway WhatsApp.' },
      { status: 500 }
    );
  }
}
