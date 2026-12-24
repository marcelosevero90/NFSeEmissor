import https from 'node:https';
import zlib from 'node:zlib';
import { parsePfxCertificate, signXmlEnveloped, type ParsedPfx } from './cert';
import type { NfseXmlData } from './xml-builder';

function xmlEsc(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function onlyDigits(v: string | null | undefined): string {
  return (v ?? '').replace(/\D+/g, '');
}

/**
 * Normaliza chave de acesso preservando caracteres alfanuméricos (NT 009 / v1.02).
 */
function cleanChaveAcesso(v: string | null | undefined): string {
  return (v ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

/**
 * Formata data/hora no fuso de Brasília (-03:00) conforme exigido pela Sefin Nacional.
 */
function formatDhEmiBrt(date: Date): string {
  const brt = new Date(date.getTime() - 3 * 60 * 60 * 1000);
  return brt.toISOString().replace(/\.\d{3}Z$/, '-03:00');
}

/**
 * Normaliza código LC 116 para o padrão cTribNac (6 dígitos).
 * Ex: '01.07' -> '010701', '17.01' -> '170101', '010701' -> '010701'.
 */
export function normalizeCTribNac(codigoLc116: string): string {
  const d = onlyDigits(codigoLc116);
  if (d.length >= 6) return d.slice(0, 6);
  if (d.length === 4) return `${d}01`;
  if (d.length === 5) return `${d}0`;
  return d.padEnd(6, '0');
}

/**
 * Gera o atributo Id da <infDPS> com exatos 45 caracteres:
 * "DPS" (3) + cLocEmi (7) + tpInsc (1) + CNPJ (14) + serie (5) + nDPS (15)
 */
export function buildDpsId(input: {
  codIbge: string;
  cnpj: string;
  serie: string;
  numero: number;
}): string {
  const cLocEmi = onlyDigits(input.codIbge).padStart(7, '0').slice(0, 7);
  const cnpj = onlyDigits(input.cnpj).padStart(14, '0').slice(0, 14);
  const serie = onlyDigits(input.serie || '1').padStart(5, '0').slice(-5);
  const nDPS = String(Math.max(1, Math.floor(input.numero))).padStart(15, '0').slice(-15);
  return `DPS${cLocEmi}2${cnpj}${serie}${nDPS}`;
}

export function buildDpsXml(
  data: Omit<NfseXmlData, 'chaveAcesso' | 'codigoVerificacao'>,
  versao: '1.01' | '1.02' = '1.01',
  options?: { omitIm?: boolean }
): {
  idDps: string;
  xml: string;
} {
  const cLocEmi = onlyDigits(data.prestador.codIbge);
  if (cLocEmi.length !== 7) {
    throw new Error(
      'Código IBGE do município emissor (7 dígitos) é obrigatório para o Padrão Nacional. Preencha em Ajustes (ex: 4211009 para Mondaí/SC).'
    );
  }

  const cnpjPrest = onlyDigits(data.prestador.cnpj).padStart(14, '0');
  const serieDigits = onlyDigits(data.serie || '1') || '1';
  const idDps = buildDpsId({
    codIbge: cLocEmi,
    cnpj: cnpjPrest,
    serie: serieDigits,
    numero: data.numero,
  });

  const tpAmb = data.ambiente === 'producao' ? '1' : '2';
  const emDate = data.emitidoEmIso ? new Date(data.emitidoEmIso) : new Date();
  const dhEmi = formatDhEmiBrt(emDate);
  const dCompet = `${data.competencia}-01`;

  // opSimpNac no Padrão Nacional: 1 = Não optante, 2 = MEI, 3 = ME/EPP Simples Nacional
  const opSimpNac =
    data.prestador.regimeTributario === 'mei'
      ? '2'
      : data.prestador.regimeTributario === 'simples_nacional'
      ? '3'
      : '1';

  const regApTribSnXml = opSimpNac === '3' ? '\n          <regApTribSN>1</regApTribSN>' : '';
  const imPrestXml =
    !options?.omitIm && onlyDigits(data.prestador.inscricaoMunicipal)
      ? `\n        <IM>${xmlEsc(onlyDigits(data.prestador.inscricaoMunicipal))}</IM>`
      : '';

  const tomDoc = onlyDigits(data.tomador.documento);
  const tomDocTag = data.tomador.tipoPessoa === 'PF' ? 'CPF' : 'CNPJ';
  const tomMun = onlyDigits(data.tomador.codIbge);
  const tomCep = onlyDigits(data.tomador.cep);
  const hasTomAddress = tomMun.length === 7 && tomCep.length === 8;

  const tomEndXml = hasTomAddress
    ? `
        <end>
          <endNac>
            <cMun>${xmlEsc(tomMun)}</cMun>
            <CEP>${xmlEsc(tomCep)}</CEP>
          </endNac>
          <xLgr>${xmlEsc((data.tomador.logradouro || 'NAO INFORMADO').slice(0, 255))}</xLgr>
          <nro>${xmlEsc((data.tomador.numero || 'S/N').slice(0, 60))}</nro>
          <xBairro>${xmlEsc((data.tomador.bairro || 'CENTRO').slice(0, 60))}</xBairro>
        </end>`
    : '';

  const tomFone = onlyDigits(data.tomador.telefone);
  const tomFoneXml = tomFone.length >= 6 ? `\n        <fone>${xmlEsc(tomFone.slice(0, 20))}</fone>` : '';
  const tomEmailXml = data.tomador.email?.trim()
    ? `\n        <email>${xmlEsc(data.tomador.email.trim().slice(0, 80))}</email>`
    : '';

  const cTribNac = normalizeCTribNac(data.servico.codigoLc116);
  const cNbsDigits = onlyDigits(data.servico.codigoNbs);
  const cNbsXml = cNbsDigits.length === 9 ? `\n          <cNBS>${xmlEsc(cNbsDigits)}</cNBS>` : '';
  const cLocPrestacao = tomMun.length === 7 ? cLocEmi : cLocEmi;

  const hasFederalRet =
    data.servico.valorIr > 0 ||
    data.servico.valorPis > 0 ||
    data.servico.valorCofins > 0 ||
    data.servico.valorCsll > 0 ||
    data.servico.valorInss > 0;

  const tribFedXml = hasFederalRet
    ? `
          <tribFed>${
            data.servico.valorPis > 0 || data.servico.valorCofins > 0
              ? `
            <piscofins>
              <CST>01</CST>
              <vPis>${data.servico.valorPis.toFixed(2)}</vPis>
              <vCofins>${data.servico.valorCofins.toFixed(2)}</vCofins>
            </piscofins>`
              : ''
          }${data.servico.valorInss > 0 ? `\n            <vRetCP>${data.servico.valorInss.toFixed(2)}</vRetCP>` : ''}${
            data.servico.valorIr > 0 ? `\n            <vRetIRRF>${data.servico.valorIr.toFixed(2)}</vRetIRRF>` : ''
          }${data.servico.valorCsll > 0 ? `\n            <vRetCSLL>${data.servico.valorCsll.toFixed(2)}</vRetCSLL>` : ''}
          </tribFed>`
    : '';

  // Totais aproximados: para Simples Nacional usa pTotTribSN; caso contrário indTotTrib=0
  const totTribXml =
    opSimpNac === '3'
      ? `
          <totTrib>
            <pTotTribSN>${Math.max(0, data.servico.aliquotaIss).toFixed(2)}</pTotTribSN>
          </totTrib>`
      : `
          <totTrib>
            <indTotTrib>0</indTotTrib>
          </totTrib>`;

  // No Padrão Nacional, optante do Simples Nacional (opSimpNac=3, regApTribSN=1)
  // NÃO deve enviar <pAliq> quando o ISS não é retido (regra E0625).
  const shouldSendAliq =
    data.servico.aliquotaIss > 0 &&
    (opSimpNac === '1' || (opSimpNac === '3' && data.servico.issRetido));
  const pAliqXml = shouldSendAliq
    ? `\n            <pAliq>${data.servico.aliquotaIss.toFixed(2)}</pAliq>`
    : '';

  const infoComplTrim = data.servico.informacoesComplementares?.trim();
  const infoComplXml = infoComplTrim
    ? `\n      <infoCompl>\n        <xInfComp>${xmlEsc(infoComplTrim.slice(0, 2000))}</xInfComp>\n      </infoCompl>`
    : '';

  const finNfseXml = versao === '1.02' ? '\n    <finNFSe>0</finNFSe>' : '';
  const indDestXml = versao === '1.02' ? '\n    <indDest>0</indDest>' : '';

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="${versao}">
  <infDPS Id="${idDps}">
    <tpAmb>${tpAmb}</tpAmb>
    <dhEmi>${dhEmi}</dhEmi>
    <verAplic>SeloNFS_1.0</verAplic>
    <serie>${xmlEsc(serieDigits)}</serie>
    <nDPS>${Math.max(1, Math.floor(data.numero))}</nDPS>
    <dCompet>${dCompet}</dCompet>
    <tpEmit>1</tpEmit>${finNfseXml}
    <cLocEmi>${cLocEmi}</cLocEmi>
    <prest>
      <CNPJ>${cnpjPrest}</CNPJ>${imPrestXml}
      <regTrib>
        <opSimpNac>${opSimpNac}</opSimpNac>${regApTribSnXml}
        <regEspTrib>0</regEspTrib>
      </regTrib>
    </prest>
    <toma>
      <${tomDocTag}>${xmlEsc(tomDoc)}</${tomDocTag}>
      <xNome>${xmlEsc(data.tomador.nome.slice(0, 150))}</xNome>${tomEndXml}${tomFoneXml}${tomEmailXml}
    </toma>${indDestXml}
    <serv>
      <locPrest>
        <cLocPrestacao>${cLocPrestacao}</cLocPrestacao>
      </locPrest>
      <cServ>${
        versao === '1.02'
          ? `
        <cTribNac>${cTribNac}</cTribNac>${cNbsXml}
        <xDescServ>${xmlEsc(data.servico.discriminacao.slice(0, 2000))}</xDescServ>`
          : `
        <cTribNac>${cTribNac}</cTribNac>
        <xDescServ>${xmlEsc(data.servico.discriminacao.slice(0, 2000))}</xDescServ>${cNbsXml}`
      }
      </cServ>${infoComplXml}
    </serv>
    <valores>
      <vServPrest>
        <vServ>${data.servico.valorServicos.toFixed(2)}</vServ>
      </vServPrest>
      <trib>
        <tribMun>
          <tribISSQN>1</tribISSQN>
          <tpRetISSQN>${data.servico.issRetido ? '2' : '1'}</tpRetISSQN>${pAliqXml}
        </tribMun>${tribFedXml}${totTribXml}
      </trib>
    </valores>
  </infDPS>
</DPS>`;

  return { idDps, xml };
}

interface MtlsResponse {
  statusCode: number;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
}

function mtlsRequest(
  input: {
    url: string;
    method: 'GET' | 'POST';
    cert: ParsedPfx;
    bodyJson?: unknown;
    accept?: string;
    timeoutMs?: number;
  },
  redirectsLeft = 2
): Promise<MtlsResponse> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(input.url);
    const bodyBuf = input.bodyJson ? Buffer.from(JSON.stringify(input.bodyJson), 'utf8') : undefined;

    const req = https.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: `${parsed.pathname}${parsed.search}`,
        method: input.method,
        key: input.cert.privateKeyPem,
        cert: input.cert.certificateChainPem,
        rejectUnauthorized: false,
        timeout: input.timeoutMs ?? 25000,
        headers: {
          Accept: input.accept || 'application/json',
          ...(bodyBuf
            ? {
                'Content-Type': 'application/json; charset=utf-8',
                'Content-Length': bodyBuf.length,
              }
            : {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        res.on('end', () => {
          const status = res.statusCode ?? 0;
          const locHeader = res.headers.location;
          const loc = Array.isArray(locHeader) ? locHeader[0] : locHeader;
          if ((status === 307 || status === 308) && redirectsLeft > 0) {
            const bodyText = Buffer.concat(chunks).toString('utf8');
            const hrefMatch = bodyText.match(/HREF="([^"]+)"/i);
            const nextUrl = loc || hrefMatch?.[1] || input.url;
            mtlsRequest({ ...input, url: new URL(nextUrl, input.url).toString() }, redirectsLeft - 1)
              .then(resolve)
              .catch(reject);
            return;
          }
          resolve({
            statusCode: status,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Tempo esgotado ao conectar no servidor da NFS-e Nacional.'));
    });
    req.on('error', (err) => reject(err));
    if (bodyBuf) req.write(bodyBuf);
    req.end();
  });
}

function getSefinBaseUrl(ambiente: 'homologacao' | 'producao'): string {
  return ambiente === 'producao'
    ? 'https://sefin.nfse.gov.br/SefinNacional'
    : 'https://sefin.producaorestrita.nfse.gov.br/SefinNacional';
}

function getAdnBaseUrl(ambiente: 'homologacao' | 'producao'): string {
  return ambiente === 'producao'
    ? 'https://adn.nfse.gov.br'
    : 'https://adn.producaorestrita.nfse.gov.br';
}

function extractSefinErrors(rawText: string): string {
  try {
    const json = JSON.parse(rawText) as {
      erro?: {
        Codigo?: string;
        Descricao?: string;
        Complemento?: string;
        codigo?: string;
        descricao?: string;
        complemento?: string;
      };
      erros?: Array<{
        Codigo?: string;
        Descricao?: string;
        Complemento?: string;
        codigo?: string;
        descricao?: string;
        complemento?: string;
      }>;
      message?: string;
      mensagem?: string;
    };
    const formatItem = (e: {
      Codigo?: string;
      Descricao?: string;
      Complemento?: string;
      codigo?: string;
      descricao?: string;
      complemento?: string;
    }) => {
      const cod = e.Codigo ?? e.codigo ?? '';
      const desc = e.Descricao ?? e.descricao ?? '';
      const comp = e.Complemento ?? e.complemento ?? '';
      return `${cod ? `[${cod}] ` : ''}${desc}${comp ? ` (${comp})` : ''}`;
    };
    if (Array.isArray(json.erros) && json.erros.length > 0) {
      return json.erros.map(formatItem).join(' | ');
    }
    if (json.erro) {
      return formatItem(json.erro);
    }
    if (json.mensagem || json.message) {
      return String(json.mensagem || json.message);
    }
  } catch {
    // Texto puro
  }
  return rawText.slice(0, 400);
}

export async function emitirNfseNacional(
  payload: Omit<NfseXmlData, 'chaveAcesso' | 'codigoVerificacao'>,
  certCreds: { pfxBase64: string; senha: string }
): Promise<{
  chaveAcesso: string;
  codigoVerificacao: string;
  numero: number;
  xmlContent: string;
}> {
  const cert = parsePfxCertificate(certCreds.pfxBase64, certCreds.senha);
  if (cert.isExpired) {
    throw new Error(
      `Certificado Digital A1 vencido em ${cert.validUntil.toLocaleDateString('pt-BR')}. Faça upload de um certificado válido em Ajustes.`
    );
  }

  const url = `${getSefinBaseUrl(payload.ambiente)}/nfse`;

  const transmit = async (versao: '1.01' | '1.02', omitIm = false) => {
    const { idDps, xml } = buildDpsXml(payload, versao, { omitIm });
    const signedXml = signXmlEnveloped(xml, 'infDPS', cert);
    const dpsXmlGZipB64 = zlib.gzipSync(Buffer.from(signedXml, 'utf8')).toString('base64');
    const res = await mtlsRequest({
      url,
      method: 'POST',
      cert,
      bodyJson: { dpsXmlGZipB64 },
    });
    return { idDps, res, text: res.body.toString('utf8'), versao, omitIm };
  };

  let versaoAtual: '1.01' | '1.02' = payload.ambiente === 'homologacao' ? '1.02' : '1.01';
  let omitImAtual = false;
  let attempt = await transmit(versaoAtual, omitImAtual);

  if (
    attempt.res.statusCode === 400 &&
    /TVerNFSe|'versao' attribute is invalid/i.test(attempt.text)
  ) {
    versaoAtual = versaoAtual === '1.01' ? '1.02' : '1.01';
    attempt = await transmit(versaoAtual, omitImAtual);
  }

  // Algumas prefeituras não registram IM no CNC Nacional ([E0120]) — reenvia automaticamente sem <IM>
  if (
    attempt.res.statusCode === 400 &&
    !omitImAtual &&
    /E0120/i.test(attempt.text)
  ) {
    omitImAtual = true;
    attempt = await transmit(versaoAtual, omitImAtual);
  }

  const { idDps, res, text } = attempt;
  if (res.statusCode < 200 || res.statusCode >= 300) {
    throw new Error(
      `Rejeição Sefin Nacional (HTTP ${res.statusCode}): ${extractSefinErrors(text)}`
    );
  }

  const json = JSON.parse(text) as {
    chaveAcesso?: string;
    nfseXmlGZipB64?: string;
  };

  if (!json.nfseXmlGZipB64) {
    throw new Error(`Resposta inesperada da Sefin Nacional para ${idDps}: ${text.slice(0, 300)}`);
  }

  const xmlAuthorized = zlib
    .gunzipSync(Buffer.from(json.nfseXmlGZipB64, 'base64'))
    .toString('utf8');

  const chaveAcesso = String(json.chaveAcesso ?? '').trim();
  const numMatch = xmlAuthorized.match(/<nNFSe>(\d+)<\/nNFSe>/);
  const numero = numMatch ? Number(numMatch[1]) : payload.numero;
  const codigoVerificacao = chaveAcesso.slice(-8).toUpperCase() || String(numero);

  return {
    chaveAcesso,
    codigoVerificacao,
    numero,
    xmlContent: xmlAuthorized,
  };
}

export async function cancelarNfseNacional(input: {
  chaveAcesso: string;
  cnpjAutor: string;
  motivo: string;
  codigoMotivo?: '1' | '2' | '9';
  ambiente: 'homologacao' | 'producao';
  certCreds: { pfxBase64: string; senha: string };
}): Promise<{ ok: boolean; rawResponse: string }> {
  const cert = parsePfxCertificate(input.certCreds.pfxBase64, input.certCreds.senha);
  const tpAmb = input.ambiente === 'producao' ? '1' : '2';
  const chNFSe = cleanChaveAcesso(input.chaveAcesso);
  const cnpj = onlyDigits(input.cnpjAutor).padStart(14, '0');
  const idPre = `PRE${chNFSe}101101`;
  const dhEvento = formatDhEmiBrt(new Date());
  const codigoMotivo =
    input.codigoMotivo === '2' || input.codigoMotivo === '9' ? input.codigoMotivo : '1';
  const rawMotivo = input.motivo.trim();
  const xMotivo = (
    rawMotivo.length >= 15
      ? rawMotivo
      : `${rawMotivo} - Cancelamento solicitado pelo emitente.`
  ).slice(0, 255);

  const url = `${getSefinBaseUrl(input.ambiente)}/nfse/${chNFSe}/eventos`;

  const transmitCancel = async (versao: '1.01' | '1.02') => {
    const pedXml = `<?xml version="1.0" encoding="UTF-8"?>
<pedRegEvento xmlns="http://www.sped.fazenda.gov.br/nfse" versao="${versao}">
  <infPedReg Id="${idPre}">
    <tpAmb>${tpAmb}</tpAmb>
    <verAplic>SeloNFS_1.0</verAplic>
    <dhEvento>${dhEvento}</dhEvento>
    <CNPJAutor>${cnpj}</CNPJAutor>
    <chNFSe>${chNFSe}</chNFSe>
    <e101101>
      <xDesc>Cancelamento de NFS-e</xDesc>
      <cMotivo>${codigoMotivo}</cMotivo>
      <xMotivo>${xmlEsc(xMotivo)}</xMotivo>
    </e101101>
  </infPedReg>
</pedRegEvento>`;

    const signedXml = signXmlEnveloped(pedXml, 'infPedReg', cert);
    const pedidoRegistroEventoXmlGZipB64 = zlib
      .gzipSync(Buffer.from(signedXml, 'utf8'))
      .toString('base64');

    const res = await mtlsRequest({
      url,
      method: 'POST',
      cert,
      bodyJson: { pedidoRegistroEventoXmlGZipB64 },
    });
    return { res, text: res.body.toString('utf8') };
  };

  let cancelAttempt = await transmitCancel(
    input.ambiente === 'homologacao' ? '1.02' : '1.01'
  );
  if (
    cancelAttempt.res.statusCode === 400 &&
    /TVerNFSe|'versao' attribute is invalid/i.test(cancelAttempt.text)
  ) {
    cancelAttempt = await transmitCancel(
      input.ambiente === 'homologacao' ? '1.01' : '1.02'
    );
  }

  const { res, text } = cancelAttempt;
  if (res.statusCode < 200 || res.statusCode >= 300) {
    const detail =
      extractSefinErrors(text).trim() ||
      `Resposta vazia da Sefin Nacional — verifique a chave de acesso (${chNFSe.length} caracteres).`;
    throw new Error(
      `Falha ao cancelar na Sefin Nacional (HTTP ${res.statusCode}): ${detail}`
    );
  }
  return { ok: true, rawResponse: text };
}

export async function baixarDanfsePdfNacional(input: {
  chaveAcesso: string;
  ambiente: 'homologacao' | 'producao';
  certCreds: { pfxBase64: string; senha: string };
}): Promise<Buffer> {
  const cert = parsePfxCertificate(input.certCreds.pfxBase64, input.certCreds.senha);
  const url = `${getAdnBaseUrl(input.ambiente)}/danfse/${cleanChaveAcesso(input.chaveAcesso)}`;
  const res = await mtlsRequest({
    url,
    method: 'GET',
    cert,
    accept: 'application/pdf',
  });
  if (res.statusCode < 200 || res.statusCode >= 300) {
    throw new Error(
      `DANFSE PDF indisponível no ADN Nacional (HTTP ${res.statusCode}): ${res.body.toString('utf8').slice(0, 250)}`
    );
  }
  return res.body;
}

export async function testarConexaoNacional(input: {
  codIbge: string;
  ambiente: 'homologacao' | 'producao';
  certCreds: { pfxBase64: string; senha: string };
}): Promise<{
  ok: boolean;
  mtlsOk: boolean;
  httpStatus: number;
  sefinHttpStatus: number;
  sefinVersao: string | null;
  subjectCn: string;
  validUntil: string;
  isExpired: boolean;
  convenioAmbienteAtivo: boolean;
  convenioProducaoAtivo: boolean;
  convenioMensagem: string;
  convenioResumo: string;
}> {
  const cert = parsePfxCertificate(input.certCreds.pfxBase64, input.certCreds.senha);
  const ibge = onlyDigits(input.codIbge) || '4211009';

  // 1. Valida handshake mTLS diretamente na API da Sefin Nacional
  const sefinUrl = `${getSefinBaseUrl(input.ambiente)}/nfse/00000000000000000000000000000000000000000000000000`;
  const sefinRes = await mtlsRequest({
    url: sefinUrl,
    method: 'GET',
    cert,
    accept: 'application/json',
  });
  let sefinVersao: string | null = null;
  let sefinErroCodigo: string | null = null;
  try {
    const sefinJson = JSON.parse(sefinRes.body.toString('utf8')) as {
      versaoAplicativo?: string;
      erro?: { codigo?: string };
    };
    sefinVersao = sefinJson.versaoAplicativo ?? null;
    sefinErroCodigo = sefinJson.erro?.codigo ?? null;
  } catch {
    // Ignora parse se não for JSON
  }
  const mtlsOk =
    sefinRes.statusCode === 200 ||
    (sefinRes.statusCode === 404 && (Boolean(sefinVersao) || sefinErroCodigo === 'E2401'));

  // 2. Consulta parâmetros do convênio no endpoint oficial /parametrizacao/{ibge}/convenio
  const convUrl = `${getAdnBaseUrl(input.ambiente)}/parametrizacao/${ibge}/convenio`;
  const convRes = await mtlsRequest({
    url: convUrl,
    method: 'GET',
    cert,
    accept: 'application/json',
  });
  const convText = convRes.body.toString('utf8');
  let convenioAmbienteAtivo = false;
  let convenioMensagem = '';
  try {
    const convJson = JSON.parse(convText) as {
      parametrosConvenio?: { aderenteAmbienteNacional?: number; aderenteEmissorNacional?: number } | null;
      mensagem?: string;
    };
    convenioAmbienteAtivo =
      convRes.statusCode >= 200 &&
      convRes.statusCode < 300 &&
      Boolean(convJson?.parametrosConvenio);
    convenioMensagem = String(convJson?.mensagem ?? '').trim();
  } catch {
    convenioMensagem = convText.slice(0, 200).trim();
  }

  // 3. Se estiver em homologação e o convênio não estiver ativo lá, verifica Produção
  let convenioProducaoAtivo = input.ambiente === 'producao' && convenioAmbienteAtivo;
  if (input.ambiente === 'homologacao' && !convenioAmbienteAtivo) {
    try {
      const prodRes = await mtlsRequest({
        url: `https://adn.nfse.gov.br/parametrizacao/${ibge}/convenio`,
        method: 'GET',
        cert,
        accept: 'application/json',
      });
      if (prodRes.statusCode >= 200 && prodRes.statusCode < 300) {
        const prodJson = JSON.parse(prodRes.body.toString('utf8')) as {
          parametrosConvenio?: { aderenteAmbienteNacional?: number; aderenteEmissorNacional?: number } | null;
        };
        convenioProducaoAtivo = Boolean(prodJson?.parametrosConvenio);
      }
    } catch {
      // Melhor esforço
    }
  }

  return {
    ok: mtlsOk && !cert.isExpired,
    mtlsOk,
    httpStatus: convRes.statusCode,
    sefinHttpStatus: sefinRes.statusCode,
    sefinVersao,
    subjectCn: cert.subjectCn,
    validUntil: cert.validUntil.toISOString(),
    isExpired: cert.isExpired,
    convenioAmbienteAtivo,
    convenioProducaoAtivo,
    convenioMensagem,
    convenioResumo: convText.slice(0, 400),
  };
}

