import { NextResponse } from 'next/server';
import { eq, desc, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { servicePresets } from '@/db/schema';
import { getAuthContext, logAudit, requireActiveSubscription } from '@/lib/auth';
import { newId } from '@/lib/crypto';
import { servicePresetSchema } from '@/lib/validators';

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const db = await getDb();
  const rows = await db
    .select()
    .from(servicePresets)
    .where(eq(servicePresets.companyId, ctx.activeCompany.id))
    .orderBy(desc(servicePresets.favorito), desc(servicePresets.createdAt));

  return NextResponse.json({ services: rows });
}

export async function POST(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;

  const body = await req.json();
  const parsed = servicePresetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = await getDb();
  const id = newId('srv');
  const [created] = await db
    .insert(servicePresets)
    .values({
      id,
      companyId: ctx.activeCompany.id,
      nome: d.nome,
      codigoLc116: d.codigoLc116,
      codigoNbs: d.codigoNbs || null,
      cnae: d.cnae || null,
      descricaoPadrao: d.descricaoPadrao,
      valorSugerido: d.valorSugerido,
      aliquotaIss: d.aliquotaIss,
      issRetido: d.issRetido,
      aliquotaIr: d.aliquotaIr,
      aliquotaPis: d.aliquotaPis,
      aliquotaCofins: d.aliquotaCofins,
      aliquotaCsll: d.aliquotaCsll,
      aliquotaInss: d.aliquotaInss,
      favorito: d.favorito,
    })
    .returning();

  await logAudit({
    companyId: ctx.activeCompany.id,
    userId: ctx.user.id,
    action: 'CREATE_SERVICE_PRESET',
    entity: 'service_preset',
    entityId: id,
  });

  return NextResponse.json({ ok: true, service: created }, { status: 201 });
}

export async function DELETE(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'ID obrigatório.' }, { status: 400 });

  const db = await getDb();
  await db
    .delete(servicePresets)
    .where(and(eq(servicePresets.id, id), eq(servicePresets.companyId, ctx.activeCompany.id)));

  return NextResponse.json({ ok: true });
}
