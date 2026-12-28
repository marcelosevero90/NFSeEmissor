import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { appointments, serviceOrders } from '@/db/schema';
import { getAuthContext, requireOsAgendaModule } from '@/lib/auth';

const patchSchema = z.object({
  customerId: z.string().min(1).optional(),
  staffMemberId: z.string().optional().nullable(),
  serviceOrderId: z.string().optional().nullable(),
  servicePresetId: z.string().optional().nullable(),
  titulo: z.string().trim().min(2).max(140).optional(),
  descricaoServico: z.string().trim().min(3).optional(),
  codigoLc116: z.string().trim().optional().nullable(),
  codigoNbs: z.string().trim().optional().nullable(),
  valorEstimado: z.coerce.number().min(0).optional(),
  localAtendimento: z.string().trim().max(240).optional().nullable(),
  localLatitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  localLongitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  inicioEm: z.string().optional(),
  fimEm: z.string().optional(),
  status: z
    .enum(['agendado', 'confirmado', 'em_atendimento', 'concluido', 'cancelado', 'nao_compareceu'])
    .optional(),
  observacoes: z.string().trim().max(1500).optional().nullable(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const denied = requireOsAgendaModule(ctx);
  if (denied) return denied;

  const { id } = await context.params;
  const body = await req.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 400 }
    );
  }

  const db = await getDb();
  const [existing] = await db
    .select()
    .from(appointments)
    .where(and(eq(appointments.id, id), eq(appointments.companyId, ctx.activeCompany.id)))
    .limit(1);
  if (!existing) {
    return NextResponse.json({ error: 'Agendamento não encontrado.' }, { status: 404 });
  }

  const d = parsed.data;
  const now = new Date();
  const patch: Partial<typeof appointments.$inferInsert> = { updatedAt: now };

  if (d.customerId !== undefined) patch.customerId = d.customerId;
  if (d.staffMemberId !== undefined) patch.staffMemberId = d.staffMemberId || null;
  if (d.serviceOrderId !== undefined) patch.serviceOrderId = d.serviceOrderId || null;
  if (d.servicePresetId !== undefined) patch.servicePresetId = d.servicePresetId || null;
  if (d.titulo !== undefined) patch.titulo = d.titulo;
  if (d.descricaoServico !== undefined) patch.descricaoServico = d.descricaoServico;
  if (d.codigoLc116 !== undefined) patch.codigoLc116 = d.codigoLc116 || null;
  if (d.codigoNbs !== undefined) patch.codigoNbs = d.codigoNbs || null;
  if (d.valorEstimado !== undefined) patch.valorEstimado = d.valorEstimado;
  if (d.localAtendimento !== undefined) patch.localAtendimento = d.localAtendimento || null;
  if (d.localLatitude !== undefined) patch.localLatitude = d.localLatitude ?? null;
  if (d.localLongitude !== undefined) patch.localLongitude = d.localLongitude ?? null;
  if (d.observacoes !== undefined) patch.observacoes = d.observacoes || null;
  if (d.status !== undefined) patch.status = d.status;

  if (d.inicioEm) {
    const dt = new Date(d.inicioEm);
    if (!Number.isNaN(dt.getTime())) patch.inicioEm = dt;
  }
  if (d.fimEm) {
    const dt = new Date(d.fimEm);
    if (!Number.isNaN(dt.getTime())) patch.fimEm = dt;
  }

  await db.update(appointments).set(patch).where(eq(appointments.id, id));

  if (existing.serviceOrderId && d.status) {
    if (d.status === 'concluido') {
      await db
        .update(serviceOrders)
        .set({ status: 'concluida', concluidaEm: now, updatedAt: now })
        .where(
          and(
            eq(serviceOrders.id, existing.serviceOrderId),
            eq(serviceOrders.companyId, ctx.activeCompany.id)
          )
        );
    } else if (d.status === 'em_atendimento') {
      await db
        .update(serviceOrders)
        .set({ status: 'em_andamento', updatedAt: now })
        .where(
          and(
            eq(serviceOrders.id, existing.serviceOrderId),
            eq(serviceOrders.companyId, ctx.activeCompany.id)
          )
        );
    } else if (d.status === 'cancelado') {
      await db
        .update(serviceOrders)
        .set({ status: 'cancelada', updatedAt: now })
        .where(
          and(
            eq(serviceOrders.id, existing.serviceOrderId),
            eq(serviceOrders.companyId, ctx.activeCompany.id)
          )
        );
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const denied = requireOsAgendaModule(ctx);
  if (denied) return denied;

  const { id } = await context.params;
  const db = await getDb();
  await db
    .delete(appointments)
    .where(and(eq(appointments.id, id), eq(appointments.companyId, ctx.activeCompany.id)));

  return NextResponse.json({ ok: true });
}
