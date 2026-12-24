import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import {
  formatBRL,
  formatCnpj,
  formatDateTimeBR,
  formatDocument,
  formatPhone,
} from '@/lib/validators';

export interface DanfsePdfInvoice {
  numero: number;
  serie: string;
  chaveAcesso: string;
  codigoVerificacao: string;
  competencia: string;
  status: string;
  ambiente: string;
  provedorFiscal: string;
  tomadorNome: string;
  tomadorDocumento: string;
  tomadorEmail: string | null;
  tomadorWhatsapp: string | null;
  codigoLc116: string;
  codigoNbs: string | null;
  discriminacao: string;
  informacoesComplementares: string | null;
  valorServicos: number;
  aliquotaIss: number;
  valorIss: number;
  issRetido: boolean;
  valorIr: number;
  valorPis: number;
  valorCofins: number;
  valorCsll: number;
  valorInss: number;
  valorLiquido: number;
  emitidoEm: Date;
  canceladoEm: Date | null;
  motivoCancelamento: string | null;
}

export interface DanfsePdfCompany {
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  inscricaoMunicipal: string | null;
  regimeTributario: string;
  email: string | null;
  telefone: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  codIbge: string | null;
}

function toWinAnsiSafe(input: string | null | undefined): string {
  return String(input ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[—–]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, '...')
    .replace(/•/g, '-')
    .replace(/\u00a0/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ')
    .trimEnd();
}

function wrapLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const safe = toWinAnsiSafe(text);
  if (!safe) return ['—'];
  const paragraphs = safe.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Quebra palavra muito longa (ex: chave/URL sem espaço)
        if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            const test = chunk + ch;
            if (font.widthOfTextAtSize(test, fontSize) > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk = test;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }

  return lines.length > 0 ? lines : ['-'];
}

function formatRegime(regime: string): string {
  switch (regime) {
    case 'simples_nacional':
      return 'Optante - Simples Nacional';
    case 'mei':
      return 'Optante - MEI';
    case 'lucro_presumido':
      return 'Lucro Presumido';
    case 'lucro_real':
      return 'Lucro Real';
    default:
      return regime;
  }
}

