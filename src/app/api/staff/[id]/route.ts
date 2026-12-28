import { NextResponse } from 'next/server';
import { eq, and, ne } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { staffMembers } from '@/db/schema';
import { getAuthContext, requireOsAgendaModule, hashPassword, logAudit } from '@/lib/auth';

const patchSchema = z.object({
  nome: z.string().trim().min(2).optional(),
  cargo: z.string().trim().max(80).optional().nullable(),
  email: z.string().trim().email('E-mail inválido.').optional().or(z.literal('')).nullable(),
  telefoneWhatsapp: z.string().trim().max(30).optional().nullable(),
  corAgenda: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  isOwner: z.boolean().optional(),
  ativo: z.boolean().optional(),
  portalEnabled: z.boolean().optional(),
  portalPassword: z.string().optional().nullable(),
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
  const [current] = await db
    .select()
    .from(staffMembers)
    .where(and(eq(staffMembers.id, id), eq(staffMembers.companyId, ctx.activeCompany.id)))
    .limit(1);

  if (!current) {
    return NextResponse.json({ error: 'Profissional não encontrado.' }, { status: 404 });
  }

  const d = parsed.data;
  const nextEmail =
    d.email !== undefined ? d.email?.trim().toLowerCase() || null : current.email;
  const nextPortalEnabled =
    d.portalEnabled !== undefined ? d.portalEnabled : current.portalEnabled;

  if (nextPortalEnabled) {
    if (!nextEmail) {
      return NextResponse.json(
        { error: 'Informe um e-mail válido para ativar o painel do funcionário.' },
        { status: 400 }
      );
    }
    const pwdInput = d.portalPassword?.trim() || '';
    if (!current.passwordHash && pwdInput.length < 6) {
      return NextResponse.json(
        { error: 'Defina uma senha com pelo menos 6 caracteres para liberar o acesso.' },
        { status: 400 }
      );
    }
    if (pwdInput && pwdInput.length < 6) {
      return NextResponse.json(
        { error: 'A senha precisa ter pelo menos 6 caracteres.' },
        { status: 400 }
      );
    }

    const dup = await db
      .select({ id: staffMembers.id })
      .from(staffMembers)
      .where(
        and(
          eq(staffMembers.email, nextEmail),
          eq(staffMembers.portalEnabled, true),
          ne(staffMembers.id, id)
        )
      )
      .limit(1);
    if (dup.length > 0) {
      return NextResponse.json(
        { error: 'Este e-mail já está em uso por outro funcionário ativo no portal.' },
        { status: 409 }
      );
    }
  }

  const updateFields: Partial<typeof staffMembers.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (d.nome !== undefined) updateFields.nome = d.nome;
  if (d.cargo !== undefined) updateFields.cargo = d.cargo || null;
  if (d.email !== undefined) updateFields.email = nextEmail;
  if (d.telefoneWhatsapp !== undefined) updateFields.telefoneWhatsapp = d.telefoneWhatsapp || null;
  if (d.corAgenda !== undefined) updateFields.corAgenda = d.corAgenda;
  if (d.isOwner !== undefined) updateFields.isOwner = d.isOwner;
  if (d.ativo !== undefined) updateFields.ativo = d.ativo;
  if (d.portalEnabled !== undefined) updateFields.portalEnabled = d.portalEnabled;
  if (d.portalPassword?.trim()) {
    updateFields.passwordHash = hashPassword(d.portalPassword.trim());
  }

  await db.update(staffMembers).set(updateFields).where(eq(staffMembers.id, id));

  await logAudit({
    companyId: ctx.activeCompany.id,
    userId: ctx.user.id,
    action: 'UPDATE_STAFF_MEMBER',
    entity: 'staff_member',
    entityId: id,
    metadata: { ativo: updateFields.ativo, portalEnabled: updateFields.portalEnabled },
  });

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
    .delete(staffMembers)
    .where(and(eq(staffMembers.id, id), eq(staffMembers.companyId, ctx.activeCompany.id)));

  return NextResponse.json({ ok: true });
}
