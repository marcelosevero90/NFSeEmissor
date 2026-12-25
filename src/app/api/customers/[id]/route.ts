import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { customers } from '@/db/schema';
import { getAuthContext, logAudit, requireActiveSubscription } from '@/lib/auth';
import { customerSchema, onlyDigits } from '@/lib/validators';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;

  const { id } = await context.params;
  const body = await req.json();
  const parsed = customerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = await getDb();
  const [updated] = await db
    .update(customers)
    .set({
      tipoPessoa: d.tipoPessoa,
      documento: onlyDigits(d.documento),
      nome: d.nome,
      nomeFantasia: d.nomeFantasia || null,
      inscricaoMunicipal: d.inscricaoMunicipal || null,
      email: d.email || null,
      telefoneWhatsapp: onlyDigits(d.telefoneWhatsapp) || null,
      cep: onlyDigits(d.cep) || null,
      logradouro: d.logradouro || null,
      numero: d.numero || null,
      complemento: d.complemento || null,
      bairro: d.bairro || null,
      cidade: d.cidade || null,
      uf: d.uf?.toUpperCase() || null,
      codIbge: d.codIbge || null,
      observacoes: d.observacoes || null,
      observacaoPadraoNf: d.observacaoPadraoNf || null,
      updatedAt: new Date(),
    })
    .where(and(eq(customers.id, id), eq(customers.companyId, ctx.activeCompany.id)))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: 'Cliente não encontrado.' }, { status: 404 });
  }

  await logAudit({
    companyId: ctx.activeCompany.id,
    userId: ctx.user.id,
    action: 'UPDATE_CUSTOMER',
    entity: 'customer',
    entityId: id,
  });

  return NextResponse.json({ ok: true, customer: updated });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    const blocked = requireActiveSubscription(ctx);
    if (blocked) return blocked;

    const { id } = await context.params;
    const db = await getDb();
    await db
      .delete(customers)
      .where(and(eq(customers.id, id), eq(customers.companyId, ctx.activeCompany.id)));

    await logAudit({
      companyId: ctx.activeCompany.id,
      userId: ctx.user.id,
      action: 'DELETE_CUSTOMER',
      entity: 'customer',
      entityId: id,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'Não é possível excluir um cliente que já possui notas fiscais emitidas (guarda legal de 5 anos).' },
      { status: 409 }
    );
  }
}
