import crypto from 'node:crypto';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SignJWT, jwtVerify } from 'jose';
import { eq, and, desc, ne, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { users, companies, companyMembers, subscriptions, plans, invoices, auditLogs, accountants, staffMembers } from '@/db/schema';
import { newId } from './crypto';
import { currentCompetencia } from './validators';

export const SESSION_COOKIE_NAME = 'selonfs_session';
export const ACCOUNTANT_SESSION_COOKIE_NAME = 'selonfs_accountant_session';
export const STAFF_SESSION_COOKIE_NAME = 'selonfs_staff_session';

function getSessionSecret(): Uint8Array {
  const secret =
    process.env.SESSION_SECRET?.trim() ||
    'selonfs-dev-session-secret-change-in-production-2026';
  return new TextEncoder().encode(secret);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export interface SessionPayload {
  userId: string;
  activeCompanyId: string;
  email: string;
}

export async function createSessionCookie(payload: SessionPayload): Promise<void> {
  const token = await new SignJWT({
    userId: payload.userId,
    activeCompanyId: payload.activeCompanyId,
    email: payload.email,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('14d')
    .sign(getSessionSecret());

  const cookieStore = await cookies();
  const isSecure =
    process.env.VERCEL === '1' ||
    Boolean(process.env.NEXT_PUBLIC_APP_URL?.trim().startsWith('https://'));

  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSession(): Promise<SessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, getSessionSecret());
    if (!payload.userId || !payload.email) return null;
    return {
      userId: String(payload.userId),
      activeCompanyId: String(payload.activeCompanyId ?? ''),
      email: String(payload.email),
    };
  } catch {
    return null;
  }
}

export async function logAudit(input: {
  companyId?: string | null;
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  try {
    const db = await getDb();
    await db.insert(auditLogs).values({
      id: newId('aud'),
      companyId: input.companyId ?? null,
      userId: input.userId ?? null,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? null,
      metadataJson: input.metadata ? JSON.stringify(input.metadata) : null,
    });
  } catch {
    // Auditoria nunca deve quebrar o fluxo principal se houver erro transitório
  }
}

export interface AuthContext {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerifiedAt: Date | null;
    isSuperAdmin: boolean;
    blockedAt: Date | null;
  };
  companies: Array<{
    id: string;
    cnpj: string;
    razaoSocial: string;
    nomeFantasia: string | null;
    cidade: string | null;
    uf: string | null;
    role: string;
    blockedAt: Date | null;
  }>;
  activeCompany: typeof companies.$inferSelect;
  activeRole: string;
  subscription: (typeof subscriptions.$inferSelect & { planName: string; priceCents: number }) | null;
  trialDaysRemaining: number | null;
  isSubscriptionExpired: boolean;
  isReadOnly: boolean;
  hasOsAgenda: boolean;
  hasUsedTrial: boolean;
  usageThisMonth: number;
  competencia: string;
}

export function getAdminEmailList(): string[] {
  return (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  const session = await getSession();
  if (!session) return null;

  const db = await getDb();
  const [[user], memberships] = await Promise.all([
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        emailVerifiedAt: users.emailVerifiedAt,
        isSuperAdmin: users.isSuperAdmin,
        blockedAt: users.blockedAt,
      })
      .from(users)
      .where(eq(users.id, session.userId))
      .limit(1),
    db
      .select({
        role: companyMembers.role,
        company: companies,
      })
      .from(companyMembers)
      .innerJoin(companies, eq(companyMembers.companyId, companies.id))
      .where(eq(companyMembers.userId, session.userId)),
  ]);

  if (!user || user.blockedAt || memberships.length === 0) return null;

  const isSuperAdmin =
    Boolean(user.isSuperAdmin) || getAdminEmailList().includes(user.email.toLowerCase());

  const activeEntry =
    memberships.find((m) => m.company.id === session.activeCompanyId) ?? memberships[0];

  const comp = currentCompetencia();
  const [subRows, [usageRow]] = await Promise.all([
    db
      .select({
        sub: subscriptions,
        planName: plans.name,
        priceCents: plans.priceCents,
      })
      .from(subscriptions)
      .innerJoin(plans, eq(subscriptions.planId, plans.id))
      .where(eq(subscriptions.companyId, activeEntry.company.id))
      .orderBy(desc(subscriptions.createdAt))
      .limit(15),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(invoices)
      .where(
        and(
          eq(invoices.companyId, activeEntry.company.id),
          eq(invoices.competencia, comp),
          ne(invoices.status, 'cancelada')
        )
      ),
  ]);

  const now = new Date();
  const hasUsedTrial = subRows.length > 0;
  const subRow =
    subRows.find(
      (r) =>
        r.sub.status === 'active' &&
        new Date(r.sub.currentPeriodEnd).getTime() > now.getTime()
    ) ??
    subRows.find(
      (r) =>
        r.sub.status === 'trial' &&
        new Date(r.sub.currentPeriodEnd).getTime() > now.getTime()
    ) ??
    subRows.find((r) => r.sub.status !== 'pending') ??
    subRows[0];

  const sub = subRow
    ? {
        ...subRow.sub,
        planName: subRow.planName,
        priceCents: subRow.priceCents,
      }
    : null;

  let trialDaysRemaining: number | null = null;
  let isSubscriptionExpired = false;
  if (!sub) {
    isSubscriptionExpired = true;
  } else if (sub.status === 'active') {
    isSubscriptionExpired = new Date(sub.currentPeriodEnd).getTime() <= now.getTime();
  } else if (sub.status === 'trial') {
    const diffMs = new Date(sub.currentPeriodEnd).getTime() - now.getTime();
    trialDaysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    isSubscriptionExpired = diffMs <= 0;
  } else if (['past_due', 'cancelled', 'pending'].includes(sub.status)) {
    isSubscriptionExpired = true;
  }

  const isReadOnly = isSubscriptionExpired || Boolean(activeEntry.company.blockedAt);
  const hasOsAgenda =
    !isReadOnly && Boolean(sub?.includeOsAgenda || sub?.status === 'trial');

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerifiedAt: user.emailVerifiedAt,
      isSuperAdmin,
      blockedAt: user.blockedAt,
    },
    companies: memberships.map((m) => ({
      id: m.company.id,
      cnpj: m.company.cnpj,
      razaoSocial: m.company.razaoSocial,
      nomeFantasia: m.company.nomeFantasia,
      cidade: m.company.cidade,
      uf: m.company.uf,
      role: m.role,
      blockedAt: m.company.blockedAt,
    })),
    activeCompany: activeEntry.company,
    activeRole: activeEntry.role,
    subscription: sub,
    trialDaysRemaining,
    isSubscriptionExpired,
    isReadOnly,
    hasOsAgenda,
    hasUsedTrial,
    usageThisMonth: Number(usageRow?.count ?? 0),
    competencia: comp,
  };
});

