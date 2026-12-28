import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { appointments, serviceOrders } from '@/db/schema';
import { getStaffContext } from '@/lib/auth';

const schema = z.object({
  status: z.enum(['confirmado', 'em_atendimento', 'concluido', 'nao_compareceu']).optional(),
  observacoes: z.string().trim().max(1500).optional().nullable(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getStaffContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Sessão de funcionário inválida.' }, { status: 401 });
  }

  const { id } = await context.params;
  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 400 }
    );
  }

  const db = await getDb();
  const [apt] = await db
    .select()
    .from(appointments)
    .where(
      and(
        eq(appointments.id, id),
        eq(appointments.companyId, ctx.company.id),
        eq(appointments.staffMemberId, ctx.staff.id)
      )
    )
    .limit(1);

  if (!apt) {
    return NextResponse.json({ error: 'Agendamento não encontrado.' }, { status: 404 });
  }

  const now = new Date();
  const d = parsed.data;
  const patch: Partial<typeof appointments.$inferInsert> = { updatedAt: now };
  if (d.status !== undefined) patch.status = d.status;
  if (d.observacoes !== undefined) patch.observacoes = d.observacoes || null;

  await db.update(appointments).set(patch).where(eq(appointments.id, id));

  if (apt.serviceOrderId && d.status) {
    if (d.status === 'concluido') {
      await db
        .update(serviceOrders)
        .set({ status: 'concluida', concluidaEm: now, updatedAt: now })
        .where(
          and(
            eq(serviceOrders.id, apt.serviceOrderId),
            eq(serviceOrders.companyId, ctx.company.id)
          )
        );
    } else if (d.status === 'em_atendimento') {
      await db
        .update(serviceOrders)
        .set({ status: 'em_andamento', updatedAt: now })
        .where(
          and(
            eq(serviceOrders.id, apt.serviceOrderId),
            eq(serviceOrders.companyId, ctx.company.id)
          )
        );
    }
  }

  return NextResponse.json({ ok: true });
}
