import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { platformSettings } from '@/db/schema';
import { requireSuperAdmin } from '@/lib/auth';
import { encryptSecret } from '@/lib/crypto';

const schema = z.object({
  notifyWhatsappNumber: z.string().trim().max(30).optional().nullable(),
  notifySenderName: z.string().trim().min(2).max(80).optional(),
  whatsappProvider: z.enum(['link', 'evolution', 'zapi']).optional(),
  whatsappApiUrl: z.string().trim().max(260).optional().nullable(),
  whatsappInstance: z.string().trim().max(120).optional().nullable(),
  whatsappToken: z.string().trim().max(400).optional().nullable(),
  whatsappClientToken: z.string().trim().max(400).optional().nullable(),
  aiHelpEnabled: z.boolean().optional(),
  deepseekApiKey: z.string().trim().max(300).optional().nullable(),
  clearDeepseekApiKey: z.boolean().optional(),
  deepseekModel: z.enum(['deepseek-chat', 'deepseek-reasoner']).optional(),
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
    aiHelpEnabled: row?.aiHelpEnabled ?? true,
    hasDeepseekApiKey: Boolean(row?.deepseekApiKeyEnc),
    deepseekModel:
      (row?.deepseekModel as 'deepseek-chat' | 'deepseek-reasoner') ?? 'deepseek-chat',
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
  const nextProvider = d.whatsappProvider ?? (existing?.whatsappProvider as 'link' | 'evolution' | 'zapi' | undefined) ?? 'link';
  const nextNotifyPhone =
    d.notifyWhatsappNumber !== undefined
      ? d.notifyWhatsappNumber || null
      : existing?.notifyWhatsappNumber ?? null;
  const nextSenderName =
    d.notifySenderName ?? existing?.notifySenderName ?? 'Selo NFS Notificações';
  const nextApiUrl =
    d.whatsappApiUrl !== undefined
      ? d.whatsappApiUrl
        ? d.whatsappApiUrl.replace(/\/$/, '')
        : null
      : existing?.whatsappApiUrl ?? null;
  const nextInstance =
    d.whatsappInstance !== undefined
      ? d.whatsappInstance || null
      : existing?.whatsappInstance ?? null;
  const tokenEnc = d.whatsappToken
    ? encryptSecret(d.whatsappToken)
    : existing?.whatsappTokenEnc ?? null;
  const clientTokenEnc = d.whatsappClientToken
    ? encryptSecret(d.whatsappClientToken)
    : existing?.whatsappClientTokenEnc ?? null;

  const nextAiHelpEnabled =
    d.aiHelpEnabled !== undefined ? d.aiHelpEnabled : existing?.aiHelpEnabled ?? true;
  const nextDeepseekModel =
    d.deepseekModel ?? existing?.deepseekModel ?? 'deepseek-chat';
  const nextDeepseekApiKeyEnc = d.clearDeepseekApiKey
    ? null
    : d.deepseekApiKey
    ? encryptSecret(d.deepseekApiKey)
    : existing?.deepseekApiKeyEnc ?? null;

  await db
    .insert(platformSettings)
    .values({
      id: 'default',
      notifyWhatsappNumber: nextNotifyPhone,
      notifySenderName: nextSenderName,
      whatsappProvider: nextProvider,
      whatsappApiUrl: nextApiUrl,
      whatsappInstance: nextInstance,
      whatsappTokenEnc: tokenEnc,
      whatsappClientTokenEnc: clientTokenEnc,
      whatsappConnected:
        nextProvider === 'link' ? false : existing?.whatsappConnected ?? false,
      aiHelpEnabled: nextAiHelpEnabled,
      deepseekApiKeyEnc: nextDeepseekApiKeyEnc,
      deepseekModel: nextDeepseekModel,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: platformSettings.id,
      set: {
        notifyWhatsappNumber: nextNotifyPhone,
        notifySenderName: nextSenderName,
        whatsappProvider: nextProvider,
        whatsappApiUrl: nextApiUrl,
        whatsappInstance: nextInstance,
        whatsappTokenEnc: tokenEnc,
        whatsappClientTokenEnc: clientTokenEnc,
        ...(d.whatsappProvider === 'link'
          ? { whatsappConnected: false, whatsappConnectedAt: null }
          : {}),
        aiHelpEnabled: nextAiHelpEnabled,
        deepseekApiKeyEnc: nextDeepseekApiKeyEnc,
        deepseekModel: nextDeepseekModel,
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
