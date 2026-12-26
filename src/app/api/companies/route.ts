import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { companies, companyMembers, subscriptions, servicePresets } from '@/db/schema';
import { getAuthContext, createSessionCookie, logAudit, requireActiveSubscription } from '@/lib/auth';
import { newId } from '@/lib/crypto';
import { companySchema, onlyDigits } from '@/lib/validators';
import { checkTrialEligibility } from '@/lib/billing/trial-eligibility';

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  return NextResponse.json({
    companies: ctx.companies,
    activeCompanyId: ctx.activeCompany.id,
  });
}

export async function POST(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    const blocked = requireActiveSubscription(ctx);
    if (blocked) return blocked;

    const body = await req.json();
    const parsed = companySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Dados da empresa inválidos.' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const db = await getDb();
    const companyId = newId('cmp');
    const now = new Date();

    await db.insert(companies).values({
      id: companyId,
      cnpj: onlyDigits(d.cnpj),
      razaoSocial: d.razaoSocial,
      nomeFantasia: d.nomeFantasia || d.razaoSocial,
      inscricaoMunicipal: d.inscricaoMunicipal || null,
      cnaePrincipal: d.cnaePrincipal || null,
      regimeTributario: d.regimeTributario,
      email: d.email || ctx.user.email,
      telefone: onlyDigits(d.telefone) || null,
      cep: onlyDigits(d.cep) || null,
      logradouro: d.logradouro || null,
      numero: d.numero || null,
      complemento: d.complemento || null,
      bairro: d.bairro || null,
      cidade: d.cidade || null,
      uf: d.uf?.toUpperCase() || null,
      codIbge: d.codIbge || null,
      serieRps: d.serieRps,
      proximoNumeroRps: d.proximoNumeroRps,
      aliquotaIssPadrao: d.aliquotaIssPadrao,
      ambienteFiscal: d.ambienteFiscal,
      contadorEmail: d.contadorEmail || null,
      whatsappPadrao: onlyDigits(d.whatsappPadrao) || null,
      lgpdAceitoEm: now,
      lgpdVersao: '2026.1',
    });

    await db.insert(companyMembers).values({
      id: newId('mem'),
      companyId,
      userId: ctx.user.id,
      role: 'owner',
    });

    // Trava: 1 período de 7 dias grátis por conta e por CNPJ
    const trialCheck = await checkTrialEligibility({
      userId: ctx.user.id,
      cnpj: onlyDigits(d.cnpj),
    });

    await db.insert(subscriptions).values(
      trialCheck.eligible
        ? {
            id: newId('sub'),
            companyId,
            planId: 'start',
            status: 'trial',
            provider: 'sandbox',
            monthlyLimit: 5,
            currentPeriodStart: now,
            currentPeriodEnd: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
          }
        : {
            id: newId('sub'),
            companyId,
            planId: 'start',
            status: 'pending',
            provider: 'sandbox',
            monthlyLimit: 0,
            currentPeriodStart: now,
            currentPeriodEnd: now,
          }
    );

    await db.insert(servicePresets).values({
      id: newId('srv'),
      companyId,
      nome: 'Prestação de serviço padrão',
      codigoLc116: '17.01',
      codigoNbs: '1.1401.10.00',
      cnae: d.cnaePrincipal || '7020-4/00',
      descricaoPadrao: 'Prestação de serviços profissionais.',
      valorSugerido: 0,
      aliquotaIss: d.aliquotaIssPadrao,
      favorito: true,
    });

    await createSessionCookie({
      userId: ctx.user.id,
      activeCompanyId: companyId,
      email: ctx.user.email,
    });

    await logAudit({
      companyId,
      userId: ctx.user.id,
      action: 'CREATE_COMPANY',
      entity: 'company',
      entityId: companyId,
      metadata: { cnpj: d.cnpj },
    });

    return NextResponse.json(
      {
        ok: true,
        companyId,
        trialGranted: trialCheck.eligible,
        redirectUrl: trialCheck.eligible ? '/app' : '/planos',
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('Erro em POST /api/companies:', err);
    return NextResponse.json({ error: 'Erro ao cadastrar empresa.' }, { status: 500 });
  }
}
