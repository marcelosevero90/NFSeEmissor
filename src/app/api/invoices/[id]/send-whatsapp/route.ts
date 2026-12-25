import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { invoices } from '@/db/schema';
import { getAuthContext, logAudit, requireActiveSubscription } from '@/lib/auth';
import {
  buildNfseWhatsappMessage,
  sendWhatsappInvoiceLink,
} from '@/lib/notifications/whatsapp';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;

  const { id } = await context.params;
  const body = (await req.json().catch(() => ({}))) as { phone?: string };

  const db = await getDb();
  const [inv] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, id), eq(invoices.companyId, ctx.activeCompany.id)))
    .limit(1);

  if (!inv) return NextResponse.json({ error: 'Nota não encontrada.' }, { status: 404 });

  const targetPhone = (body.phone || inv.tomadorWhatsapp || '').trim();
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, '') ||
    req.headers.get('origin')?.replace(/\/$/, '') ||
    'http://localhost:3010';
  const publicUrl = `${baseUrl}/nf/${inv.publicToken}`;

  const message = buildNfseWhatsappMessage({
    tomadorNome: inv.tomadorNome,
    prestadorNome: ctx.activeCompany.nomeFantasia || ctx.activeCompany.razaoSocial,
    numero: inv.numero,
    valor: inv.valorServicos,
    valorLiquido: inv.valorLiquido,
    publicUrl,
    pixPayload: inv.status !== 'cancelada' ? inv.pixPayload : null,
  });

  const waRes = await sendWhatsappInvoiceLink({
    phone: targetPhone,
    message,
  });

  await db
    .update(invoices)
    .set({ whatsappEnviadoEm: new Date() })
    .where(eq(invoices.id, inv.id));

  await logAudit({
    companyId: ctx.activeCompany.id,
    userId: ctx.user.id,
    action: 'SEND_INVOICE_WHATSAPP',
    entity: 'invoice',
    entityId: inv.id,
    metadata: { provider: waRes.provider, dispatched: waRes.dispatched },
  });

  return NextResponse.json({ ok: true, ...waRes });
}
