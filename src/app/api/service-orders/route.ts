import { NextResponse } from 'next/server';
import { eq, desc, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { serviceOrders, customers, staffMembers, appointments, invoices } from '@/db/schema';
import { getAuthContext, requireOsAgendaModule, logAudit } from '@/lib/auth';
import { serviceOrderSchema } from '@/lib/validators';
import { newId } from '@/lib/crypto';

export async function GET(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const statusFilter = (searchParams.get('status') ?? '').trim();
  const q = (searchParams.get('q') ?? '').trim().toLowerCase();

  const db = await getDb();
  const [osRows, custRows, staffRows, invRows] = await Promise.all([
    db
      .select()
      .from(serviceOrders)
      .where(eq(serviceOrders.companyId, ctx.activeCompany.id))
      .orderBy(desc(serviceOrders.numero)),
    db
      .select({
        id: customers.id,
        nome: customers.nome,
        documento: customers.documento,
        telefoneWhatsapp: customers.telefoneWhatsapp,
        email: customers.email,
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
        corAgenda: staffMembers.corAgenda,
        ativo: staffMembers.ativo,
      })
      .from(staffMembers)
      .where(eq(staffMembers.companyId, ctx.activeCompany.id)),
    db
      .select({
        id: invoices.id,
        numero: invoices.numero,
        status: invoices.status,
        publicToken: invoices.publicToken,
      })
      .from(invoices)
      .where(eq(invoices.companyId, ctx.activeCompany.id)),
  ]);

  const custMap = new Map(custRows.map((c) => [c.id, c]));
  const staffMap = new Map(staffRows.map((s) => [s.id, s]));
  const invMap = new Map(invRows.map((i) => [i.id, i]));

  let list = osRows.map((o) => {
    const cust = custMap.get(o.customerId) ?? null;
    const staff = o.staffMemberId ? staffMap.get(o.staffMemberId) ?? null : null;
    const inv = o.invoiceId ? invMap.get(o.invoiceId) ?? null : null;
    return {
      ...o,
      dataPrevista: o.dataPrevista ? o.dataPrevista.toISOString() : null,
      concluidaEm: o.concluidaEm ? o.concluidaEm.toISOString() : null,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
      customer: cust,
      staff,
      invoice: inv,
    };
  });

  if (statusFilter && statusFilter !== 'todas') {
    list = list.filter((o) => o.status === statusFilter);
  }
  if (q) {
    list = list.filter(
      (o) =>
        String(o.numero).includes(q) ||
        o.titulo.toLowerCase().includes(q) ||
        o.discriminacao.toLowerCase().includes(q) ||
        (o.customer?.nome ?? '').toLowerCase().includes(q) ||
        (o.staff?.nome ?? '').toLowerCase().includes(q)
    );
  }

  return NextResponse.json({ orders: list });
}

export async function POST(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const denied = requireOsAgendaModule(ctx);
  if (denied) return denied;

  const body = await req.json();
  const parsed = serviceOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados da ordem de serviço inválidos.' },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = await getDb();

  const [maxRow] = await db
    .select({ maxNum: sql<number>`coalesce(max(${serviceOrders.numero}), 0)::int` })
    .from(serviceOrders)
    .where(eq(serviceOrders.companyId, ctx.activeCompany.id));
  const nextNumero = Number(maxRow?.maxNum ?? 0) + 1;

  const hasSchedule = Boolean(d.agendarInicioEm && d.agendarInicioEm.trim());
  const id = newId('os');
  const initialStatus = hasSchedule && d.status === 'aberta' ? 'agendada' : d.status;

  await db.insert(serviceOrders).values({
    id,
    companyId: ctx.activeCompany.id,
    numero: nextNumero,
    customerId: d.customerId,
    staffMemberId: d.staffMemberId || null,
    servicePresetId: d.servicePresetId || null,
    titulo: d.titulo,
    codigoLc116: d.codigoLc116,
    codigoNbs: d.codigoNbs || null,
    discriminacao: d.discriminacao,
    observacoesTecnicas: d.observacoesTecnicas || null,
    informacoesComplementares: d.informacoesComplementares || null,
    valorServicos: d.valorServicos,
    aliquotaIss: d.aliquotaIss,
    issRetido: d.issRetido,
    aliquotaIr: d.aliquotaIr,
    aliquotaPis: d.aliquotaPis,
    aliquotaCofins: d.aliquotaCofins,
    aliquotaCsll: d.aliquotaCsll,
    aliquotaInss: d.aliquotaInss,
    status: initialStatus,
    prioridade: d.prioridade,
    localAtendimento: d.localAtendimento || null,
    localLatitude: d.localLatitude ?? null,
    localLongitude: d.localLongitude ?? null,
    dataPrevista: d.dataPrevista ? new Date(d.dataPrevista) : null,
    concluidaEm: initialStatus === 'concluida' ? new Date() : null,
  });

  let appointmentId: string | null = null;
  if (hasSchedule) {
    const startDate = new Date(d.agendarInicioEm!);
    const endDate = d.agendarFimEm
      ? new Date(d.agendarFimEm)
      : new Date(startDate.getTime() + 60 * 60 * 1000);
    if (!Number.isNaN(startDate.getTime()) && !Number.isNaN(endDate.getTime())) {
      appointmentId = newId('apt');
      await db.insert(appointments).values({
        id: appointmentId,
        companyId: ctx.activeCompany.id,
        customerId: d.customerId,
        staffMemberId: d.staffMemberId || null,
        serviceOrderId: id,
        servicePresetId: d.servicePresetId || null,
        titulo: d.titulo,
        descricaoServico: d.discriminacao,
        codigoLc116: d.codigoLc116,
        codigoNbs: d.codigoNbs || null,
        valorEstimado: d.valorServicos,
        localAtendimento: d.localAtendimento || null,
        localLatitude: d.localLatitude ?? null,
        localLongitude: d.localLongitude ?? null,
        inicioEm: startDate,
        fimEm: endDate > startDate ? endDate : new Date(startDate.getTime() + 60 * 60 * 1000),
        status: 'agendado',
        observacoes: d.observacoesTecnicas || null,
      });
    }
  }

  await logAudit({
    companyId: ctx.activeCompany.id,
    userId: ctx.user.id,
    action: 'CREATE_SERVICE_ORDER',
    entity: 'service_order',
    entityId: id,
    metadata: { numero: nextNumero, appointmentId },
  });

  return NextResponse.json({ ok: true, id, numero: nextNumero, appointmentId }, { status: 201 });
}
