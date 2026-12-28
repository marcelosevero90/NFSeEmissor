import { NextResponse } from 'next/server';
import { eq, asc, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { staffMembers } from '@/db/schema';
import { getAuthContext, requireOsAgendaModule, hashPassword, logAudit } from '@/lib/auth';
import { staffMemberSchema } from '@/lib/validators';
import { newId } from '@/lib/crypto';

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const db = await getDb();
  const rows = await db
    .select({
      id: staffMembers.id,
      nome: staffMembers.nome,
      cargo: staffMembers.cargo,
      email: staffMembers.email,
      telefoneWhatsapp: staffMembers.telefoneWhatsapp,
      corAgenda: staffMembers.corAgenda,
      isOwner: staffMembers.isOwner,
      ativo: staffMembers.ativo,
      portalEnabled: staffMembers.portalEnabled,
      hasPassword: staffMembers.passwordHash,
      createdAt: staffMembers.createdAt,
    })
    .from(staffMembers)
    .where(eq(staffMembers.companyId, ctx.activeCompany.id))
    .orderBy(asc(staffMembers.isOwner), asc(staffMembers.nome));

  return NextResponse.json({
    staff: rows.map((r) => ({
      id: r.id,
      nome: r.nome,
      cargo: r.cargo,
      email: r.email,
      telefoneWhatsapp: r.telefoneWhatsapp,
      corAgenda: r.corAgenda,
      isOwner: r.isOwner,
      ativo: r.ativo,
      portalEnabled: r.portalEnabled,
      hasPassword: Boolean(r.hasPassword),
      createdAt: r.createdAt.toISOString(),
    })),
  });
}

export async function POST(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const denied = requireOsAgendaModule(ctx);
  if (denied) return denied;

  const body = await req.json();
  const parsed = staffMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados do profissional inválidos.' },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const normalizedEmail = d.email?.trim().toLowerCase() || null;

  if (d.portalEnabled) {
    if (!normalizedEmail) {
      return NextResponse.json(
        { error: 'Informe um e-mail para liberar o acesso ao painel do funcionário.' },
        { status: 400 }
      );
    }
    if (!d.portalPassword || d.portalPassword.trim().length < 6) {
      return NextResponse.json(
        { error: 'Defina uma senha com pelo menos 6 caracteres para o painel do funcionário.' },
        { status: 400 }
      );
    }
  }

  const db = await getDb();
  if (normalizedEmail && d.portalEnabled) {
    const existing = await db
      .select({ id: staffMembers.id })
      .from(staffMembers)
      .where(and(eq(staffMembers.email, normalizedEmail), eq(staffMembers.portalEnabled, true)))
      .limit(1);
    if (existing.length > 0) {
      return NextResponse.json(
        { error: 'Este e-mail já está em uso por outro funcionário com acesso ao portal.' },
        { status: 409 }
      );
    }
  }

  const id = newId('stf');
  await db.insert(staffMembers).values({
    id,
    companyId: ctx.activeCompany.id,
    nome: d.nome,
    cargo: d.cargo || null,
    email: normalizedEmail,
    telefoneWhatsapp: d.telefoneWhatsapp || null,
    corAgenda: d.corAgenda,
    isOwner: d.isOwner,
    ativo: d.ativo,
    portalEnabled: d.portalEnabled,
    passwordHash: d.portalPassword?.trim() ? hashPassword(d.portalPassword.trim()) : null,
  });

  await logAudit({
    companyId: ctx.activeCompany.id,
    userId: ctx.user.id,
    action: 'CREATE_STAFF_MEMBER',
    entity: 'staff_member',
    entityId: id,
    metadata: { nome: d.nome, isOwner: d.isOwner, portalEnabled: d.portalEnabled },
  });

  return NextResponse.json({ ok: true, id }, { status: 201 });
}