export async function generateDanfsePdf(input: {
  invoice: DanfsePdfInvoice;
  company: DanfsePdfCompany;
}): Promise<Uint8Array> {
  const { invoice: inv, company } = input;
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`DANFSE - NFS-e ${inv.numero}`);
  pdfDoc.setAuthor('Selo NFS');
  pdfDoc.setSubject(`NFS-e nº ${inv.numero} - ${inv.chaveAcesso}`);

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const margin = 36;
  const contentW = pageWidth - margin * 2;

  const green = rgb(15 / 255, 110 / 255, 86 / 255);
  const greenSoft = rgb(236 / 255, 246 / 255, 242 / 255);
  const greenBorder = rgb(189 / 255, 222 / 255, 211 / 255);
  const ink = rgb(20 / 255, 24 / 255, 31 / 255);
  const muted = rgb(82 / 255, 88 / 255, 102 / 255);
  const line = rgb(228 / 255, 225 / 255, 216 / 255);
  const softBg = rgb(250 / 255, 249 / 255, 245 / 255);
  const warnBg = rgb(254 / 255, 246 / 255, 231 / 255);
  const warnText = rgb(122 / 255, 71 / 255, 0 / 255);
  const dangerBg = rgb(254 / 255, 243 / 255, 242 / 255);
  const dangerText = rgb(180 / 255, 35 / 255, 24 / 255);

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin + 32) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  const drawText = (
    text: string,
    x: number,
    yPos: number,
    opts?: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb> }
  ) => {
    page.drawText(toWinAnsiSafe(text), {
      x,
      y: yPos,
      size: opts?.size ?? 9,
      font: opts?.font ?? fontRegular,
      color: opts?.color ?? ink,
    });
  };

  const drawLabelValue = (label: string, value: string, x: number, yTop: number, width: number, mono = false) => {
    drawText(label.toUpperCase(), x, yTop - 9, { size: 6.8, font: fontBold, color: muted });
    const f = mono ? fontMono : fontRegular;
    const lines = wrapLines(value || '-', f, 8.8, width);
    drawText(lines[0] || '-', x, yTop - 21, { size: 8.8, font: f, color: ink });
  };

  // Cabeçalho principal
  const headerH = 82;
  page.drawRectangle({
    x: margin,
    y: y - headerH,
    width: contentW,
    height: headerH,
    color: rgb(1, 1, 1),
    borderColor: line,
    borderWidth: 1,
  });
  page.drawRectangle({
    x: margin,
    y: y - 4,
    width: contentW,
    height: 4,
    color: green,
  });

  drawText('DANFSE - DOCUMENTO AUXILIAR DA NFS-e', margin + 14, y - 22, {
    size: 11.5,
    font: fontBold,
    color: green,
  });
  drawText(
    inv.provedorFiscal === 'nacional'
      ? 'Emitida no Padrão Nacional da NFS-e (Sefin Nacional)'
      : 'Documento auxiliar gerado pelo Selo NFS (Ambiente de Simulação)',
    margin + 14,
    y - 35,
    { size: 8, color: muted }
  );

  // Bloco número da nota à direita
  const rightBoxX = margin + contentW - 150;
  page.drawLine({
    start: { x: rightBoxX, y: y - 4 },
    end: { x: rightBoxX, y: y - headerH },
    thickness: 1,
    color: line,
  });
  drawText('NÚMERO DA NFS-e', rightBoxX + 12, y - 20, {
    size: 6.8,
    font: fontBold,
    color: muted,
  });
  drawText(String(inv.numero).padStart(6, '0'), rightBoxX + 12, y - 39, {
    size: 17,
    font: fontMono,
    color: ink,
  });
  drawText(`Série ${inv.serie}  |  Comp. ${inv.competencia}`, rightBoxX + 12, y - 53, {
    size: 7.5,
    color: muted,
  });
  drawText(`Cód. Verif.: ${inv.codigoVerificacao}`, rightBoxX + 12, y - 66, {
    size: 7.5,
    font: fontMono,
    color: ink,
  });

  // Linha de chave de acesso e data emissão no cabeçalho
  drawText(`Emissão: ${formatDateTimeBR(inv.emitidoEm)}`, margin + 14, y - 51, {
    size: 8.2,
    color: ink,
  });
  drawText('Chave de acesso:', margin + 14, y - 64, {
    size: 6.8,
    font: fontBold,
    color: muted,
  });
  drawText(inv.chaveAcesso, margin + 84, y - 64, {
    size: 7.2,
    font: fontMono,
    color: ink,
  });

  y -= headerH + 10;

  // Avisos de ambiente / cancelamento
  if (inv.ambiente === 'homologacao') {
    page.drawRectangle({
      x: margin,
      y: y - 24,
      width: contentW,
      height: 24,
      color: warnBg,
      borderColor: rgb(243 / 255, 217 / 255, 168 / 255),
      borderWidth: 1,
    });
    drawText(
      'EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO (PRODUÇÃO RESTRITA) - SEM VALOR FISCAL',
      margin + 12,
      y - 15.5,
      { size: 8, font: fontBold, color: warnText }
    );
    y -= 32;
  }

  if (inv.status === 'cancelada') {
    page.drawRectangle({
      x: margin,
      y: y - 30,
      width: contentW,
      height: 30,
      color: dangerBg,
      borderColor: rgb(245 / 255, 204 / 255, 200 / 255),
      borderWidth: 1,
    });
    drawText(
      `NOTA FISCAL CANCELADA em ${formatDateTimeBR(inv.canceladoEm)}. Motivo: ${inv.motivoCancelamento || 'Não informado'}`,
      margin + 12,
      y - 18.5,
      { size: 8, font: fontBold, color: dangerText }
    );
    y -= 38;
  }

  // Seção Prestador
  const prestH = 98;
  page.drawRectangle({
    x: margin,
    y: y - prestH,
    width: contentW,
    height: prestH,
    color: rgb(1, 1, 1),
    borderColor: line,
    borderWidth: 1,
  });
  page.drawRectangle({
    x: margin,
    y: y - 20,
    width: contentW,
    height: 20,
    color: softBg,
    borderColor: line,
    borderWidth: 1,
  });
  drawText('PRESTADOR DO SERVIÇO', margin + 10, y - 13, {
    size: 7.5,
    font: fontBold,
    color: green,
  });

  drawLabelValue('Razão Social / Nome Empresarial', company.razaoSocial, margin + 10, y - 24, 300);
  drawLabelValue('CNPJ', formatCnpj(company.cnpj), margin + 320, y - 24, 110, true);
  drawLabelValue('Inscrição Municipal', company.inscricaoMunicipal || '-', margin + 438, y - 24, 78, true);

  const prestEnd = [
    company.logradouro,
    company.numero,
    company.complemento,
    company.bairro,
    company.cep ? `CEP ${company.cep}` : null,
  ]
    .filter(Boolean)
    .join(', ');
  drawLabelValue('Endereço', prestEnd || '-', margin + 10, y - 50, 300);
  drawLabelValue(
    'Município / UF (IBGE)',
    company.cidade ? `${company.cidade}/${company.uf || ''} (${company.codIbge || '-'})` : '-',
    margin + 320,
    y - 50,
    194
  );

  drawLabelValue('Regime Tributário', formatRegime(company.regimeTributario), margin + 10, y - 74, 210);
  drawLabelValue('E-mail', company.email || '-', margin + 230, y - 74, 175);
  drawLabelValue('Telefone', company.telefone ? formatPhone(company.telefone) : '-', margin + 415, y - 74, 98, true);

  y -= prestH + 10;

  // Seção Tomador
  const tomaH = 68;
  page.drawRectangle({
    x: margin,
    y: y - tomaH,
    width: contentW,
    height: tomaH,
    color: rgb(1, 1, 1),
    borderColor: line,
    borderWidth: 1,
  });
  page.drawRectangle({
    x: margin,
    y: y - 20,
    width: contentW,
    height: 20,
    color: softBg,
    borderColor: line,
    borderWidth: 1,
  });
  drawText('TOMADOR DO SERVIÇO', margin + 10, y - 13, {
    size: 7.5,
    font: fontBold,
    color: green,
  });

  drawLabelValue('Nome / Razão Social', inv.tomadorNome, margin + 10, y - 24, 330);
  drawLabelValue('CPF / CNPJ', formatDocument(inv.tomadorDocumento), margin + 350, y - 24, 160, true);
  drawLabelValue('E-mail', inv.tomadorEmail || '-', margin + 10, y - 46, 330);
  drawLabelValue(
    'Telefone / WhatsApp',
    inv.tomadorWhatsapp ? formatPhone(inv.tomadorWhatsapp) : '-',
    margin + 350,
    y - 46,
    160,
    true
  );

  y -= tomaH + 10;

  // Seção Serviço Prestado
  const descLines = wrapLines(inv.discriminacao, fontRegular, 9, contentW - 20);
  const descBoxH = Math.max(58, 22 + 26 + descLines.length * 12.5 + 10);
  ensureSpace(descBoxH + 20);
  page.drawRectangle({
    x: margin,
    y: y - descBoxH,
    width: contentW,
    height: descBoxH,
    color: rgb(1, 1, 1),
    borderColor: line,
    borderWidth: 1,
  });
  page.drawRectangle({
    x: margin,
    y: y - 20,
    width: contentW,
    height: 20,
    color: softBg,
    borderColor: line,
    borderWidth: 1,
  });
  drawText('SERVIÇO PRESTADO', margin + 10, y - 13, {
    size: 7.5,
    font: fontBold,
    color: green,
  });

  drawLabelValue('Código LC 116 / Trib. Nacional', inv.codigoLc116, margin + 10, y - 24, 180, true);
  drawLabelValue('Código NBS', inv.codigoNbs || '-', margin + 200, y - 24, 140, true);
  drawLabelValue('Competência', inv.competencia, margin + 350, y - 24, 140, true);

  let descY = y - 56;
  drawText('DISCRIMINAÇÃO DO SERVIÇO', margin + 10, descY + 6, {
    size: 6.8,
    font: fontBold,
    color: muted,
  });
  descY -= 7;
  for (const l of descLines) {
    drawText(l, margin + 10, descY, { size: 9, color: ink });
    descY -= 12.5;
  }

  y -= descBoxH + 10;

  // Seção Tributação e Valores
  const valH = 74;
  ensureSpace(valH + 20);
  page.drawRectangle({
    x: margin,
    y: y - valH,
    width: contentW,
    height: valH,
    color: rgb(1, 1, 1),
    borderColor: line,
    borderWidth: 1,
  });
  page.drawRectangle({
    x: margin,
    y: y - 20,
    width: contentW,
    height: 20,
    color: softBg,
    borderColor: line,
    borderWidth: 1,
  });
  drawText('TRIBUTAÇÃO E VALORES', margin + 10, y - 13, {
    size: 7.5,
    font: fontBold,
    color: green,
  });

  const colW = contentW / 4;
  const totalFedRet = inv.valorIr + inv.valorPis + inv.valorCofins + inv.valorCsll + inv.valorInss;

  drawLabelValue('Valor dos Serviços', formatBRL(inv.valorServicos), margin + 10, y - 25, colW - 14, true);
  drawLabelValue(
    `ISS (${inv.aliquotaIss.toFixed(2)}%) ${inv.issRetido ? '- Retido' : '- Não Retido'}`,
    company.regimeTributario === 'simples_nacional' && !inv.issRetido
      ? 'Apuração no SN'
      : formatBRL(inv.valorIss),
    margin + colW + 10,
    y - 25,
    colW - 14,
    true
  );
  drawLabelValue('Retenções Federais', formatBRL(totalFedRet), margin + colW * 2 + 10, y - 25, colW - 14, true);

  // Destaque do Valor Líquido
  page.drawRectangle({
    x: margin + colW * 3,
    y: y - valH,
    width: colW,
    height: valH - 20,
    color: greenSoft,
    borderColor: greenBorder,
    borderWidth: 1,
  });
  drawText('VALOR LÍQUIDO', margin + colW * 3 + 10, y - 34, {
    size: 7,
    font: fontBold,
    color: green,
  });
  drawText(formatBRL(inv.valorLiquido), margin + colW * 3 + 10, y - 54, {
    size: 13,
    font: fontBold,
    color: green,
  });

  drawText(
    `IR: ${formatBRL(inv.valorIr)}  |  PIS: ${formatBRL(inv.valorPis)}  |  COFINS: ${formatBRL(inv.valorCofins)}  |  CSLL: ${formatBRL(inv.valorCsll)}  |  INSS: ${formatBRL(inv.valorInss)}`,
    margin + 10,
    y - 63,
    { size: 7, font: fontMono, color: muted }
  );

  y -= valH + 10;

  // Seção Informações Complementares (se houver)
  if (inv.informacoesComplementares?.trim()) {
    const infoLines = wrapLines(inv.informacoesComplementares, fontRegular, 8.5, contentW - 20);
    const infoH = Math.max(46, 20 + infoLines.length * 11.5 + 14);
    ensureSpace(infoH + 20);
    page.drawRectangle({
      x: margin,
      y: y - infoH,
      width: contentW,
      height: infoH,
      color: rgb(1, 1, 1),
      borderColor: line,
      borderWidth: 1,
    });
    page.drawRectangle({
      x: margin,
      y: y - 20,
      width: contentW,
      height: 20,
      color: softBg,
      borderColor: line,
      borderWidth: 1,
    });
    drawText('INFORMAÇÕES COMPLEMENTARES', margin + 10, y - 13, {
      size: 7.5,
      font: fontBold,
      color: green,
    });
    let infoY = y - 33;
    for (const l of infoLines) {
      drawText(l, margin + 10, infoY, { size: 8.5, color: ink });
      infoY -= 11.5;
    }
    y -= infoH + 10;
  }

  // Rodapé com link oficial de consulta pública
  const consultaUrl =
    inv.ambiente === 'homologacao'
      ? `https://www.producaorestrita.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${inv.chaveAcesso}`
      : `https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${inv.chaveAcesso}`;

  ensureSpace(44);
  page.drawLine({
    start: { x: margin, y: margin + 32 },
    end: { x: margin + contentW, y: margin + 32 },
    thickness: 1,
    color: line,
  });
  drawText(
    inv.provedorFiscal === 'nacional'
      ? `Autenticidade consultável no Portal Nacional da NFS-e: ${consultaUrl}`
      : 'Documento gerado em ambiente de simulação - sem valor fiscal.',
    margin,
    margin + 20,
    { size: 6.8, color: muted }
  );
  drawText(
    'Gerado via Selo NFS  |  Em conformidade com o padrão da Nota Técnica 008 (DANFSE auxiliar a partir do XML autorizado).',
    margin,
    margin + 8,
    { size: 6.8, color: muted }
  );

  return pdfDoc.save();
}
