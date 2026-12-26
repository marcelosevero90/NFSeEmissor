import { NextResponse } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  users,
  authTokens,
  companies,
  companyMembers,
  plans,
  subscriptions,
  servicePresets,
} from '@/db/schema';
import { newId, randomSixDigitCode, randomToken, sha256Hex } from '@/lib/crypto';
import { hashPassword, createSessionCookie, logAudit, getAdminEmailList } from '@/lib/auth';
import { registerSchema, onlyDigits } from '@/lib/validators';
import { sendEmail, buildVerificationEmailHtml } from '@/lib/notifications/email';
import { checkTrialEligibility } from '@/lib/billing/trial-eligibility';

function getAppUrl(req: Request): string {
  const envUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (envUrl) return envUrl.replace(/\/$/, '');
  const origin = req.headers.get('origin');
  if (origin) return origin.replace(/\/$/, '');
  return 'http://localhost:3010';
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const db = await getDb();

    const [existingUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, data.email))
      .limit(1);

    if (existingUser) {
      return NextResponse.json({ error: 'Já existe uma conta cadastrada com este e-mail.' }, { status: 409 });
    }

    const targetPlanId = data.planId === 'trial' ? 'start' : data.planId;
    const [plan] = await db.select().from(plans).where(eq(plans.id, targetPlanId)).limit(1);
    const chosenPlan = plan ?? { id: 'start', monthlyLimit: 20, name: 'Start' };

    const [adminCountRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.isSuperAdmin, true));
    const isFirstAdmin = Number(adminCountRow?.count ?? 0) === 0;
    const isSuperAdmin =
      isFirstAdmin || getAdminEmailList().includes(data.email.toLowerCase());

    const userId = newId('usr');
    const companyId = newId('cmp');
    const now = new Date();
    const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    await db.insert(users).values({
      id: userId,
      name: data.name,
      email: data.email,
      passwordHash: hashPassword(data.password),
      emailVerifiedAt: null,
      isSuperAdmin,
    });

    await db.insert(companies).values({
      id: companyId,
      cnpj: onlyDigits(data.cnpj),
      razaoSocial: data.razaoSocial,
      nomeFantasia: data.nomeFantasia || data.razaoSocial,
      inscricaoMunicipal: data.inscricaoMunicipal || null,
      cnaePrincipal: data.cnaePrincipal || null,
      regimeTributario: data.regimeTributario,
      email: data.email,
      telefone: onlyDigits(data.telefone) || null,
      cep: onlyDigits(data.cep) || null,
      logradouro: data.logradouro || null,
      numero: data.numero || null,
      complemento: data.complemento || null,
      bairro: data.bairro || null,
      cidade: data.cidade || null,
      uf: data.uf?.toUpperCase() || null,
      codIbge: data.codIbge || null,
      aliquotaIssPadrao: 2.0,
      ambienteFiscal: 'homologacao',
      whatsappPadrao: onlyDigits(data.telefone) || null,
      lgpdAceitoEm: now,
      lgpdVersao: '2026.1',
    });

    await db.insert(companyMembers).values({
      id: newId('mem'),
      companyId,
      userId,
      role: 'owner',
    });

    // Trava: 1 período de 7 dias grátis por CNPJ (mesmo se criar outro e-mail)
    const trialCheck = await checkTrialEligibility({ cnpj: onlyDigits(data.cnpj) });
    await db.insert(subscriptions).values(
      trialCheck.eligible
        ? {
            id: newId('sub'),
            companyId,
            planId: chosenPlan.id,
            status: 'trial',
            provider: 'sandbox',
            monthlyLimit: Math.min(5, chosenPlan.monthlyLimit),
            currentPeriodStart: now,
            currentPeriodEnd: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
          }
        : {
            id: newId('sub'),
            companyId,
            planId: chosenPlan.id,
            status: 'pending',
            provider: 'sandbox',
            monthlyLimit: 0,
            currentPeriodStart: now,
            currentPeriodEnd: now,
          }
    );

    // Cria um serviço favorito inicial pronto para facilitar a 1ª emissão
    await db.insert(servicePresets).values({
      id: newId('srv'),
      companyId,
      nome: 'Prestação de serviço padrão',
      codigoLc116: '17.01',
      codigoNbs: '1.1401.10.00',
      cnae: data.cnaePrincipal || '7020-4/00',
      descricaoPadrao: 'Prestação de serviços profissionais referente à competência atual.',
      valorSugerido: 0,
      aliquotaIss: 2.0,
      issRetido: false,
      favorito: true,
    });

    // Gera código e link de validação de e-mail
    const code = randomSixDigitCode();
    const rawToken = randomToken(24);
    await db.insert(authTokens).values({
      id: newId('tok'),
      userId,
      type: 'email_verify',
      tokenHash: sha256Hex(rawToken),
      code,
      expiresAt: new Date(periodEnd.getTime() - 29 * 24 * 60 * 60 * 1000), // 24h
    });

    const verifyUrl = `${getAppUrl(req)}/verificar-email?token=${encodeURIComponent(rawToken)}`;
    const emailRes = await sendEmail({
      to: data.email,
      subject: 'Selo NFS — Confirme seu e-mail de acesso',
      html: buildVerificationEmailHtml(data.name, code, verifyUrl),
      text: `Seu código de confirmação Selo NFS é: ${code}. Ou acesse: ${verifyUrl}`,
      devHint: `Código: ${code} | Link: ${verifyUrl}`,
    });

    await createSessionCookie({
      userId,
      activeCompanyId: companyId,
      email: data.email,
    });

    await logAudit({
      companyId,
      userId,
      action: 'REGISTER_ACCOUNT',
      entity: 'user',
      entityId: userId,
      metadata: { cnpj: data.cnpj, planId: chosenPlan.id, lgpdVersao: '2026.1' },
    });

    return NextResponse.json(
      {
        ok: true,
        userId,
        companyId,
        trialGranted: trialCheck.eligible,
        emailProvider: emailRes.provider,
        devCode: emailRes.provider === 'dev_log' ? code : undefined,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('Erro em /api/auth/register:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro interno ao criar conta.' },
      { status: 500 }
    );
  }
}
