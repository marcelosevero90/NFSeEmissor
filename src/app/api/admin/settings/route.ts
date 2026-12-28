import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { platformSettings } from '@/db/schema';
import { requireSuperAdmin } from '@/lib/auth';

const schema = z.object({
  notifyWhatsappNumber: z.string().trim().max(30).optional().nullable(),
  notifySenderName: z.string().trim().min(2).max(80).default('Selo NFS Notificações'),
});

export async function GET() {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito ao administrador.' }, { status: 403 });
  }
  const db = await getDb();
  const [row] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, 'default'))
    .limit(1);

  return NextResponse.json({
    settings: row ?? {
      id: 'default',
      notifyWhatsappNumber: null,
      notifySenderName: 'Selo NFS Notificações',
    },
  });
}

export async function PATCH(req: Request) {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito ao administrador.' }, { status: 403 });
  }

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
      { status: 400 }
    );
  }

  const db = await getDb();
  const now = new Date();
  await db
    .insert(platformSettings)
    .values({
      id: 'default',
      notifyWhatsappNumber: parsed.data.notifyWhatsappNumber || null,
      notifySenderName: parsed.data.notifySenderName,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: platformSettings.id,
      set: {
        notifyWhatsappNumber: parsed.data.notifyWhatsappNumber || null,
        notifySenderName: parsed.data.notifySenderName,
        updatedAt: now,
      },
    });

  return NextResponse.json({ ok: true });
}
