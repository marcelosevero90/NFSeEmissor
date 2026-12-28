import { NextResponse } from 'next/server';
import { eq, and, gte, lte, ne, isNull, asc, desc } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import {
  appointments,
  companies,
  companyMembers,
  customers,
  platformSettings,
  staffMembers,
  subscriptions,
  users,
  whatsappDispatchLogs,
} from '@/db/schema';
import { requireSuperAdmin } from '@/lib/auth';
import {
  addDaysBrDateKey,
  buildAppointmentReminderWhatsapp,
  buildCompanyAddressLine,
  buildDailyDigestWhatsapp,
  getBrDateKey,
  getBrDayRangeUtc,
} from '@/lib/notifications/agenda-messages';
import { normalizeBrWhatsapp } from '@/lib/notifications/whatsapp';

export const dynamic = 'force-dynamic';

async function authorizeQueueRequest(req: Request): Promise<boolean> {
  const secret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get('authorization');
  if (secret && authHeader === `Bearer ${secret}`) return true;
  const admin = await requireSuperAdmin().catch(() => null);
  return Boolean(admin);
}

export interface WhatsappQueueItem {
  jobKey: string;
  kind: 'appointment_reminder' | 'daily_digest_owner' | 'daily_digest_staff';
  companyId: string;
  companyName: string;
  appointmentId: string | null;
  recipientName: string;
  phone: string; // Ex: "5549999999999"
  message: string;
  scheduledFor: string | null;
}

