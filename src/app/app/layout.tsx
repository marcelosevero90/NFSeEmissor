import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { platformSettings } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getAuthContext();
  if (!ctx) {
    redirect('/login');
  }

  const certDaysRemaining = ctx.activeCompany.certificadoValidade
    ? Math.ceil(
        (new Date(ctx.activeCompany.certificadoValidade).getTime() - Date.now()) /
          (1000 * 60 * 60 * 24)
      )
    : null;

  let aiHelpAvailable = false;
  try {
    const db = await getDb();
    const [pset] = await db
      .select({
        aiHelpEnabled: platformSettings.aiHelpEnabled,
        deepseekApiKeyEnc: platformSettings.deepseekApiKeyEnc,
      })
      .from(platformSettings)
      .where(eq(platformSettings.id, 'default'))
      .limit(1);
    aiHelpAvailable = Boolean(pset?.aiHelpEnabled && pset?.deepseekApiKeyEnc);
  } catch {
    aiHelpAvailable = false;
  }

  return (
    <AppShell
      context={{
        user: {
          id: ctx.user.id,
          name: ctx.user.name,
          email: ctx.user.email,
          emailVerifiedAt: ctx.user.emailVerifiedAt
            ? ctx.user.emailVerifiedAt.toISOString()
            : null,
          isSuperAdmin: ctx.user.isSuperAdmin,
        },
        companies: ctx.companies.map((c) => ({
          id: c.id,
          cnpj: c.cnpj,
          razaoSocial: c.razaoSocial,
          nomeFantasia: c.nomeFantasia,
          cidade: c.cidade,
          uf: c.uf,
          role: c.role,
        })),
        activeCompany: {
          id: ctx.activeCompany.id,
          cnpj: ctx.activeCompany.cnpj,
          razaoSocial: ctx.activeCompany.razaoSocial,
          nomeFantasia: ctx.activeCompany.nomeFantasia,
          ambienteFiscal: ctx.activeCompany.ambienteFiscal,
          blocked: Boolean(ctx.activeCompany.blockedAt),
          certDaysRemaining,
        },
        subscription: ctx.subscription
          ? {
              planName: ctx.subscription.planName,
              status: ctx.subscription.status,
              monthlyLimit: ctx.subscription.monthlyLimit,
            }
          : null,
        trialDaysRemaining: ctx.trialDaysRemaining,
        isSubscriptionExpired: ctx.isSubscriptionExpired,
        isReadOnly: ctx.isReadOnly,
        hasOsAgenda: ctx.hasOsAgenda,
        usageThisMonth: ctx.usageThisMonth,
        aiHelpAvailable,
      }}
    >
      {children}
    </AppShell>
  );
}
