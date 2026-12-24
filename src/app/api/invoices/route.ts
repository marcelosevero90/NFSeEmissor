import { NextResponse } from 'next/server';
import { eq, and, desc } from 'drizzle-orm';
import { getDb } from '@/db';
import { invoices, customers, companies } from '@/db/schema';
import { getAuthContext, logAudit } from '@/lib/auth';
import { newId, randomToken, decryptSecret } from '@/lib/crypto';
import { emitInvoiceSchema, currentCompetencia, formatBRL } from '@/lib/validators';
import { emitirNfse } from '@/lib/fiscal/provider';
import { generateDanfsePdf } from '@/lib/fiscal/danfse-pdf';
import { saveXmlToStorage, buildSearchableXmlFileName } from '@/lib/storage/drive';
import {
  sendEmail,
  buildInvoiceEmailHtml,
  buildInvoiceEmailText,
  type EmailAttachment,
} from '@/lib/notifications/email';
import {
  buildNfseWhatsappMessage,
  buildWhatsappShareUrl,
  sendWhatsappInvoiceLink,
} from '@/lib/notifications/whatsapp';

function getAppUrl(req: Request): string {
  const envUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (envUrl) return envUrl.replace(/\/$/, '');
  const origin = req.headers.get('origin');
  if (origin) return origin.replace(/\/$/, '');
  return 'http://localhost:3010';
}

export async function GET(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const comp = searchParams.get('competencia');
  const q = (searchParams.get('q') ?? '').trim().toLowerCase();

  const db = await getDb();
  const rows = await db
    .select({
      id: invoices.id,
      numero: invoices.numero,
      serie: invoices.serie,
      chaveAcesso: invoices.chaveAcesso,
      codigoVerificacao: invoices.codigoVerificacao,
      competencia: invoices.competencia,
      status: invoices.status,
      ambiente: invoices.ambiente,
      provedorFiscal: invoices.provedorFiscal,
      customerId: invoices.customerId,
      tomadorNome: invoices.tomadorNome,
      tomadorDocumento: invoices.tomadorDocumento,
      tomadorEmail: invoices.tomadorEmail,
      tomadorWhatsapp: invoices.tomadorWhatsapp,
      codigoLc116: invoices.codigoLc116,
      codigoNbs: invoices.codigoNbs,
      discriminacao: invoices.discriminacao,
      informacoesComplementares: invoices.informacoesComplementares,
      valorServicos: invoices.valorServicos,
      aliquotaIss: invoices.aliquotaIss,
      valorIss: invoices.valorIss,
      issRetido: invoices.issRetido,
      valorLiquido: invoices.valorLiquido,
      xmlStorageProvider: invoices.xmlStorageProvider,
      publicToken: invoices.publicToken,
      whatsappEnviadoEm: invoices.whatsappEnviadoEm,
      emailEnviadoEm: invoices.emailEnviadoEm,
      emitidoEm: invoices.emitidoEm,
      canceladoEm: invoices.canceladoEm,
      motivoCancelamento: invoices.motivoCancelamento,
    })
    .from(invoices)
    .where(
      comp
        ? and(eq(invoices.companyId, ctx.activeCompany.id), eq(invoices.competencia, comp))
        : eq(invoices.companyId, ctx.activeCompany.id)
    )
    .orderBy(desc(invoices.numero));

  const filtered = q
    ? rows.filter(
        (r) =>
          String(r.numero).includes(q) ||
          r.tomadorNome.toLowerCase().includes(q) ||
          r.tomadorDocumento.includes(q.replace(/\D/g, '') || q) ||
          r.discriminacao.toLowerCase().includes(q)
      )
    : rows;

  return NextResponse.json({ invoices: filtered });
}

