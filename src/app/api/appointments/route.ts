import { NextResponse } from 'next/server';
import { eq, asc, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  appointments,
  customers,
  staffMembers,
  serviceOrders,
  invoices,
  platformSettings,
} from '@/db/schema';
import { getAuthContext, requireOsAgendaModule, logAudit } from '@/lib/auth';
import { appointmentSchema } from '@/lib/validators';
import { newId } from '@/lib/crypto';
import {
  buildAppointmentReminderWhatsapp,
  buildCompanyAddressLine,
} from '@/lib/notifications/agenda-messages';
import { buildWhatsappShareUrl } from '@/lib/notifications/whatsapp';

export async function GET(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const fromStr = (searchParams.get('from') ?? '').trim();
  const toStr = (searchParams.get('to') ?? '').trim();
  const staffIdFilter = (searchParams.get('staffId') ?? '').trim();
  const statusFilter = (searchParams.get('status') ?? '').trim();

  const db = await getDb();
  const [aptRows, custRows, staffRows, osRows, invRows, psetRows] = await Promise.all([
    db
      .select()
      .from(appointments)
      .where(eq(appointments.companyId, ctx.activeCompany.id))
      .orderBy(asc(appointments.inicioEm)),
    db
      .select({
        id: customers.id,
        nome: customers.nome,
        documento: customers.documento,
        email: customers.email,
        telefoneWhatsapp: customers.telefoneWhatsapp,
        cidade: customers.cidade,
        uf: customers.uf,
        logradouro: customers.logradouro,
        numero: customers.numero,
        bairro: customers.bairro,
      })
      .from(customers)
      .where(eq(customers.companyId, ctx.activeCompany.id)),
    db
      .select({
        id: staffMembers.id,
        nome: staffMembers.nome,
        cargo: staffMembers.cargo,
        email: staffMembers.email,
        telefoneWhatsapp: staffMembers.telefoneWhatsapp,
        corAgenda: staffMembers.corAgenda,
        isOwner: staffMembers.isOwner,
        ativo: staffMembers.ativo,
      })
      .from(staffMembers)
      .where(eq(staffMembers.companyId, ctx.activeCompany.id))
      .orderBy(asc(staffMembers.isOwner), asc(staffMembers.nome)),
    db
      .select({
        id: serviceOrders.id,
        numero: serviceOrders.numero,
        status: serviceOrders.status,
      })
      .from(serviceOrders)
      .where(eq(serviceOrders.companyId, ctx.activeCompany.id)),
    db
      .select({
        id: invoices.id,
        numero: invoices.numero,
        status: invoices.status,
        publicToken: invoices.publicToken,
      })
      .from(invoices)
      .where(eq(invoices.companyId, ctx.activeCompany.id)),
    db.select().from(platformSettings).where(eq(platformSettings.id, 'default')).limit(1),
  ]);

  const custMap = new Map(custRows.map((c) => [c.id, c]));
  const staffMap = new Map(staffRows.map((s) => [s.id, s]));
  const osMap = new Map(osRows.map((o) => [o.id, o]));
  const invMap = new Map(invRows.map((i) => [i.id, i]));
  const pset = psetRows[0] ?? null;

  const companyName = ctx.activeCompany.nomeFantasia || ctx.activeCompany.razaoSocial;
  const companyAddress = buildCompanyAddressLine(ctx.activeCompany);

  const fromMs = fromStr ? new Date(`${fromStr}T00:00:00-03:00`).getTime() : null;
  const toMs = toStr ? new Date(`${toStr}T23:59:59.999-03:00`).getTime() : null;

  const filtered = aptRows.filter((a) => {
    const startMs = new Date(a.inicioEm).getTime();
    if (fromMs !== null && !Number.isNaN(fromMs) && startMs < fromMs) return false;
    if (toMs !== null && !Number.isNaN(toMs) && startMs > toMs) return false;
    if (staffIdFilter && staffIdFilter !== 'todos') {
      if (staffIdFilter === 'sem_profissional' && a.staffMemberId) return false;
      if (staffIdFilter !== 'sem_profissional' && a.staffMemberId !== staffIdFilter) return false;
    }
    if (statusFilter && statusFilter !== 'todos' && a.status !== statusFilter) return false;
    return true;
  });

  const enriched = filtered.map((a) => {
    const cust = custMap.get(a.customerId) ?? null;
    const staff = a.staffMemberId ? staffMap.get(a.staffMemberId) ?? null : null;
    const os = a.serviceOrderId ? osMap.get(a.serviceOrderId) ?? null : null;
    const inv = a.invoiceId ? invMap.get(a.invoiceId) ?? null : null;
    const message = buildAppointmentReminderWhatsapp({
      empresaNome: companyName,
      empresaTelefone: ctx.activeCompany.whatsappPadrao || ctx.activeCompany.telefone,
      empresaEndereco: companyAddress,
      clienteNome: cust?.nome ?? 'Cliente',
      titulo: a.titulo,
      descricaoServico: a.descricaoServico,
      profissionalNome: staff?.nome ?? null,
      inicioEm: a.inicioEm,
      fimEm: a.fimEm,
      localAtendimento: a.localAtendimento,
      notaPersonalizada: ctx.activeCompany.agendaReminderCustomNote,
      senderName: pset?.notifySenderName || 'Selo NFS',
    });

    return {
      ...a,
      inicioEm: a.inicioEm.toISOString(),
      fimEm: a.fimEm.toISOString(),
      reminderEmailSentAt: a.reminderEmailSentAt ? a.reminderEmailSentAt.toISOString() : null,
      reminderWhatsappSentAt: a.reminderWhatsappSentAt
        ? a.reminderWhatsappSentAt.toISOString()
        : null,
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
      customer: cust,
      staff,
      serviceOrder: os,
      invoice: inv,
      whatsappReminderUrl: buildWhatsappShareUrl(cust?.telefoneWhatsapp, message),
    };
  });

  return NextResponse.json({
    appointments: enriched,
    staff: staffRows,
    agendaSettings: {
      agendaReminderEnabled: ctx.activeCompany.agendaReminderEnabled,
      agendaReminderDaysBefore: ctx.activeCompany.agendaReminderDaysBefore,
      agendaReminderSendEmail: ctx.activeCompany.agendaReminderSendEmail,
      agendaReminderSendWhatsapp: ctx.activeCompany.agendaReminderSendWhatsapp,
      agendaDailyDigestEnabled: ctx.activeCompany.agendaDailyDigestEnabled,
      agendaDailyDigestEmail: ctx.activeCompany.agendaDailyDigestEmail,
      agendaDailyDigestWhatsapp: ctx.activeCompany.agendaDailyDigestWhatsapp,
      agendaReminderCustomNote: ctx.activeCompany.agendaReminderCustomNote ?? '',
      agendaLastDigestDate: ctx.activeCompany.agendaLastDigestDate,
    },
    platformWhatsappNumber: pset?.notifyWhatsappNumber ?? null,
    platformWhatsappConnected: Boolean(pset?.whatsappConnected && pset?.whatsappProvider !== 'link'),
  });
}

