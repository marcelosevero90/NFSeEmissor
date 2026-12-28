import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { serviceOrders, appointments } from '@/db/schema';
import { getAuthContext, requireOsAgendaModule } from '@/lib/auth';

const patchSchema = z.object({
  customerId: z.string().min(1).optional(),
  staffMemberId: z.string().optional().nullable(),
  servicePresetId: z.string().optional().nullable(),
  titulo: z.string().trim().min(2).max(140).optional(),
  codigoLc116: z.string().trim().min(2).optional(),
  codigoNbs: z.string().trim().optional().nullable(),
  discriminacao: z.string().trim().min(5).optional(),
  observacoesTecnicas: z.string().trim().max(2000).optional().nullable(),
  informacoesComplementares: z.string().trim().max(2000).optional().nullable(),
  valorServicos: z.coerce.number().min(0).optional(),
  aliquotaIss: z.coerce.number().min(0).max(5).optional(),
  issRetido: z.boolean().optional(),
  aliquotaIr: z.coerce.number().min(0).max(20).optional(),
  aliquotaPis: z.coerce.number().min(0).max(10).optional(),
  aliquotaCofins: z.coerce.number().min(0).max(10).optional(),
  aliquotaCsll: z.coerce.number().min(0).max(10).optional(),
  aliquotaInss: z.coerce.number().min(0).max(20).optional(),
  status: z
    .enum(['aberta', 'agendada', 'em_andamento', 'concluida', 'faturada', 'cancelada'])
    .optional(),
  prioridade: z.enum(['baixa', 'normal', 'alta', 'urgente']).optional(),
  localAtendimento: z.string().trim().max(240).optional().nullable(),
  localLatitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  localLongitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  dataPrevista: z.string().optional().nullable(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const { id } = await context.params;
  const db = await getDb();
  const [row] = await db
    .select()
    .from(serviceOrders)
    .where(and(eq(serviceOrders.id, id), eq(serviceOrders.companyId, ctx.activeCompany.id)))
    .limit(1);
  if (!row) return NextResponse.json({ error: 'OS não encontrada.' }, { status: 404 });
  return NextResponse.json({ order: row });
}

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
    .from(serviceOrders)
    .where(and(eq(serviceOrders.id, id), eq(serviceOrders.companyId, ctx.activeCompany.id)))
    .limit(1);
  if (!existing) return NextResponse.json({ error: 'OS não encontrada.' }, { status: 404 });

  const d = parsed.data;
  const now = new Date();
  const patch: Partial<typeof serviceOrders.$inferInsert> = { updatedAt: now };
  if (d.customerId !== undefined) patch.customerId = d.customerId;
  if (d.staffMemberId !== undefined) patch.staffMemberId = d.staffMemberId || null;
  if (d.servicePresetId !== undefined) patch.servicePresetId = d.servicePresetId || null;
  if (d.titulo !== undefined) patch.titulo = d.titulo;
  if (d.codigoLc116 !== undefined) patch.codigoLc116 = d.codigoLc116;
  if (d.codigoNbs !== undefined) patch.codigoNbs = d.codigoNbs || null;
  if (d.discriminacao !== undefined) patch.discriminacao = d.discriminacao;
  if (d.observacoesTecnicas !== undefined) patch.observacoesTecnicas = d.observacoesTecnicas || null;
  if (d.informacoesComplementares !== undefined)
    patch.informacoesComplementares = d.informacoesComplementares || null;
  if (d.valorServicos !== undefined) patch.valorServicos = d.valorServicos;
  if (d.aliquotaIss !== undefined) patch.aliquotaIss = d.aliquotaIss;
  if (d.issRetido !== undefined) patch.issRetido = d.issRetido;
  if (d.aliquotaIr !== undefined) patch.aliquotaIr = d.aliquotaIr;
  if (d.aliquotaPis !== undefined) patch.aliquotaPis = d.aliquotaPis;
  if (d.aliquotaCofins !== undefined) patch.aliquotaCofins = d.aliquotaCofins;
  if (d.aliquotaCsll !== undefined) patch.aliquotaCsll = d.aliquotaCsll;
  if (d.aliquotaInss !== undefined) patch.aliquotaInss = d.aliquotaInss;
  if (d.prioridade !== undefined) patch.prioridade = d.prioridade;
  if (d.localAtendimento !== undefined) patch.localAtendimento = d.localAtendimento || null;
  if (d.localLatitude !== undefined) patch.localLatitude = d.localLatitude ?? null;
  if (d.localLongitude !== undefined) patch.localLongitude = d.localLongitude ?? null;
  if (d.dataPrevista !== undefined)
    patch.dataPrevista = d.dataPrevista ? new Date(d.dataPrevista) : null;
  if (d.status !== undefined) {
    patch.status = d.status;
    if (d.status === 'concluida' && !existing.concluidaEm) patch.concluidaEm = now;
  }

  await db.update(serviceOrders).set(patch).where(eq(serviceOrders.id, id));

  if (d.status === 'concluida') {
    await db
      .update(appointments)
      .set({ status: 'concluido', updatedAt: now })
      .where(and(eq(appointments.serviceOrderId, id), eq(appointments.companyId, ctx.activeCompany.id)));
  } else if (d.status === 'cancelada') {
    await db
      .update(appointments)
      .set({ status: 'cancelado', updatedAt: now })
      .where(and(eq(appointments.serviceOrderId, id), eq(appointments.companyId, ctx.activeCompany.id)));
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
    .delete(serviceOrders)
    .where(and(eq(serviceOrders.id, id), eq(serviceOrders.companyId, ctx.activeCompany.id)));

  return NextResponse.json({ ok: true });
}
