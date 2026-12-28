import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { appointments, customers, staffMembers, platformSettings } from '@/db/schema';
import { getAuthContext, requireOsAgendaModule } from '@/lib/auth';
import { sendEmail } from '@/lib/notifications/email';
import {
  buildAppointmentReminderEmailHtml,
  buildAppointmentReminderEmailText,
  buildAppointmentReminderWhatsapp,
  buildCompanyAddressLine,
  formatBrDate,
} from '@/lib/notifications/agenda-messages';
import { buildWhatsappShareUrl } from '@/lib/notifications/whatsapp';
import { sendPlatformWhatsappMessage } from '@/lib/notifications/whatsapp-gateway';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const denied = requireOsAgendaModule(ctx);
  if (denied) return denied;

  const { id } = await context.params;
  const body = (await req.json().catch(() => ({}))) as {
    sendEmail?: boolean;
    sendWhatsappAuto?: boolean;
    markWhatsappSent?: boolean;
  };

  const db = await getDb();
  const [apt] = await db
    .select()
    .from(appointments)
    .where(and(eq(appointments.id, id), eq(appointments.companyId, ctx.activeCompany.id)))
    .limit(1);
  if (!apt) {
    return NextResponse.json({ error: 'Agendamento não encontrado.' }, { status: 404 });
  }

  const [[cust], staffRows, psetRows] = await Promise.all([
    db.select().from(customers).where(eq(customers.id, apt.customerId)).limit(1),
    apt.staffMemberId
      ? db.select().from(staffMembers).where(eq(staffMembers.id, apt.staffMemberId)).limit(1)
      : Promise.resolve([]),
    db.select().from(platformSettings).where(eq(platformSettings.id, 'default')).limit(1),
  ]);

  const companyName = ctx.activeCompany.nomeFantasia || ctx.activeCompany.razaoSocial;
  const pset = psetRows[0] ?? null;
  const payload = {
    empresaNome: companyName,
    empresaTelefone: ctx.activeCompany.whatsappPadrao || ctx.activeCompany.telefone,
    empresaEndereco: buildCompanyAddressLine(ctx.activeCompany),
    clienteNome: cust?.nome ?? 'Cliente',
    titulo: apt.titulo,
    descricaoServico: apt.descricaoServico,
    profissionalNome: staffRows[0]?.nome ?? null,
    inicioEm: apt.inicioEm,
    fimEm: apt.fimEm,
    localAtendimento: apt.localAtendimento,
    notaPersonalizada: ctx.activeCompany.agendaReminderCustomNote,
    senderName: pset?.notifySenderName || 'Selo NFS',
  };

  let emailSent = false;
  let emailError: string | null = null;
  const now = new Date();

  if (body.sendEmail) {
    if (!cust?.email) {
      emailError = 'Cliente sem e-mail cadastrado.';
    } else {
      try {
        await sendEmail({
          to: cust.email,
          replyTo: ctx.activeCompany.email || undefined,
          subject: `Lembrete: ${apt.titulo} em ${formatBrDate(apt.inicioEm)} — ${companyName}`,
          html: buildAppointmentReminderEmailHtml(payload),
          text: buildAppointmentReminderEmailText(payload),
          devHint: `Lembrete agenda ${apt.id} para ${cust.email}`,
        });
        await db
          .update(appointments)
          .set({ reminderEmailSentAt: now, updatedAt: now })
          .where(eq(appointments.id, apt.id));
        emailSent = true;
      } catch (err) {
        emailError = err instanceof Error ? err.message : 'Erro ao enviar e-mail.';
      }
    }
  }

  const whatsappMessage = buildAppointmentReminderWhatsapp(payload);
  let whatsappUrl = buildWhatsappShareUrl(cust?.telefoneWhatsapp, whatsappMessage);
  let whatsappAutoSent = false;
  let whatsappError: string | null = null;

  if (body.sendWhatsappAuto) {
    if (!cust?.telefoneWhatsapp) {
      whatsappError = 'Cliente sem telefone/WhatsApp cadastrado.';
    } else {
      const waRes = await sendPlatformWhatsappMessage({
        phone: cust.telefoneWhatsapp,
        message: whatsappMessage,
      });
      whatsappUrl = waRes.shareUrl;
      if (waRes.dispatched) {
        whatsappAutoSent = true;
        await db
          .update(appointments)
          .set({ reminderWhatsappSentAt: now, updatedAt: now })
          .where(eq(appointments.id, apt.id));
      } else {
        whatsappError = waRes.error || 'WhatsApp automático ainda não conectado no Admin.';
      }
    }
  } else if (body.markWhatsappSent) {
    await db
      .update(appointments)
      .set({ reminderWhatsappSentAt: now, updatedAt: now })
      .where(eq(appointments.id, apt.id));
  }

  return NextResponse.json({
    ok: true,
    emailSent,
    emailError,
    whatsappAutoSent,
    whatsappError,
    whatsappUrl,
    whatsappMessage,
    customerHasPhone: Boolean(cust?.telefoneWhatsapp),
    customerHasEmail: Boolean(cust?.email),
  });
}
