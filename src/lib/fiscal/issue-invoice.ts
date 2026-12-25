import { eq, and, ne, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { invoices, customers, companies } from '@/db/schema';
import { logAudit } from '@/lib/auth';
import { newId, randomToken, decryptSecret } from '@/lib/crypto';
import { currentCompetencia, formatBRL } from '@/lib/validators';
import { emitirNfse } from '@/lib/fiscal/provider';
import { generateDanfsePdf } from '@/lib/fiscal/danfse-pdf';
import { buildPixBrCode } from '@/lib/pix/brcode';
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

export interface IssueCompanyInvoiceInput {
  company: typeof companies.$inferSelect;
  userId: string;
  monthlyLimit: number;
  baseUrl: string;
  data: {
    customerId: string;
    servicePresetId?: string | null;
    codigoLc116: string;
    codigoNbs?: string | null;
    discriminacao: string;
    informacoesComplementares?: string | null;
    valorServicos: number;
    aliquotaIss: number;
    issRetido: boolean;
    aliquotaIr: number;
    aliquotaPis: number;
    aliquotaCofins: number;
    aliquotaCsll: number;
    aliquotaInss: number;
    competencia?: string;
    incluirPix?: boolean;
    enviarEmail?: boolean;
    enviarWhatsapp?: boolean;
  };
}

export class IssueInvoiceError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function issueCompanyInvoice(input: IssueCompanyInvoiceInput) {
  const db = await getDb();
  const d = input.data;
  const competencia = d.competencia || currentCompetencia();

  // Relê a empresa para garantir proximoNumeroRps atualizado (especialmente em lote)
  const [freshCompany] = await db
    .select()
    .from(companies)
    .where(eq(companies.id, input.company.id))
    .limit(1);

  if (!freshCompany) {
    throw new IssueInvoiceError('Empresa não encontrada.', 404);
  }

  const [usageRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(invoices)
    .where(
      and(
        eq(invoices.companyId, freshCompany.id),
        eq(invoices.competencia, competencia),
        ne(invoices.status, 'cancelada')
      )
    );
  const usageThisMonth = Number(usageRow?.count ?? 0);
  if (usageThisMonth >= input.monthlyLimit) {
    throw new IssueInvoiceError(
      `Você atingiu o limite mensal de ${input.monthlyLimit} notas do seu plano. Faça upgrade em Planos para emitir mais.`,
      402
    );
  }

  const [customer] = await db
    .select()
    .from(customers)
    .where(and(eq(customers.id, d.customerId), eq(customers.companyId, freshCompany.id)))
    .limit(1);

  if (!customer) {
    throw new IssueInvoiceError('Cliente tomador não encontrado.', 404);
  }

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

  const numeroNota = freshCompany.proximoNumeroRps || 1;
  const emitidoEm = new Date();
  const ambiente = freshCompany.ambienteFiscal === 'producao' ? 'producao' : 'homologacao';

  const certCreds =
    freshCompany.certificadoPfxEnc && freshCompany.certificadoSenhaEnc
      ? {
          pfxBase64: decryptSecret(freshCompany.certificadoPfxEnc),
          senha: decryptSecret(freshCompany.certificadoSenhaEnc),
        }
      : null;

  const fiscalRes = await emitirNfse(
    {
      numero: numeroNota,
      serie: freshCompany.serieRps || '1',
      ambiente,
      emitidoEmIso: emitidoEm.toISOString(),
      competencia,
      prestador: {
        cnpj: freshCompany.cnpj,
        razaoSocial: freshCompany.razaoSocial,
        nomeFantasia: freshCompany.nomeFantasia,
        inscricaoMunicipal: freshCompany.inscricaoMunicipal,
        regimeTributario: freshCompany.regimeTributario,
        cidade: freshCompany.cidade,
        uf: freshCompany.uf,
        codIbge: freshCompany.codIbge,
        cep: freshCompany.cep,
        logradouro: freshCompany.logradouro,
        numero: freshCompany.numero,
        bairro: freshCompany.bairro,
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
        codigoNbs: d.codigoNbs ?? undefined,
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

  // Gera Pix Estático (BR Code EMV) no valor líquido quando habilitado
  let pixPayload: string | null = null;
  let pixChave: string | null = null;
  if (d.incluirPix && freshCompany.pixChave?.trim() && valorLiquido > 0) {
    try {
      pixPayload = buildPixBrCode({
        chave: freshCompany.pixChave,
        tipoChave: freshCompany.pixTipoChave,
        nomeRecebedor:
          freshCompany.pixTitular || freshCompany.nomeFantasia || freshCompany.razaoSocial,
        cidadeRecebedor: freshCompany.cidade || 'BRASIL',
        valor: valorLiquido,
        txid: `NFSE${String(fiscalRes.numero).padStart(6, '0')}`,
      });
      pixChave = freshCompany.pixChave.trim();
    } catch (pixErr) {
      console.error('Aviso: falha ao gerar BR Code Pix:', pixErr);
    }
  }

  const xmlFileName = buildSearchableXmlFileName({
    numero: fiscalRes.numero,
    emitidoEm,
    tomadorDocumento: customer.documento,
    tomadorNome: customer.nome,
    codigoVerificacao: fiscalRes.codigoVerificacao,
  });
  const storageRes = await saveXmlToStorage({
    cnpj: freshCompany.cnpj,
    companyName: freshCompany.nomeFantasia || freshCompany.razaoSocial,
    competencia,
    ambiente,
    statusFolder: 'Autorizadas',
    fileName: xmlFileName,
    xmlContent: fiscalRes.xmlContent,
  });

  const publicToken = randomToken(18);
  const publicUrl = `${input.baseUrl.replace(/\/$/, '')}/nf/${publicToken}`;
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
            serie: freshCompany.serieRps || '1',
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
          company: freshCompany,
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
        prestadorNome: freshCompany.nomeFantasia || freshCompany.razaoSocial,
        numero: fiscalRes.numero,
        valorFormatado: formatBRL(d.valorServicos),
        valorLiquidoFormatado: formatBRL(valorLiquido),
        discriminacao: d.discriminacao,
        publicUrl,
        pixPayload,
      };

      await sendEmail({
        to: customer.email,
        replyTo: freshCompany.email || undefined,
        subject: `NFS-e nº ${fiscalRes.numero} — ${freshCompany.nomeFantasia || freshCompany.razaoSocial}`,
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
    prestadorNome: freshCompany.nomeFantasia || freshCompany.razaoSocial,
    numero: fiscalRes.numero,
    valor: d.valorServicos,
    valorLiquido,
    publicUrl,
    pixPayload,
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
      companyId: freshCompany.id,
      customerId: customer.id,
      servicePresetId: d.servicePresetId || null,
      numero: fiscalRes.numero,
      serie: freshCompany.serieRps || '1',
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
      pixPayload,
      pixChave,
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
    .where(eq(companies.id, freshCompany.id));

  await logAudit({
    companyId: freshCompany.id,
    userId: input.userId,
    action: 'EMIT_INVOICE',
    entity: 'invoice',
    entityId: id,
    metadata: {
      numero: fiscalRes.numero,
      valorServicos: d.valorServicos,
      xmlStorage: storageRes.provider,
      provedorFiscal: fiscalRes.provider,
      hasPix: Boolean(pixPayload),
    },
  });

  return {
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
    pixPayload: created.pixPayload,
    whatsappShareUrl,
    whatsappDispatched: Boolean(whatsappEnviadoEm),
    emailDispatched: Boolean(emailEnviadoEm),
  };
}
