import { NextResponse } from 'next/server';
import { eq, desc } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { companies, subscriptions, plans, payments, accountants } from '@/db/schema';
import { requireSuperAdmin, logAudit } from '@/lib/auth';
import { newId } from '@/lib/crypto';

const schema = z.object({
  planId: z.enum(['start', 'pro', 'business', 'corporativo', 'teste_1_real']).optional(),
  status: z.enum(['trial', 'active', 'past_due', 'pending', 'cancelled']).optional(),
  monthlyLimit: z.coerce.number().int().min(1).max(10000).optional(),
  extendDays: z.coerce.number().int().min(1).max(365).optional(),
  includeOsAgenda: z.boolean().optional(),
  blocked: z.boolean().optional(),
  recordPayment: z.boolean().optional(),
  amountCents: z.coerce.number().int().min(0).optional(),
  provider: z.enum(['mercadopago', 'pix_manual', 'boleto', 'sandbox']).optional(),
  notes: z.string().max(300).optional(),
  accountantId: z.string().nullable().optional(),
  syncContadorEmail: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito ao administrador.' }, { status: 403 });
  }

  const { id: companyId } = await context.params;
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
  const [company] = await db.select().from(companies).where(eq(companies.id, companyId)).limit(1);
  if (!company) {
    return NextResponse.json({ error: 'Empresa não encontrada.' }, { status: 404 });
  }

  const now = new Date();

  if (d.accountantId !== undefined) {
    const trimmed = d.accountantId === null ? '' : d.accountantId.trim();
    if (!trimmed) {
      await db
        .update(companies)
        .set({ accountantId: null, updatedAt: now })
        .where(eq(companies.id, companyId));
    } else {
      const [acc] = await db
        .select()
        .from(accountants)
        .where(eq(accountants.id, trimmed))
        .limit(1);
      if (!acc) {
        return NextResponse.json({ error: 'Contador não encontrado.' }, { status: 404 });
      }
      await db
        .update(companies)
        .set({
          accountantId: acc.id,
          ...(d.syncContadorEmail !== false && !company.contadorEmail
            ? { contadorEmail: acc.email }
            : {}),
          updatedAt: now,
        })
        .where(eq(companies.id, companyId));
    }
  }

  if (typeof d.blocked === 'boolean') {
    await db
      .update(companies)
      .set({ blockedAt: d.blocked ? now : null, updatedAt: now })
      .where(eq(companies.id, companyId));
  }

  const [latestSub] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.companyId, companyId))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1);

  const chosenPlanId = d.planId ?? latestSub?.planId ?? 'start';
  const [plan] = await db.select().from(plans).where(eq(plans.id, chosenPlanId)).limit(1);

  let subscriptionId = latestSub?.id;

  if (d.planId || d.status || d.monthlyLimit || d.extendDays || typeof d.includeOsAgenda === 'boolean') {
    const baseEnd =
      latestSub && new Date(latestSub.currentPeriodEnd) > now
        ? new Date(latestSub.currentPeriodEnd)
        : now;
    const nextEnd = d.extendDays
      ? new Date(baseEnd.getTime() + d.extendDays * 24 * 60 * 60 * 1000)
      : latestSub?.currentPeriodEnd ?? new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const nextLimit =
      d.monthlyLimit ??
      (d.planId && plan ? (d.status === 'trial' ? 5 : plan.monthlyLimit) : latestSub?.monthlyLimit ?? 20);

    const nextIncludeOsAgenda =
      typeof d.includeOsAgenda === 'boolean'
        ? d.includeOsAgenda
        : latestSub?.includeOsAgenda ?? false;

    if (latestSub) {
      await db
        .update(subscriptions)
        .set({
          planId: chosenPlanId,
          status: d.status ?? latestSub.status,
          monthlyLimit: nextLimit,
          includeOsAgenda: nextIncludeOsAgenda,
          currentPeriodEnd: nextEnd,
          updatedAt: now,
        })
        .where(eq(subscriptions.id, latestSub.id));
    } else {
      subscriptionId = newId('sub');
      await db.insert(subscriptions).values({
        id: subscriptionId,
        companyId,
        planId: chosenPlanId,
        status: d.status ?? 'active',
        provider: d.provider ?? 'pix_manual',
        monthlyLimit: nextLimit,
        includeOsAgenda: nextIncludeOsAgenda,
        currentPeriodStart: now,
        currentPeriodEnd: nextEnd,
      });
    }
  }

  if (d.recordPayment && plan) {
    await db.insert(payments).values({
      id: newId('pay'),
      companyId,
      subscriptionId: subscriptionId ?? null,
      planId: chosenPlanId,
      amountCents: d.amountCents ?? plan.priceCents,
      status: 'paid',
      provider: d.provider ?? 'pix_manual',
      dueDate: now,
      paidAt: now,
      notes: d.notes || 'Pagamento registrado pelo painel admin',
    });
  }

  await logAudit({
    companyId,
    userId: ctx.user.id,
    action: 'ADMIN_UPDATE_COMPANY',
    entity: 'company',
    entityId: companyId,
    metadata: d as Record<string, unknown>,
  });

  return NextResponse.json({ ok: true });
}