export function requireOsAgendaModule(ctx: AuthContext): NextResponse | null {
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;
  if (!ctx.hasOsAgenda) {
    return NextResponse.json(
      {
        error:
          'Seu plano atual não inclui o módulo de Ordens de Serviço e Agenda. Ative em /planos para usar este recurso.',
      },
      { status: 402 }
    );
  }
  return null;
}

export function requireActiveSubscription(ctx: AuthContext): NextResponse | null {
  if (!ctx.isReadOnly) return null;
  if (ctx.activeCompany.blockedAt) {
    return NextResponse.json(
      {
        error:
          'Esta empresa está em modo somente leitura (acesso suspenso). Você ainda pode consultar e baixar seus XMLs antigos.',
      },
      { status: 403 }
    );
  }
  return NextResponse.json(
    {
      error:
        'Sua assinatura está inativa e a conta está em modo somente leitura (Arquivo Fiscal). Você pode baixar seus XMLs antigos ou reativar um plano em /planos.',
    },
    { status: 402 }
  );
}

export async function requireSuperAdmin(): Promise<AuthContext | null> {
  const ctx = await getAuthContext();
  if (!ctx || !ctx.user.isSuperAdmin) return null;
  return ctx;
}

export interface AccountantSessionPayload {
  accountantId: string;
  email: string;
}