export async function POST(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const denied = requireOsAgendaModule(ctx);
  if (denied) return denied;

  const body = await req.json();
  const parsed = appointmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados do agendamento inválidos.' },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const startDate = new Date(d.inicioEm);
  const endDate = new Date(d.fimEm);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return NextResponse.json({ error: 'Data/hora inválida.' }, { status: 400 });
  }
  if (endDate <= startDate) {
    return NextResponse.json(
      { error: 'O horário de término deve ser maior que o de início.' },
      { status: 400 }
    );
  }

  const db = await getDb();
  let serviceOrderId = d.serviceOrderId || null;

  if (d.criarOs && !serviceOrderId) {
    const [maxRow] = await db
      .select({ maxNum: sql<number>`coalesce(max(${serviceOrders.numero}), 0)::int` })
      .from(serviceOrders)
      .where(eq(serviceOrders.companyId, ctx.activeCompany.id));
    const nextNumero = Number(maxRow?.maxNum ?? 0) + 1;
    serviceOrderId = newId('os');
    await db.insert(serviceOrders).values({
      id: serviceOrderId,
      companyId: ctx.activeCompany.id,
      numero: nextNumero,
      customerId: d.customerId,
      staffMemberId: d.staffMemberId || null,
      servicePresetId: d.servicePresetId || null,
      titulo: d.titulo,
      codigoLc116: d.codigoLc116?.trim() || '17.01',
      codigoNbs: d.codigoNbs || null,
      discriminacao: d.descricaoServico,
      observacoesTecnicas: d.observacoes || null,
      valorServicos: d.valorEstimado,
      aliquotaIss: ctx.activeCompany.aliquotaIssPadrao,
      status: 'agendada',
      prioridade: 'normal',
      localAtendimento: d.localAtendimento || null,
      localLatitude: d.localLatitude ?? null,
      localLongitude: d.localLongitude ?? null,
      dataPrevista: startDate,
    });
  }

  const id = newId('apt');
  await db.insert(appointments).values({
    id,
    companyId: ctx.activeCompany.id,
    customerId: d.customerId,
    staffMemberId: d.staffMemberId || null,
    serviceOrderId,
    servicePresetId: d.servicePresetId || null,
    titulo: d.titulo,
    descricaoServico: d.descricaoServico,
    codigoLc116: d.codigoLc116 || null,
    codigoNbs: d.codigoNbs || null,
    valorEstimado: d.valorEstimado,
    localAtendimento: d.localAtendimento || null,
    localLatitude: d.localLatitude ?? null,
    localLongitude: d.localLongitude ?? null,
    inicioEm: startDate,
    fimEm: endDate,
    status: d.status,
    observacoes: d.observacoes || null,
  });

  await logAudit({
    companyId: ctx.activeCompany.id,
    userId: ctx.user.id,
    action: 'CREATE_APPOINTMENT',
    entity: 'appointment',
    entityId: id,
    metadata: { serviceOrderId, staffMemberId: d.staffMemberId },
  });

  return NextResponse.json({ ok: true, id, serviceOrderId }, { status: 201 });
}