export async function consultarConvenioProducao(
  codIbge: string,
  certCreds: { pfxBase64: string; senha: string }
): Promise<{
  httpStatus: number;
  aderenteAmbienteNacional: number;
  aderenteEmissorNacional: number;
  situacaoRfb: number;
  mensagem: string;
}> {
  const cert = parsePfxCertificate(certCreds.pfxBase64, certCreds.senha);
  const ibge = onlyDigits(codIbge);
  const url = `https://adn.nfse.gov.br/parametrizacao/${ibge}/convenio`;

  let res: MtlsResponse | null = null;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      res = await mtlsRequest({
        url,
        method: 'GET',
        cert,
        accept: 'application/json',
        timeoutMs: 12000,
      });
      break;
    } catch (err) {
      lastErr = err;
    }
  }

  if (!res) {
    throw lastErr instanceof Error
      ? lastErr
      : new Error('Tempo esgotado ao consultar o Portal Nacional da NFS-e.');
  }

  const text = res.body.toString('utf8');
  let aderenteAmbienteNacional = 0;
  let aderenteEmissorNacional = 0;
  let situacaoRfb = 0;
  let mensagem = '';

  try {
    const json = JSON.parse(text) as {
      parametrosConvenio?: {
        aderenteAmbienteNacional?: number;
        aderenteEmissorNacional?: number;
        situacaoEmissaoPadraoContribuintesRFB?: number;
      } | null;
      mensagem?: string;
    };
    const p = json.parametrosConvenio;
    if (p) {
      aderenteAmbienteNacional = Number(p.aderenteAmbienteNacional ?? 0);
      aderenteEmissorNacional = Number(p.aderenteEmissorNacional ?? 0);
      situacaoRfb = Number(p.situacaoEmissaoPadraoContribuintesRFB ?? 0);
    }
    mensagem = String(json.mensagem ?? '').trim();
  } catch {
    mensagem = text.slice(0, 200).trim();
  }

  return {
    httpStatus: res.statusCode,
    aderenteAmbienteNacional,
    aderenteEmissorNacional,
    situacaoRfb,
    mensagem,
  };
}
