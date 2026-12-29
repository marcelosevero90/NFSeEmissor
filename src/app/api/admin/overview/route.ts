import { NextResponse } from 'next/server';
import { desc, asc, eq, ne, and } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  users,
  companies,
  companyMembers,
  subscriptions,
  plans,
  payments,
  invoices,
  accountants,
  platformSettings,
} from '@/db/schema';
import { requireSuperAdmin } from '@/lib/auth';
import { currentCompetencia } from '@/lib/validators';

export async function GET() {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito ao administrador.' }, { status: 403 });
  }

  const db = await getDb();
  const comp = currentCompetencia();
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const [
    allUsers,
    allCompanies,
    allMembers,
    allSubs,
    allPlans,
    allPayments,
    monthInvoices,
    allAccountants,
    platformSettingRows,
  ] = await Promise.all([
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        emailVerifiedAt: users.emailVerifiedAt,
        isSuperAdmin: users.isSuperAdmin,
        blockedAt: users.blockedAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt)),
    db.select().from(companies).orderBy(desc(companies.createdAt)),
    db.select().from(companyMembers),
    db.select().from(subscriptions).orderBy(desc(subscriptions.createdAt)),
    db.select().from(plans).orderBy(asc(plans.sortOrder)),
    db.select().from(payments).orderBy(desc(payments.createdAt)),
    db
      .select({
        companyId: invoices.companyId,
        status: invoices.status,
      })
      .from(invoices)
      .where(and(eq(invoices.competencia, comp), ne(invoices.status, 'cancelada'))),
    db.select().from(accountants).orderBy(asc(accountants.nomeEscritorio)),
    db.select().from(platformSettings).where(eq(platformSettings.id, 'default')).limit(1),
  ]);

  const planMap = new Map(allPlans.map((p) => [p.id, p]));
  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const companyMap = new Map(allCompanies.map((c) => [c.id, c]));
  const accountantMap = new Map(allAccountants.map((a) => [a.id, a]));

  // Contagem de clientes vinculados por contador
  const clientsCountByAccountant = new Map<string, number>();
  for (const c of allCompanies) {
    if (c.accountantId) {
      clientsCountByAccountant.set(
        c.accountantId,
        (clientsCountByAccountant.get(c.accountantId) ?? 0) + 1
      );
    }
  }

  // Assinatura mais recente por empresa
  const latestSubByCompany = new Map<string, (typeof allSubs)[number]>();
  for (const s of allSubs) {
    if (!latestSubByCompany.has(s.companyId)) {
      latestSubByCompany.set(s.companyId, s);
    }
  }

  // Contagem de notas no mês por empresa
  const invoiceCountByCompany = new Map<string, number>();
  for (const inv of monthInvoices) {
    invoiceCountByCompany.set(inv.companyId, (invoiceCountByCompany.get(inv.companyId) ?? 0) + 1);
  }

  // Dono principal por empresa
  const ownerByCompany = new Map<string, { id: string; name: string; email: string }>();
  for (const m of allMembers) {
    if (!ownerByCompany.has(m.companyId) || m.role === 'owner') {
      const u = userMap.get(m.userId);
      if (u) ownerByCompany.set(m.companyId, { id: u.id, name: u.name, email: u.email });
    }
  }

  // Contagem de empresas por usuário
  const companiesCountByUser = new Map<string, number>();
  for (const m of allMembers) {
    companiesCountByUser.set(m.userId, (companiesCountByUser.get(m.userId) ?? 0) + 1);
  }

  let mrrCents = 0;
  let payingCompanies = 0;
  let trialCompanies = 0;
  let trialExpiringSoon = 0;
  let pastDueCompanies = 0;
  let blockedCompanies = 0;

  const companyRows = allCompanies.map((c) => {
    const sub = latestSubByCompany.get(c.id) ?? null;
    const plan = sub ? planMap.get(sub.planId) : null;
    const owner = ownerByCompany.get(c.id) ?? null;
    const acc = c.accountantId ? accountantMap.get(c.accountantId) ?? null : null;
    const usageMonth = invoiceCountByCompany.get(c.id) ?? 0;

    let daysRemaining: number | null = null;
    let effectiveStatus = sub?.status ?? 'pending';

    if (sub) {
      const diffMs = new Date(sub.currentPeriodEnd).getTime() - now.getTime();
      daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
      if (sub.status === 'trial' && diffMs <= 0) {
        effectiveStatus = 'trial_expired';
      }
    }

    if (c.blockedAt) {
      blockedCompanies += 1;
    }
    if (sub?.status === 'active') {
      payingCompanies += 1;
      mrrCents += plan?.priceCents ?? 0;
    } else if (sub?.status === 'trial') {
      if (effectiveStatus === 'trial_expired') {
        pastDueCompanies += 1;
      } else {
        trialCompanies += 1;
        if (daysRemaining !== null && daysRemaining <= 3) trialExpiringSoon += 1;
      }
    } else if (sub && ['past_due', 'pending', 'cancelled'].includes(sub.status)) {
      pastDueCompanies += 1;
    }

    return {
      id: c.id,
      cnpj: c.cnpj,
      razaoSocial: c.razaoSocial,
      nomeFantasia: c.nomeFantasia,
      cidade: c.cidade,
      uf: c.uf,
      telefone: c.telefone,
      whatsappPadrao: c.whatsappPadrao,
      blockedAt: c.blockedAt ? c.blockedAt.toISOString() : null,
      createdAt: c.createdAt.toISOString(),
      owner,
      accountantId: c.accountantId ?? null,
      accountant: acc
        ? {
            id: acc.id,
            codigo: acc.codigo,
            nomeEscritorio: acc.nomeEscritorio,
            nomeResponsavel: acc.nomeResponsavel,
            email: acc.email,
            documento: acc.documento,
          }
        : null,
      usageMonth,
      subscription: sub
        ? {
            id: sub.id,
            planId: sub.planId,
            planName: plan?.name ?? sub.planId,
            priceCents: plan?.priceCents ?? 0,
            status: sub.status,
            effectiveStatus,
            provider: sub.provider,
            monthlyLimit: sub.monthlyLimit,
            includeOsAgenda: Boolean(sub.includeOsAgenda || sub.status === 'trial'),
            currentPeriodStart: sub.currentPeriodStart.toISOString(),
            currentPeriodEnd: sub.currentPeriodEnd.toISOString(),
            daysRemaining,
          }
        : null,
    };
  });

  let receivedMonthCents = 0;
  let pendingCents = 0;
  for (const p of allPayments) {
    if (p.status === 'paid' && p.paidAt && new Date(p.paidAt) >= monthStart) {
      receivedMonthCents += p.amountCents;
    }
    if (p.status === 'pending' || p.status === 'overdue') {
      pendingCents += p.amountCents;
    }
  }

  const paymentRows = allPayments.map((p) => {
    const c = companyMap.get(p.companyId);
    const plan = planMap.get(p.planId);
    return {
      id: p.id,
      companyId: p.companyId,
      companyName: c ? c.nomeFantasia || c.razaoSocial : 'Empresa removida',
      companyCnpj: c?.cnpj ?? '',
      planId: p.planId,
      planName: plan?.name ?? p.planId,
      amountCents: p.amountCents,
      status: p.status,
      provider: p.provider,
      externalId: p.externalId,
      dueDate: p.dueDate ? p.dueDate.toISOString() : null,
      paidAt: p.paidAt ? p.paidAt.toISOString() : null,
      notes: p.notes,
      createdAt: p.createdAt.toISOString(),
    };
  });

  const userRows = allUsers.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    emailVerifiedAt: u.emailVerifiedAt ? u.emailVerifiedAt.toISOString() : null,
    isSuperAdmin: u.isSuperAdmin,
    blockedAt: u.blockedAt ? u.blockedAt.toISOString() : null,
    createdAt: u.createdAt.toISOString(),
    companiesCount: companiesCountByUser.get(u.id) ?? 0,
  }));

  const accountantRows = allAccountants.map((a) => ({
    id: a.id,
    codigo: a.codigo,
    nomeEscritorio: a.nomeEscritorio,
    nomeResponsavel: a.nomeResponsavel,
    documento: a.documento,
    crc: a.crc,
    email: a.email,
    telefoneWhatsapp: a.telefoneWhatsapp,
    cidade: a.cidade,
    uf: a.uf,
    ativo: a.ativo,
    clientsCount: clientsCountByAccountant.get(a.id) ?? 0,
    createdAt: a.createdAt.toISOString(),
  }));

  return NextResponse.json({
    competencia: comp,
    kpis: {
      mrrCents,
      receivedMonthCents,
      pendingCents,
      totalCompanies: allCompanies.length,
      payingCompanies,
      trialCompanies,
      trialExpiringSoon,
      pastDueCompanies,
      blockedCompanies,
      totalUsers: allUsers.length,
      totalAccountants: allAccountants.length,
      totalInvoicesMonth: monthInvoices.length,
    },
    plans: allPlans.map((p) => ({
      id: p.id,
      name: p.name,
      priceCents: p.priceCents,
      osAgendaAddonCents: p.osAgendaAddonCents ?? 0,
      monthlyLimit: p.monthlyLimit,
    })),
    platformSettings: platformSettingRows[0]
      ? {
          id: platformSettingRows[0].id,
          notifyWhatsappNumber: platformSettingRows[0].notifyWhatsappNumber,
          notifySenderName: platformSettingRows[0].notifySenderName,
          whatsappProvider: platformSettingRows[0].whatsappProvider,
          whatsappApiUrl: platformSettingRows[0].whatsappApiUrl ?? '',
          whatsappInstance: platformSettingRows[0].whatsappInstance ?? '',
          hasWhatsappToken: Boolean(platformSettingRows[0].whatsappTokenEnc),
          hasWhatsappClientToken: Boolean(platformSettingRows[0].whatsappClientTokenEnc),
          whatsappConnected: Boolean(platformSettingRows[0].whatsappConnected),
          aiHelpEnabled: platformSettingRows[0].aiHelpEnabled ?? true,
          hasDeepseekApiKey: Boolean(platformSettingRows[0].deepseekApiKeyEnc),
          deepseekModel: platformSettingRows[0].deepseekModel ?? 'deepseek-chat',
        }
      : {
          id: 'default',
          notifyWhatsappNumber: null,
          notifySenderName: 'Selo NFS Notificações',
          whatsappProvider: 'link',
          whatsappApiUrl: '',
          whatsappInstance: '',
          hasWhatsappToken: false,
          hasWhatsappClientToken: false,
          whatsappConnected: false,
          aiHelpEnabled: true,
          hasDeepseekApiKey: false,
          deepseekModel: 'deepseek-chat',
        },
    companies: companyRows,
    users: userRows,
    accountants: accountantRows,
    payments: paymentRows,
  });
}
