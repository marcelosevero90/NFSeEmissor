import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies, accountants } from '@/db/schema';
import { getAuthContext, logAudit, requireActiveSubscription } from '@/lib/auth';
import { encryptSecret, randomToken } from '@/lib/crypto';
import { onlyDigits, formatCnpj } from '@/lib/validators';
import { parsePfxCertificate } from '@/lib/fiscal/cert';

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
    const blocked = requireActiveSubscription(ctx);
    if (blocked) return blocked;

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
      ['pixTipoChave', 'pixTipoChave'],
      ['pixChave', 'pixChave'],
      ['pixTitular', 'pixTitular'],
      ['observacaoPadrao', 'observacaoPadrao'],
    ];
    for (const [inputKey, colKey] of strFields) {
      if (inputKey in body) {
        const val = String(body[inputKey] ?? '').trim();
        updates[colKey] = val === '' ? null : inputKey === 'uf' ? val.toUpperCase().slice(0, 2) : val;
      }
    }

    if ('pixIncluirPadrao' in body) updates.pixIncluirPadrao = Boolean(body.pixIncluirPadrao);
    if ('contadorAutoEnviar' in body) updates.contadorAutoEnviar = Boolean(body.contadorAutoEnviar);
    if ('limiteAnualCustom' in body) {
      const raw = body.limiteAnualCustom;
      if (raw === '' || raw === null || raw === undefined) {
        updates.limiteAnualCustom = null;
      } else {
        const n = Number(raw);
        updates.limiteAnualCustom = Number.isFinite(n) && n > 0 ? n : null;
      }
    }

    let generatedContadorToken: string | null = null;
    if (body.gerarContadorToken === true) {
      generatedContadorToken = randomToken(20);
      updates.contadorToken = generatedContadorToken;
    }

    let linkedAccountant: {
      id: string;
      codigo: string;
      nomeEscritorio: string;
      documento: string;
      crc: string | null;
      email: string;
      telefoneWhatsapp: string | null;
      cidade: string | null;
      uf: string | null;
    } | null | undefined = undefined;
    if ('accountantId' in body) {
      const rawAccId = body.accountantId ? String(body.accountantId).trim() : '';
      if (!rawAccId) {
        updates.accountantId = null;
        linkedAccountant = null;
      } else {
        const [acc] = await db
          .select({
            id: accountants.id,
            codigo: accountants.codigo,
            nomeEscritorio: accountants.nomeEscritorio,
            documento: accountants.documento,
            crc: accountants.crc,
            email: accountants.email,
            telefoneWhatsapp: accountants.telefoneWhatsapp,
            cidade: accountants.cidade,
            uf: accountants.uf,
          })
          .from(accountants)
          .where(and(eq(accountants.id, rawAccId), eq(accountants.ativo, true)))
          .limit(1);
        if (!acc) {
          return NextResponse.json(
            { error: 'Contador não encontrado ou inativo.' },
            { status: 404 }
          );
        }
        updates.accountantId = acc.id;
        linkedAccountant = acc;
        if (body.syncContadorEmail !== false && !ctx.activeCompany.contadorEmail) {
          updates.contadorEmail = acc.email;
        }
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

    // Upload de certificado digital A1 (.pfx) validado e criptografado com AES-256-GCM
    let certInfo: { filename: string; subjectCn: string; validUntil: string; isExpired: boolean } | null = null;
    if (body.certificadoPfxBase64 && typeof body.certificadoPfxBase64 === 'string') {
      if (body.certificadoPfxBase64.length > 600_000) {
        return NextResponse.json(
          { error: 'Arquivo do Certificado Digital A1 muito grande. Envie um arquivo .pfx/.p12 válido (até ~450 KB).' },
          { status: 400 }
        );
      }
      const certPass = typeof body.certificadoSenha === 'string' ? body.certificadoSenha : '';
      let parsedCert;
      try {
        parsedCert = parsePfxCertificate(body.certificadoPfxBase64, certPass);
      } catch (certErr) {
        return NextResponse.json(
          { error: certErr instanceof Error ? certErr.message : 'Certificado A1 inválido.' },
          { status: 400 }
        );
      }
      if (parsedCert.isExpired) {
        return NextResponse.json(
          {
            error: `Este certificado venceu em ${parsedCert.validUntil.toLocaleDateString('pt-BR')}. Envie um certificado A1 válido.`,
          },
          { status: 400 }
        );
      }
      const companyCnpj = onlyDigits(ctx.activeCompany.cnpj);
      if (parsedCert.cnpjFromCert) {
        const certCnpj = onlyDigits(parsedCert.cnpjFromCert);
        if (certCnpj.length === 14 && companyCnpj.length === 14 && certCnpj.slice(0, 8) !== companyCnpj.slice(0, 8)) {
          return NextResponse.json(
            {
              error: `Este Certificado Digital A1 pertence ao CNPJ ${formatCnpj(certCnpj)}, que não corresponde à empresa ativa (${formatCnpj(companyCnpj)}). Selecione a empresa correta no topo ou envie o certificado deste CNPJ.`,
            },
            { status: 400 }
          );
        }
      }
      const filename = String(body.certificadoNome ?? 'certificado-a1.pfx');
      updates.certificadoPfxEnc = encryptSecret(body.certificadoPfxBase64);
      updates.certificadoNome = filename;
      updates.certificadoSenhaEnc = encryptSecret(certPass);
      updates.certificadoValidade = parsedCert.validUntil;
      updates.certAlertaUltimoNivel = null;
      certInfo = {
        filename,
        subjectCn: parsedCert.subjectCn,
        validUntil: parsedCert.validUntil.toISOString(),
        isExpired: parsedCert.isExpired,
      };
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

    return NextResponse.json({
      ok: true,
      certificate: certInfo,
      contadorToken: generatedContadorToken,
      linkedAccountant,
    });
  } catch (err) {
    console.error('Erro em PATCH /api/companies/current:', err);
    return NextResponse.json({ error: 'Erro ao atualizar configurações da empresa.' }, { status: 500 });
  }
}
