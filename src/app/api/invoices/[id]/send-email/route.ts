import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { invoices } from '@/db/schema';
import { getAuthContext, logAudit, requireActiveSubscription } from '@/lib/auth';
import { formatBRL } from '@/lib/validators';
import { generateDanfsePdf } from '@/lib/fiscal/danfse-pdf';
import {
  sendEmail,
  buildInvoiceEmailHtml,
  buildInvoiceEmailText,
  type EmailAttachment,
} from '@/lib/notifications/email';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;

  const { id } = await context.params;
  const body = (await req.json().catch(() => ({}))) as { email?: string };

  const db = await getDb();
  const [inv] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, id), eq(invoices.companyId, ctx.activeCompany.id)))
    .limit(1);

  if (!inv) return NextResponse.json({ error: 'Nota não encontrada.' }, { status: 404 });

  const targetEmail = (body.email || inv.tomadorEmail || '').trim();
  if (!targetEmail) {
    return NextResponse.json({ error: 'Informe o e-mail de destino.' }, { status: 400 });
  }

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, '') ||
    req.headers.get('origin')?.replace(/\/$/, '') ||
    'http://localhost:3010';
  const publicUrl = `${baseUrl}/nf/${inv.publicToken}`;
  const numPad = String(inv.numero).padStart(6, '0');
  const xmlFileName = `NFSe_${numPad}_${inv.codigoVerificacao}.xml`;
  const attachments: EmailAttachment[] = [
    {
      filename: xmlFileName,
      content: inv.xmlContent,
      contentType: 'application/xml',
    },
  ];
  try {
    const pdfBytes = await generateDanfsePdf({
      invoice: inv,
      company: ctx.activeCompany,
    });
    attachments.unshift({
      filename: `DANFSE_NFSe_${numPad}.pdf`,
      content: Buffer.from(pdfBytes),
      contentType: 'application/pdf',
    });
  } catch (pdfErr) {
    console.error('Aviso: falha ao anexar PDF DANFSE no e-mail:', pdfErr);
  }

  const activePixPayload = inv.status !== 'cancelada' ? inv.pixPayload : null;
  const emailPayload = {
    tomadorNome: inv.tomadorNome,
    prestadorNome: ctx.activeCompany.nomeFantasia || ctx.activeCompany.razaoSocial,
    numero: inv.numero,
    valorFormatado: formatBRL(inv.valorServicos),
    valorLiquidoFormatado: formatBRL(inv.valorLiquido),
    discriminacao: inv.discriminacao,
    publicUrl,
    pixPayload: activePixPayload,
  };

  const emailRes = await sendEmail({
    to: targetEmail,
    replyTo: ctx.activeCompany.email || undefined,
    subject: `NFS-e nº ${inv.numero} — ${ctx.activeCompany.nomeFantasia || ctx.activeCompany.razaoSocial}`,
    html: buildInvoiceEmailHtml(emailPayload),
    text: buildInvoiceEmailText(emailPayload),
    attachments,
    devHint: publicUrl,
  });

  await db
    .update(invoices)
    .set({ emailEnviadoEm: new Date(), tomadorEmail: targetEmail })
    .where(eq(invoices.id, inv.id));

  await logAudit({
    companyId: ctx.activeCompany.id,
    userId: ctx.user.id,
    action: 'SEND_INVOICE_EMAIL',
    entity: 'invoice',
    entityId: inv.id,
    metadata: { to: targetEmail, provider: emailRes.provider },
  });

  return NextResponse.json({ ok: true, provider: emailRes.provider, sent: emailRes.sent });
}
