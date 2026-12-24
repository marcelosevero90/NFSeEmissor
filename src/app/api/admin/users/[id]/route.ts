import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { users, authTokens } from '@/db/schema';
import { requireSuperAdmin, logAudit } from '@/lib/auth';
import { newId, randomToken, sha256Hex } from '@/lib/crypto';

const schema = z.object({
  blocked: z.boolean().optional(),
  verifyEmail: z.boolean().optional(),
  isSuperAdmin: z.boolean().optional(),
  generateResetLink: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito ao administrador.' }, { status: 403 });
  }

  const { id: userId } = await context.params;
  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 });
  }

  const d = parsed.data;
  const db = await getDb();
  const [target] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!target) {
    return NextResponse.json({ error: 'Usuário não encontrado.' }, { status: 404 });
  }

  if (target.id === ctx.user.id && d.blocked === true) {
    return NextResponse.json({ error: 'Você não pode bloquear a sua própria conta.' }, { status: 400 });
  }
  if (target.id === ctx.user.id && d.isSuperAdmin === false) {
    return NextResponse.json(
      { error: 'Você não pode remover o seu próprio acesso de administrador.' },
      { status: 400 }
    );
  }

  const now = new Date();
  const updates: Record<string, unknown> = { updatedAt: now };
  if (typeof d.blocked === 'boolean') {
    updates.blockedAt = d.blocked ? now : null;
  }
  if (d.verifyEmail) {
    updates.emailVerifiedAt = target.emailVerifiedAt ?? now;
  }
  if (typeof d.isSuperAdmin === 'boolean') {
    updates.isSuperAdmin = d.isSuperAdmin;
  }

  if (Object.keys(updates).length > 1) {
    await db.update(users).set(updates).where(eq(users.id, userId));
  }

  let resetUrl: string | undefined;
  if (d.generateResetLink) {
    const rawToken = randomToken(24);
    await db.insert(authTokens).values({
      id: newId('tok'),
      userId,
      type: 'password_reset',
      tokenHash: sha256Hex(rawToken),
      expiresAt: new Date(now.getTime() + 2 * 60 * 60 * 1000),
    });
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, '') ||
      req.headers.get('origin')?.replace(/\/$/, '') ||
      'http://localhost:3010';
    resetUrl = `${baseUrl}/redefinir-senha?token=${encodeURIComponent(rawToken)}`;
  }

  await logAudit({
    userId: ctx.user.id,
    action: 'ADMIN_UPDATE_USER',
    entity: 'user',
    entityId: userId,
    metadata: d as Record<string, unknown>,
  });

  return NextResponse.json({ ok: true, resetUrl });
}
