import { redirect } from 'next/navigation';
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
      }}
    >
      {children}
    </AppShell>
  );
}
