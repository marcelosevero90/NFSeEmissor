import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { platformSettings } from '@/db/schema';
import { requireSuperAdmin } from '@/lib/auth';
import { encryptSecret } from '@/lib/crypto';

const schema = z.object({
  notifyWhatsappNumber: z.string().trim().max(30).optional().nullable(),
  notifySenderName: z.string().trim().min(2).max(80).default('Selo NFS Notificações'),
  whatsappProvider: z.enum(['link', 'evolution', 'zapi']).default('link'),
  whatsappApiUrl: z.string().trim().max(260).optional().nullable(),
  whatsappInstance: z.string().trim().max(120).optional().nullable(),
  whatsappToken: z.string().trim().max(400).optional().nullable(),
  whatsappClientToken: z.string().trim().max(400).optional().nullable(),
});

function sanitizeRow(row: typeof platformSettings.$inferSelect | undefined) {
  return {
    id: 'default',
    notifyWhatsappNumber: row?.notifyWhatsappNumber ?? null,
    notifySenderName: row?.notifySenderName ?? 'Selo NFS Notificações',
    whatsappProvider: (row?.whatsappProvider as 'link' | 'evolution' | 'zapi') ?? 'link',
    whatsappApiUrl: row?.whatsappApiUrl ?? '',
    whatsappInstance: row?.whatsappInstance ?? '',
    hasWhatsappToken: Boolean(row?.whatsappTokenEnc),
    hasWhatsappClientToken: Boolean(row?.whatsappClientTokenEnc),
    whatsappConnected: Boolean(row?.whatsappConnected),
    whatsappConnectedAt: row?.whatsappConnectedAt ? row.whatsappConnectedAt.toISOString() : null,
  };
}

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
    settings: sanitizeRow(row),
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

  const d = parsed.data;
  const db = await getDb();
  const [existing] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, 'default'))
    .limit(1);

  const now = new Date();
  const tokenEnc = d.whatsappToken
    ? encryptSecret(d.whatsappToken)
    : existing?.whatsappTokenEnc ?? null;
  const clientTokenEnc = d.whatsappClientToken
    ? encryptSecret(d.whatsappClientToken)
    : existing?.whatsappClientTokenEnc ?? null;

  await db
    .insert(platformSettings)
    .values({
      id: 'default',
      notifyWhatsappNumber: d.notifyWhatsappNumber || null,
      notifySenderName: d.notifySenderName,
      whatsappProvider: d.whatsappProvider,
      whatsappApiUrl: d.whatsappApiUrl ? d.whatsappApiUrl.replace(/\/$/, '') : null,
      whatsappInstance: d.whatsappInstance || null,
      whatsappTokenEnc: tokenEnc,
      whatsappClientTokenEnc: clientTokenEnc,
      whatsappConnected:
        d.whatsappProvider === 'link' ? false : existing?.whatsappConnected ?? false,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: platformSettings.id,
      set: {
        notifyWhatsappNumber: d.notifyWhatsappNumber || null,
        notifySenderName: d.notifySenderName,
        whatsappProvider: d.whatsappProvider,
        whatsappApiUrl: d.whatsappApiUrl ? d.whatsappApiUrl.replace(/\/$/, '') : null,
        whatsappInstance: d.whatsappInstance || null,
        whatsappTokenEnc: tokenEnc,
        whatsappClientTokenEnc: clientTokenEnc,
        ...(d.whatsappProvider === 'link'
          ? { whatsappConnected: false, whatsappConnectedAt: null }
          : {}),
        updatedAt: now,
      },
    });

  const [updated] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, 'default'))
    .limit(1);

  return NextResponse.json({ ok: true, settings: sanitizeRow(updated) });
}
