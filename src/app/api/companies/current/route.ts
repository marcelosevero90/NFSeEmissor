import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies } from '@/db/schema';
import { getAuthContext, logAudit } from '@/lib/auth';
import { encryptSecret } from '@/lib/crypto';
import { onlyDigits } from '@/lib/validators';

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  return NextResponse.json({
    ...ctx.activeCompany,
    certificadoPfxEnc: undefined,
    certificadoSenhaEnc: undefined,
    temCertificado: Boolean(ctx.activeCompany.certificadoPfxEnc),
  });
}

export async function PATCH(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

    const body = (await req.json()) as Record<string, unknown>;
    const db = await getDb();

    const updates: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    const strFields: Array<[string, string]> = [
      ['razaoSocial', 'razaoSocial'],
      ['nomeFantasia', 'nomeFantasia'],
      ['inscricaoMunicipal', 'inscricaoMunicipal'],
      ['cnaePrincipal', 'cnaePrincipal'],
      ['regimeTributario', 'regimeTributario'],
      ['email', 'email'],
      ['logradouro', 'logradouro'],
      ['numero', 'numero'],
      ['complemento', 'complemento'],
      ['bairro', 'bairro'],
      ['cidade', 'cidade'],
      ['uf', 'uf'],
      ['codIbge', 'codIbge'],
      ['serieRps', 'serieRps'],
      ['ambienteFiscal', 'ambienteFiscal'],
      ['contadorEmail', 'contadorEmail'],
    ];
    for (const [inputKey, colKey] of strFields) {
      if (inputKey in body) {
        const val = String(body[inputKey] ?? '').trim();
        updates[colKey] = val === '' ? null : inputKey === 'uf' ? val.toUpperCase().slice(0, 2) : val;
      }
    }

    if ('telefone' in body) updates.telefone = onlyDigits(String(body.telefone ?? '')) || null;
    if ('cep' in body) updates.cep = onlyDigits(String(body.cep ?? '')) || null;
    if ('whatsappPadrao' in body) updates.whatsappPadrao = onlyDigits(String(body.whatsappPadrao ?? '')) || null;
    if ('proximoNumeroRps' in body && Number(body.proximoNumeroRps) >= 1) {
      updates.proximoNumeroRps = Math.floor(Number(body.proximoNumeroRps));
    }
    if ('aliquotaIssPadrao' in body) {
      updates.aliquotaIssPadrao = Math.max(0, Math.min(5, Number(body.aliquotaIssPadrao) || 0));
    }

    // Upload de certificado digital A1 (.pfx) criptografado com AES-256-GCM
    if (body.certificadoPfxBase64 && typeof body.certificadoPfxBase64 === 'string') {
      updates.certificadoPfxEnc = encryptSecret(body.certificadoPfxBase64);
      updates.certificadoNome = String(body.certificadoNome ?? 'certificado-a1.pfx');
      if (body.certificadoSenha && typeof body.certificadoSenha === 'string') {
        updates.certificadoSenhaEnc = encryptSecret(body.certificadoSenha);
      }
      if (body.certificadoValidade && typeof body.certificadoValidade === 'string') {
        const parsedDate = new Date(body.certificadoValidade);
        if (!Number.isNaN(parsedDate.getTime())) {
          updates.certificadoValidade = parsedDate;
        }
      }
    }

    await db.update(companies).set(updates).where(eq(companies.id, ctx.activeCompany.id));

    await logAudit({
      companyId: ctx.activeCompany.id,
      userId: ctx.user.id,
      action: body.certificadoPfxBase64 ? 'UPLOAD_CERTIFICADO_A1' : 'UPDATE_COMPANY_SETTINGS',
      entity: 'company',
      entityId: ctx.activeCompany.id,
      metadata: { fields: Object.keys(updates).filter((k) => !k.includes('Enc')) },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Erro em PATCH /api/companies/current:', err);
    return NextResponse.json({ error: 'Erro ao atualizar configurações da empresa.' }, { status: 500 });
  }
}
