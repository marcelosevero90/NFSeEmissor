import { NextResponse } from 'next/server';
import { eq, and, asc } from 'drizzle-orm';
import { getDb } from '@/db';
import { appointments, customers, serviceOrders } from '@/db/schema';
import { getStaffContext } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const ctx = await getStaffContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Sessão de funcionário inválida.' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const fromStr = (searchParams.get('from') ?? '').trim();
  const toStr = (searchParams.get('to') ?? '').trim();

  const db = await getDb();
  const [aptRows, custRows, osRows] = await Promise.all([
    db
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.companyId, ctx.company.id),
          eq(appointments.staffMemberId, ctx.staff.id)
        )
      )
      .orderBy(asc(appointments.inicioEm)),
    db
      .select({
        id: customers.id,
        nome: customers.nome,
        telefoneWhatsapp: customers.telefoneWhatsapp,
        cidade: customers.cidade,
        uf: customers.uf,
        cep: customers.cep,
        logradouro: customers.logradouro,
        numero: customers.numero,
        bairro: customers.bairro,
      })
      .from(customers)
      .where(eq(customers.companyId, ctx.company.id)),
    db
      .select({
        id: serviceOrders.id,
        numero: serviceOrders.numero,
        status: serviceOrders.status,
      })
      .from(serviceOrders)
      .where(eq(serviceOrders.companyId, ctx.company.id)),
  ]);

  const custMap = new Map(custRows.map((c) => [c.id, c]));
  const osMap = new Map(osRows.map((o) => [o.id, o]));

  const fromMs = fromStr ? new Date(`${fromStr}T00:00:00-03:00`).getTime() : null;
  const toMs = toStr ? new Date(`${toStr}T23:59:59.999-03:00`).getTime() : null;

  const filtered = aptRows
    .filter((a) => {
      const ms = new Date(a.inicioEm).getTime();
      if (fromMs !== null && !Number.isNaN(fromMs) && ms < fromMs) return false;
      if (toMs !== null && !Number.isNaN(toMs) && ms > toMs) return false;
      return true;
    })
    .map((a) => ({
      id: a.id,
      titulo: a.titulo,
      descricaoServico: a.descricaoServico,
      localAtendimento: a.localAtendimento,
      localLatitude: a.localLatitude,
      localLongitude: a.localLongitude,
      inicioEm: a.inicioEm.toISOString(),
      fimEm: a.fimEm.toISOString(),
      status: a.status,
      observacoes: a.observacoes,
      customer: custMap.get(a.customerId) ?? null,
      serviceOrder: a.serviceOrderId ? osMap.get(a.serviceOrderId) ?? null : null,
    }));

  return NextResponse.json({
    staff: {
      id: ctx.staff.id,
      nome: ctx.staff.nome,
      cargo: ctx.staff.cargo,
      corAgenda: ctx.staff.corAgenda,
      email: ctx.staff.email,
    },
    company: {
      nome: ctx.company.nomeFantasia || ctx.company.razaoSocial,
      telefone: ctx.company.whatsappPadrao || ctx.company.telefone,
    },
    appointments: filtered,
  });
}