export async function createAccountantSessionCookie(
  payload: AccountantSessionPayload
): Promise<void> {
  const token = await new SignJWT({
    accountantId: payload.accountantId,
    email: payload.email,
    scope: 'accountant',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('14d')
    .sign(getSessionSecret());

  const cookieStore = await cookies();
  const isSecure =
    process.env.VERCEL === '1' ||
    Boolean(process.env.NEXT_PUBLIC_APP_URL?.trim().startsWith('https://'));

  cookieStore.set(ACCOUNTANT_SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearAccountantSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ACCOUNTANT_SESSION_COOKIE_NAME);
}

export async function getAccountantSession(): Promise<AccountantSessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(ACCOUNTANT_SESSION_COOKIE_NAME)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, getSessionSecret());
    if (!payload.accountantId || !payload.email) return null;
    return {
      accountantId: String(payload.accountantId),
      email: String(payload.email),
    };
  } catch {
    return null;
  }
}

export interface AccountantContext {
  accountant: typeof accountants.$inferSelect;
  hasOwnCompanies: boolean;
}

export const getAccountantContext = cache(async (): Promise<AccountantContext | null> => {
  const accSession = await getAccountantSession();
  if (!accSession) return null;

  const db = await getDb();
  const [[accountant], clientSession] = await Promise.all([
    db
      .select()
      .from(accountants)
      .where(and(eq(accountants.id, accSession.accountantId), eq(accountants.ativo, true)))
      .limit(1),
    getSession(),
  ]);

  if (!accountant) return null;

  return {
    accountant,
    hasOwnCompanies: Boolean(clientSession?.activeCompanyId),
  };
});

export interface StaffSessionPayload {
  staffId: string;
  companyId: string;
  email: string;
}

export async function createStaffSessionCookie(payload: StaffSessionPayload): Promise<void> {
  const token = await new SignJWT({
    staffId: payload.staffId,
    companyId: payload.companyId,
    email: payload.email,
    scope: 'staff',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('14d')
    .sign(getSessionSecret());

  const cookieStore = await cookies();
  const isSecure =
    process.env.VERCEL === '1' ||
    Boolean(process.env.NEXT_PUBLIC_APP_URL?.trim().startsWith('https://'));

  cookieStore.set(STAFF_SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure,
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearStaffSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(STAFF_SESSION_COOKIE_NAME);
}

export async function getStaffSession(): Promise<StaffSessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(STAFF_SESSION_COOKIE_NAME)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, getSessionSecret());
    if (!payload.staffId || !payload.companyId || !payload.email) return null;
    return {
      staffId: String(payload.staffId),
      companyId: String(payload.companyId),
      email: String(payload.email),
    };
  } catch {
    return null;
  }
}

export interface StaffContext {
  staff: typeof staffMembers.$inferSelect;
  company: typeof companies.$inferSelect;
}

export const getStaffContext = cache(async (): Promise<StaffContext | null> => {
  const session = await getStaffSession();
  if (!session) return null;

  const db = await getDb();
  const [staffRow] = await db
    .select()
    .from(staffMembers)
    .where(
      and(
        eq(staffMembers.id, session.staffId),
        eq(staffMembers.companyId, session.companyId),
        eq(staffMembers.ativo, true),
        eq(staffMembers.portalEnabled, true)
      )
    )
    .limit(1);

  if (!staffRow) return null;

  const [company] = await db
    .select()
    .from(companies)
    .where(eq(companies.id, staffRow.companyId))
    .limit(1);

  if (!company || company.blockedAt) return null;

  const subRows = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.companyId, company.id))
    .orderBy(desc(subscriptions.createdAt))
    .limit(10);

  const now = Date.now();
  const activeWithOsAgenda = subRows.some(
    (s) =>
      (s.status === 'active' || s.status === 'trial') &&
      new Date(s.currentPeriodEnd).getTime() > now &&
      (s.includeOsAgenda || s.status === 'trial')
  );

  if (!activeWithOsAgenda) return null;

  return { staff: staffRow, company };
});
