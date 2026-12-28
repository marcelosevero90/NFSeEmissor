import { NextResponse } from 'next/server';
import { eq, and, gte, lte, ne, asc } from 'drizzle-orm';
import { getDb } from '@/db';
import { appointments, customers, staffMembers, companies } from '@/db/schema';
import { getAuthContext, requireOsAgendaModule } from '@/lib/auth';
import { sendEmail } from '@/lib/notifications/email';
import {
  getBrDateKey,
  getBrDayRangeUtc,
  formatBrDateKeyLabel,
  buildDailyDigestEmailHtml,
  buildDailyDigestWhatsapp,
} from '@/lib/notifications/agenda-messages';
import { buildWhatsappShareUrl } from '@/lib/notifications/whatsapp';
import { sendPlatformWhatsappMessage } from '@/lib/notifications/whatsapp-gateway';

export async function POST(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const denied = requireOsAgendaModule(ctx);
  if (denied) return denied;

  const body = (await req.json().catch(() => ({}))) as {
    date?: string;
    sendEmails?: boolean;
    sendWhatsappAuto?: boolean;
  };
  const dateKey =
    body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : getBrDateKey();
  const { start, end } = getBrDayRangeUtc(dateKey);
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, '') || 'https://selonfs-seven.vercel.app';

  const db = await getDb();
  const [aptRows, custRows, staffRows] = await Promise.all([
    db
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.companyId, ctx.activeCompany.id),
          gte(appointments.inicioEm, start),
          lte(appointments.inicioEm, end),
          ne(appointments.status, 'cancelado')
        )
      )
      .orderBy(asc(appointments.inicioEm)),
    db
      .select({
        id: customers.id,
        nome: customers.nome,
        telefoneWhatsapp: customers.telefoneWhatsapp,
      })
      .from(customers)
      .where(eq(customers.companyId, ctx.activeCompany.id)),
    db
      .select()
      .from(staffMembers)
      .where(and(eq(staffMembers.companyId, ctx.activeCompany.id), eq(staffMembers.ativo, true))),
  ]);

  const custMap = new Map(custRows.map((c) => [c.id, c]));
  const staffMap = new Map(staffRows.map((s) => [s.id, s]));
  const companyName = ctx.activeCompany.nomeFantasia || ctx.activeCompany.razaoSocial;

  const allItems = aptRows.map((a) => ({
    staffMemberId: a.staffMemberId,
    inicioEm: a.inicioEm,
    fimEm: a.fimEm,
    titulo: a.titulo,
    clienteNome: custMap.get(a.customerId)?.nome ?? 'Cliente',
    clienteTelefone: custMap.get(a.customerId)?.telefoneWhatsapp ?? null,
    profissionalNome: a.staffMemberId
      ? staffMap.get(a.staffMemberId)?.nome ?? 'Equipe'
      : 'Sem profissional',
    status: a.status,
  }));

  const ownerEmail = ctx.activeCompany.email || ctx.user.email;
  const ownerPhone = ctx.activeCompany.whatsappPadrao || ctx.activeCompany.telefone || '';
  const ownerWhatsappText = buildDailyDigestWhatsapp({
    empresaNome: companyName,
    destinatarioNome: ctx.user.name,
    dateKey,
    isOwnerSummary: true,
    items: allItems,
  });

  let emailsSent = 0;
  let whatsappSent = 0;
  if (body.sendEmails !== false && ownerEmail) {
    try {
      await sendEmail({
        to: ownerEmail,
        subject: `Agenda de hoje (${formatBrDateKeyLabel(dateKey)}) — ${companyName}`,
        html: buildDailyDigestEmailHtml({
          empresaNome: companyName,
          destinatarioNome: ctx.user.name,
          dateKey,
          isOwnerSummary: true,
          items: allItems,
          portalUrl: `${baseUrl}/app/agenda`,
        }),
        devHint: `Resumo diário dono ${dateKey}`,
      });
      emailsSent += 1;
    } catch {
      // ignora erro individual para seguir gerando links WhatsApp
    }
  }
  if (body.sendWhatsappAuto && ownerPhone) {
    const waRes = await sendPlatformWhatsappMessage({
      phone: ownerPhone,
      message: ownerWhatsappText,
    });
    if (waRes.dispatched) whatsappSent += 1;
  }

  const staffLinks: Array<{
    id: string;
    nome: string;
    email: string | null;
    telefoneWhatsapp: string | null;
    count: number;
    emailSent: boolean;
    whatsappAutoSent: boolean;
    whatsappUrl: string;
  }> = [];

  for (const s of staffRows) {
    const mine = allItems.filter((it) => it.staffMemberId === s.id);
    if (mine.length === 0) continue;

    let sent = false;
    if (body.sendEmails !== false && s.email && s.email.toLowerCase() !== ownerEmail.toLowerCase()) {
      try {
        await sendEmail({
          to: s.email,
          subject: `Sua agenda de hoje (${formatBrDateKeyLabel(dateKey)}) — ${companyName}`,
          html: buildDailyDigestEmailHtml({
            empresaNome: companyName,
            destinatarioNome: s.nome,
            dateKey,
            isOwnerSummary: false,
            items: mine,
            portalUrl: `${baseUrl}/equipe`,
          }),
          devHint: `Resumo diário funcionário ${s.nome}`,
        });
        sent = true;
        emailsSent += 1;
      } catch {
        sent = false;
      }
    }

    const msg = buildDailyDigestWhatsapp({
      empresaNome: companyName,
      destinatarioNome: s.nome,
      dateKey,
      isOwnerSummary: false,
      items: mine,
    });
    let waSent = false;
    if (body.sendWhatsappAuto && s.telefoneWhatsapp) {
      const waRes = await sendPlatformWhatsappMessage({
        phone: s.telefoneWhatsapp,
        message: msg,
      });
      if (waRes.dispatched) {
        waSent = true;
        whatsappSent += 1;
      }
    }
    staffLinks.push({
      id: s.id,
      nome: s.nome,
      email: s.email,
      telefoneWhatsapp: s.telefoneWhatsapp,
      count: mine.length,
      emailSent: sent,
      whatsappAutoSent: waSent,
      whatsappUrl: buildWhatsappShareUrl(s.telefoneWhatsapp, msg),
    });
  }

  if (body.sendEmails !== false || body.sendWhatsappAuto) {
    await db
      .update(companies)
      .set({ agendaLastDigestDate: dateKey })
      .where(eq(companies.id, ctx.activeCompany.id));
  }

  return NextResponse.json({
    ok: true,
    dateKey,
    totalAppointments: allItems.length,
    emailsSent,
    whatsappSent,
    owner: {
      nome: ctx.user.name,
      email: ownerEmail,
      telefoneWhatsapp: ownerPhone,
      whatsappUrl: buildWhatsappShareUrl(ownerPhone, ownerWhatsappText),
    },
    staff: staffLinks,
  });
}