export async function POST(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

    const body = await req.json();
    const parsed = emitInvoiceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Dados da nota inválidos.' },
        { status: 400 }
      );
    }

    if (ctx.activeCompany.blockedAt) {
      return NextResponse.json(
        { error: 'Esta empresa está com emissão suspensa. Entre em contato com o suporte.' },
        { status: 403 }
      );
    }

    const d = parsed.data;
    const sub = ctx.subscription;
    if (!sub || !['active', 'trial'].includes(sub.status)) {
      return NextResponse.json(
        { error: 'Sua assinatura está pendente. Escolha um plano para continuar emitindo notas.' },
        { status: 402 }
      );
    }
    if (sub.status === 'trial' && new Date(sub.currentPeriodEnd).getTime() <= Date.now()) {
      return NextResponse.json(
        { error: 'Seu período de 7 dias grátis terminou. Escolha um plano em /planos para continuar emitindo notas.' },
        { status: 402 }
      );
    }
    if (ctx.usageThisMonth >= sub.monthlyLimit) {
      return NextResponse.json(
        {
          error: `Você atingiu o limite mensal de ${sub.monthlyLimit} notas do seu plano. Faça upgrade em Planos para emitir mais.`,
        },
        { status: 402 }
      );
    }

    const db = await getDb();
    const [customer] = await db
      .select()
      .from(customers)
      .where(and(eq(customers.id, d.customerId), eq(customers.companyId, ctx.activeCompany.id)))
      .limit(1);

    if (!customer) {
      return NextResponse.json({ error: 'Cliente tomador não encontrado.' }, { status: 404 });
    }

    const competencia = d.competencia || currentCompetencia();
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const valorIss = round2((d.valorServicos * d.aliquotaIss) / 100);
    const valorIr = round2((d.valorServicos * d.aliquotaIr) / 100);
    const valorPis = round2((d.valorServicos * d.aliquotaPis) / 100);
    const valorCofins = round2((d.valorServicos * d.aliquotaCofins) / 100);
    const valorCsll = round2((d.valorServicos * d.aliquotaCsll) / 100);
    const valorInss = round2((d.valorServicos * d.aliquotaInss) / 100);
    const totalRetencoes =
      (d.issRetido ? valorIss : 0) + valorIr + valorPis + valorCofins + valorCsll + valorInss;
    const valorLiquido = round2(Math.max(0, d.valorServicos - totalRetencoes));

    const numeroNota = ctx.activeCompany.proximoNumeroRps || 1;
    const emitidoEm = new Date();
    const ambiente =
      ctx.activeCompany.ambienteFiscal === 'producao' ? 'producao' : 'homologacao';

    const certCreds =
      ctx.activeCompany.certificadoPfxEnc && ctx.activeCompany.certificadoSenhaEnc
        ? {
            pfxBase64: decryptSecret(ctx.activeCompany.certificadoPfxEnc),
            senha: decryptSecret(ctx.activeCompany.certificadoSenhaEnc),
          }
        : null;

    const fiscalRes = await emitirNfse(
      {
        numero: numeroNota,
        serie: ctx.activeCompany.serieRps || '1',
        ambiente,
        emitidoEmIso: emitidoEm.toISOString(),
        competencia,
        prestador: {
          cnpj: ctx.activeCompany.cnpj,
          razaoSocial: ctx.activeCompany.razaoSocial,
          nomeFantasia: ctx.activeCompany.nomeFantasia,
          inscricaoMunicipal: ctx.activeCompany.inscricaoMunicipal,
          regimeTributario: ctx.activeCompany.regimeTributario,
          cidade: ctx.activeCompany.cidade,
          uf: ctx.activeCompany.uf,
          codIbge: ctx.activeCompany.codIbge,
          cep: ctx.activeCompany.cep,
          logradouro: ctx.activeCompany.logradouro,
          numero: ctx.activeCompany.numero,
          bairro: ctx.activeCompany.bairro,
        },
        tomador: {
          tipoPessoa: customer.tipoPessoa,
          documento: customer.documento,
          nome: customer.nome,
          email: customer.email,
          telefone: customer.telefoneWhatsapp,
          cidade: customer.cidade,
          uf: customer.uf,
          codIbge: customer.codIbge,
          cep: customer.cep,
          logradouro: customer.logradouro,
          numero: customer.numero,
          bairro: customer.bairro,
        },
        servico: {
          codigoLc116: d.codigoLc116,
          codigoNbs: d.codigoNbs,
          discriminacao: d.discriminacao,
          informacoesComplementares: d.informacoesComplementares || null,
          valorServicos: d.valorServicos,
          aliquotaIss: d.aliquotaIss,
          valorIss,
          issRetido: d.issRetido,
          valorIr,
          valorPis,
          valorCofins,
          valorCsll,
          valorInss,
          valorLiquido,
        },
      },
      certCreds
    );

    const xmlFileName = buildSearchableXmlFileName({
      numero: fiscalRes.numero,
      emitidoEm,
      tomadorDocumento: customer.documento,
      tomadorNome: customer.nome,
      codigoVerificacao: fiscalRes.codigoVerificacao,
    });
    const storageRes = await saveXmlToStorage({
      cnpj: ctx.activeCompany.cnpj,
      companyName: ctx.activeCompany.nomeFantasia || ctx.activeCompany.razaoSocial,
      competencia,
      ambiente,
      statusFolder: 'Autorizadas',
      fileName: xmlFileName,
      xmlContent: fiscalRes.xmlContent,
    });

    const publicToken = randomToken(18);
    const publicUrl = `${getAppUrl(req)}/nf/${publicToken}`;
    const id = newId('nfs');

    let emailEnviadoEm: Date | null = null;
    let whatsappEnviadoEm: Date | null = null;

    if (d.enviarEmail && customer.email) {
      try {
        const attachments: EmailAttachment[] = [
          {
            filename: xmlFileName,
            content: fiscalRes.xmlContent,
            contentType: 'application/xml',
          },
        ];
        try {
          const pdfBytes = await generateDanfsePdf({
            invoice: {
              numero: fiscalRes.numero,
              serie: ctx.activeCompany.serieRps || '1',
              chaveAcesso: fiscalRes.chaveAcesso,
              codigoVerificacao: fiscalRes.codigoVerificacao,
              competencia,
              status: 'autorizada',
              ambiente,
              provedorFiscal: fiscalRes.provider,
              tomadorNome: customer.nome,
              tomadorDocumento: customer.documento,
              tomadorEmail: customer.email,
              tomadorWhatsapp: customer.telefoneWhatsapp,
              codigoLc116: d.codigoLc116,
              codigoNbs: d.codigoNbs || null,
              discriminacao: d.discriminacao,
              informacoesComplementares: d.informacoesComplementares || null,
              valorServicos: d.valorServicos,
              aliquotaIss: d.aliquotaIss,
              valorIss,
              issRetido: d.issRetido,
              valorIr,
              valorPis,
              valorCofins,
              valorCsll,
              valorInss,
              valorLiquido,
              emitidoEm,
              canceladoEm: null,
              motivoCancelamento: null,
            },
            company: ctx.activeCompany,
          });
          attachments.unshift({
            filename: `DANFSE_NFSe_${String(fiscalRes.numero).padStart(6, '0')}.pdf`,
            content: Buffer.from(pdfBytes),
            contentType: 'application/pdf',
          });
        } catch (pdfErr) {
          console.error('Aviso: falha ao anexar PDF DANFSE no e-mail:', pdfErr);
        }

        const emailPayload = {
          tomadorNome: customer.nome,
          prestadorNome: ctx.activeCompany.nomeFantasia || ctx.activeCompany.razaoSocial,
          numero: fiscalRes.numero,
          valorFormatado: formatBRL(d.valorServicos),
          discriminacao: d.discriminacao,
          publicUrl,
        };

        await sendEmail({
          to: customer.email,
          replyTo: ctx.activeCompany.email || undefined,
          subject: `NFS-e nº ${fiscalRes.numero} — ${ctx.activeCompany.nomeFantasia || ctx.activeCompany.razaoSocial}`,
          html: buildInvoiceEmailHtml(emailPayload),
          text: buildInvoiceEmailText(emailPayload),
          attachments,
          devHint: publicUrl,
        });
        emailEnviadoEm = new Date();
      } catch (emailErr) {
        console.error('Aviso: falha ao enviar e-mail automático da NFS-e:', emailErr);
      }
    }

    const waMessage = buildNfseWhatsappMessage({
      tomadorNome: customer.nome,
      prestadorNome: ctx.activeCompany.nomeFantasia || ctx.activeCompany.razaoSocial,
      numero: fiscalRes.numero,
      valor: d.valorServicos,
      publicUrl,
    });
    const whatsappShareUrl = buildWhatsappShareUrl(customer.telefoneWhatsapp, waMessage);

    if (d.enviarWhatsapp && customer.telefoneWhatsapp) {
      try {
        const waRes = await sendWhatsappInvoiceLink({
          phone: customer.telefoneWhatsapp,
          message: waMessage,
        });
        if (waRes.dispatched) {
          whatsappEnviadoEm = new Date();
        }
      } catch (waErr) {
        console.error('Aviso: falha ao disparar WhatsApp automático:', waErr);
      }
    }

    const [created] = await db
      .insert(invoices)
      .values({
        id,
        companyId: ctx.activeCompany.id,
        customerId: customer.id,
        servicePresetId: d.servicePresetId || null,
        numero: fiscalRes.numero,
        serie: ctx.activeCompany.serieRps || '1',
        chaveAcesso: fiscalRes.chaveAcesso,
        codigoVerificacao: fiscalRes.codigoVerificacao,
        competencia,
        status: 'autorizada',
        ambiente,
        provedorFiscal: fiscalRes.provider,
        tomadorNome: customer.nome,
        tomadorDocumento: customer.documento,
        tomadorEmail: customer.email,
        tomadorWhatsapp: customer.telefoneWhatsapp,
        codigoLc116: d.codigoLc116,
        codigoNbs: d.codigoNbs || null,
        discriminacao: d.discriminacao,
        informacoesComplementares: d.informacoesComplementares || null,
        valorServicos: d.valorServicos,
        aliquotaIss: d.aliquotaIss,
        valorIss,
        issRetido: d.issRetido,
        valorIr,
        valorPis,
        valorCofins,
        valorCsll,
        valorInss,
        valorLiquido,
        xmlContent: fiscalRes.xmlContent,
        xmlStorageProvider: storageRes.provider,
        driveFileId: storageRes.fileId,
        driveWebViewLink: storageRes.webViewLink,
        publicToken,
        whatsappEnviadoEm,
        emailEnviadoEm,
        emitidoEm,
      })
      .returning();

    await db
      .update(companies)
      .set({
        proximoNumeroRps: fiscalRes.numero + 1,
        updatedAt: new Date(),
      })
      .where(eq(companies.id, ctx.activeCompany.id));

    await logAudit({
      companyId: ctx.activeCompany.id,
      userId: ctx.user.id,
      action: 'EMIT_INVOICE',
      entity: 'invoice',
      entityId: id,
      metadata: {
        numero: fiscalRes.numero,
        valorServicos: d.valorServicos,
        xmlStorage: storageRes.provider,
        provedorFiscal: fiscalRes.provider,
      },
    });

    return NextResponse.json(
      {
        ok: true,
        invoice: {
          id: created.id,
          numero: created.numero,
          serie: created.serie,
          chaveAcesso: created.chaveAcesso,
          codigoVerificacao: created.codigoVerificacao,
          valorServicos: created.valorServicos,
          valorLiquido: created.valorLiquido,
          xmlStorageProvider: created.xmlStorageProvider,
          publicToken: created.publicToken,
          publicUrl,
          whatsappShareUrl,
          whatsappDispatched: Boolean(whatsappEnviadoEm),
          emailDispatched: Boolean(emailEnviadoEm),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('Erro em POST /api/invoices:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao emitir NFS-e.' },
      { status: 500 }
    );
  }
}