export async function GET(req: Request) {
  if (!(await authorizeQueueRequest(req))) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const db = await getDb();
  const now = new Date();
  const todayKey = getBrDateKey(now);
  const { start: todayStart, end: todayEnd } = getBrDayRangeUtc(todayKey);
  const maxKey = addDaysBrDateKey(30, now);
  const { end: maxWindowEnd } = getBrDayRangeUtc(maxKey);

  const [
    psetRows,
    activeCompanies,
    allSubs,
    allLogs,
    upcomingApts,
    allCustomers,
    allStaff,
    ownerMembers,
  ] = await Promise.all([
    db.select().from(platformSettings).where(eq(platformSettings.id, 'default')).limit(1),
    db.select().from(companies).where(isNull(companies.blockedAt)),
    db.select().from(subscriptions).orderBy(desc(subscriptions.createdAt)),
    db.select({ jobKey: whatsappDispatchLogs.jobKey }).from(whatsappDispatchLogs),
    db
      .select()
      .from(appointments)
      .where(
        and(
          gte(appointments.inicioEm, todayStart),
          lte(appointments.inicioEm, maxWindowEnd),
          ne(appointments.status, 'cancelado')
        )
      )
      .orderBy(asc(appointments.inicioEm)),
    db.select().from(customers),
    db.select().from(staffMembers),
    db
      .select({
        companyId: companyMembers.companyId,
        name: users.name,
        email: users.email,
      })
      .from(companyMembers)
      .innerJoin(users, eq(companyMembers.userId, users.id))
      .where(eq(companyMembers.role, 'owner')),
  ]);

  const senderName = psetRows[0]?.notifySenderName || 'Selo NFS';
  const sentJobKeys = new Set(allLogs.map((l) => l.jobKey));
  const custMap = new Map(allCustomers.map((c) => [c.id, c]));
  const staffMap = new Map(allStaff.map((s) => [s.id, s]));
  const ownerByCompany = new Map<string, { name: string; email: string }>();
  for (const m of ownerMembers) {
    if (!ownerByCompany.has(m.companyId)) {
      ownerByCompany.set(m.companyId, { name: m.name, email: m.email });
    }
  }

  // Apenas empresas com assinatura ativa/trial que tenha módulo OS + Agenda liberado
  const nowMs = now.getTime();
  const eligibleCompanyIds = new Set<string>();
  const subsByCompany = new Map<string, Array<(typeof allSubs)[number]>>();
  for (const s of allSubs) {
    const arr = subsByCompany.get(s.companyId) ?? [];
    arr.push(s);
    subsByCompany.set(s.companyId, arr);
  }
  for (const c of activeCompanies) {
    const cSubs = subsByCompany.get(c.id) ?? [];
    const ok = cSubs.some(
      (s) =>
        (s.status === 'active' || s.status === 'trial') &&
        new Date(s.currentPeriodEnd).getTime() > nowMs &&
        (s.includeOsAgenda || s.status === 'trial')
    );
    if (ok) eligibleCompanyIds.add(c.id);
  }

  const items: WhatsappQueueItem[] = [];

  for (const company of activeCompanies) {
    if (!eligibleCompanyIds.has(company.id)) continue;

    const companyName = company.nomeFantasia || company.razaoSocial;
    const companyAddr = buildCompanyAddressLine(company);
    const companyApts = upcomingApts.filter((a) => a.companyId === company.id);

    // 1. Lembretes de clientes ("X dias antes")
    if (company.agendaReminderEnabled && company.agendaReminderSendWhatsapp) {
      const targetKey = addDaysBrDateKey(company.agendaReminderDaysBefore, now);
      const { end: windowEnd } = getBrDayRangeUtc(targetKey);

      for (const apt of companyApts) {
        if (apt.status === 'concluido' || apt.status === 'nao_compareceu') continue;
        if (apt.reminderWhatsappSentAt) continue;
        const startMs = new Date(apt.inicioEm).getTime();
        if (startMs > windowEnd.getTime()) continue;

        const jobKey = `rem:${apt.id}`;
        if (sentJobKeys.has(jobKey)) continue;

        const cust = custMap.get(apt.customerId);
        const normalizedPhone = normalizeBrWhatsapp(cust?.telefoneWhatsapp ?? '');
        if (!normalizedPhone) continue;

        const staff = apt.staffMemberId ? staffMap.get(apt.staffMemberId) : null;
        const message = buildAppointmentReminderWhatsapp({
          empresaNome: companyName,
          empresaTelefone: company.whatsappPadrao || company.telefone,
          empresaEndereco: companyAddr,
          clienteNome: cust?.nome ?? 'Cliente',
          titulo: apt.titulo,
          descricaoServico: apt.descricaoServico,
          profissionalNome: staff?.nome ?? null,
          inicioEm: apt.inicioEm,
          fimEm: apt.fimEm,
          localAtendimento: apt.localAtendimento,
          notaPersonalizada: company.agendaReminderCustomNote,
          senderName,
        });

        items.push({
          jobKey,
          kind: 'appointment_reminder',
          companyId: company.id,
          companyName,
          appointmentId: apt.id,
          recipientName: cust?.nome ?? 'Cliente',
          phone: normalizedPhone,
          message,
          scheduledFor: apt.inicioEm.toISOString(),
        });
      }
    }

    // 2 e 3. Resumo diário da agenda (dono + cada funcionário ativo)
    if (company.agendaDailyDigestEnabled && company.agendaDailyDigestWhatsapp) {
      const todayApts = companyApts.filter((a) => {
        const ms = new Date(a.inicioEm).getTime();
        return ms >= todayStart.getTime() && ms <= todayEnd.getTime();
      });

      if (todayApts.length > 0) {
        const companyStaff = allStaff.filter((s) => s.companyId === company.id && s.ativo);
        const digestItems = todayApts.map((a) => ({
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

        const ownerName = ownerByCompany.get(company.id)?.name || companyName;
        const ownerPhone = normalizeBrWhatsapp(company.whatsappPadrao || company.telefone || '');
        const ownerJobKey = `dig_owner:${company.id}:${todayKey}`;

        if (ownerPhone && !sentJobKeys.has(ownerJobKey)) {
          items.push({
            jobKey: ownerJobKey,
            kind: 'daily_digest_owner',
            companyId: company.id,
            companyName,
            appointmentId: null,
            recipientName: `${ownerName} (Dono)`,
            phone: ownerPhone,
            message: buildDailyDigestWhatsapp({
              empresaNome: companyName,
              destinatarioNome: ownerName,
              dateKey: todayKey,
              isOwnerSummary: true,
              items: digestItems,
            }),
            scheduledFor: todayStart.toISOString(),
          });
        }

        for (const s of companyStaff) {
          const staffPhone = normalizeBrWhatsapp(s.telefoneWhatsapp ?? '');
          if (!staffPhone || staffPhone === ownerPhone) continue;

          const mine = digestItems.filter((it) => it.staffMemberId === s.id);
          if (mine.length === 0) continue;

          const staffJobKey = `dig_staff:${s.id}:${todayKey}`;
          if (sentJobKeys.has(staffJobKey)) continue;

          items.push({
            jobKey: staffJobKey,
            kind: 'daily_digest_staff',
            companyId: company.id,
            companyName,
            appointmentId: null,
            recipientName: `${s.nome} (Equipe)`,
            phone: staffPhone,
            message: buildDailyDigestWhatsapp({
              empresaNome: companyName,
              destinatarioNome: s.nome,
              dateKey: todayKey,
              isOwnerSummary: false,
              items: mine,
            }),
            scheduledFor: todayStart.toISOString(),
          });
        }
      }
    }
  }

  return NextResponse.json({
    ok: true,
    todayKey,
    generatedAt: now.toISOString(),
    count: items.length,
    items,
  });
}

const postSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('ack'),
    jobKey: z.string().min(1).max(200),
    kind: z.enum(['appointment_reminder', 'daily_digest_owner', 'daily_digest_staff']),
    companyId: z.string().optional().nullable(),
    appointmentId: z.string().optional().nullable(),
    recipientPhone: z.string().optional().nullable(),
  }),
  z.object({
    action: z.literal('heartbeat'),
    connected: z.boolean(),
    phoneNumber: z.string().optional().nullable(),
  }),
]);

export async function POST(req: Request) {
  if (!(await authorizeQueueRequest(req))) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Payload inválido.' },
      { status: 400 }
    );
  }

  const db = await getDb();
  const now = new Date();

  if (parsed.data.action === 'ack') {
    const d = parsed.data;
    await db
      .insert(whatsappDispatchLogs)
      .values({
        jobKey: d.jobKey,
        companyId: d.companyId || null,
        kind: d.kind,
        recipientPhone: d.recipientPhone || null,
        sentAt: now,
      })
      .onConflictDoNothing({ target: whatsappDispatchLogs.jobKey });

    if (d.appointmentId) {
      await db
        .update(appointments)
        .set({ reminderWhatsappSentAt: now, updatedAt: now })
        .where(eq(appointments.id, d.appointmentId));
    }

    return NextResponse.json({ ok: true, ack: d.jobKey });
  }

  // heartbeat
  const [existing] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, 'default'))
    .limit(1);

  await db
    .insert(platformSettings)
    .values({
      id: 'default',
      notifyWhatsappNumber:
        parsed.data.phoneNumber?.trim() || existing?.notifyWhatsappNumber || null,
      notifySenderName: existing?.notifySenderName || 'Selo NFS Notificações',
      whatsappConnected: parsed.data.connected,
      whatsappConnectedAt: parsed.data.connected ? now : null,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: platformSettings.id,
      set: {
        ...(parsed.data.phoneNumber?.trim() && !existing?.notifyWhatsappNumber
          ? { notifyWhatsappNumber: parsed.data.phoneNumber.trim() }
          : {}),
        whatsappConnected: parsed.data.connected,
        whatsappConnectedAt: parsed.data.connected
          ? existing?.whatsappConnectedAt ?? now
          : null,
        updatedAt: now,
      },
    });

  return NextResponse.json({ ok: true, connected: parsed.data.connected });
}
