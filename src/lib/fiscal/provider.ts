import crypto from 'node:crypto';
import { buildNfseXml, type NfseXmlData } from './xml-builder';
import { emitirNfseNacional, cancelarNfseNacional } from './nacional';

export type FiscalProviderName = 'simulation' | 'nacional' | 'focusnfe' | 'notaas';

export interface CertCreds {
  pfxBase64: string;
  senha: string;
}

export interface EmitResult {
  provider: FiscalProviderName;
  chaveAcesso: string;
  codigoVerificacao: string;
  numero: number;
  xmlContent: string;
}

export function getActiveFiscalProvider(): FiscalProviderName {
  const env = (process.env.FISCAL_PROVIDER || 'simulation').toLowerCase();
  if (env === 'nacional') return 'nacional';
  if (env === 'focusnfe' && process.env.FOCUS_NFE_TOKEN) return 'focusnfe';
  if (env === 'notaas' && process.env.NOTAAS_API_KEY) return 'notaas';
  return 'simulation';
}

function generateChaveAcesso(cnpj: string, numero: number, competencia: string): string {
  const compDigits = competencia.replace(/\D/g, '').slice(0, 6);
  const numPad = String(numero).padStart(9, '0');
  const randomSuffix = crypto.randomInt(10000000, 99999999).toString();
  return `${compDigits}${cnpj.padStart(14, '0')}${numPad}${randomSuffix}`.slice(0, 44);
}

function generateCodigoVerificacao(): string {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

export async function emitirNfse(
  payload: Omit<NfseXmlData, 'chaveAcesso' | 'codigoVerificacao'>,
  certCreds?: CertCreds | null
): Promise<EmitResult> {
  const provider = getActiveFiscalProvider();

  if (provider === 'nacional') {
    if (!certCreds?.pfxBase64) {
      throw new Error(
        'Para emitir direto no Padrão Nacional, envie seu Certificado Digital A1 (.pfx) e a senha em Ajustes.'
      );
    }
    const nac = await emitirNfseNacional(payload, certCreds);
    return { provider: 'nacional', ...nac };
  }

  if (provider === 'focusnfe' && process.env.FOCUS_NFE_TOKEN) {
    const baseUrl =
      process.env.FOCUS_NFE_ENV === 'producao'
        ? 'https://api.focusnfe.com.br'
        : 'https://homologacao.focusnfe.com.br';
    const ref = `sn-${payload.prestador.cnpj}-${payload.numero}`;
    const authHeader = `Basic ${Buffer.from(`${process.env.FOCUS_NFE_TOKEN}:`).toString('base64')}`;

    const res = await fetch(`${baseUrl}/v2/nfse?ref=${encodeURIComponent(ref)}`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        data_emissao: payload.emitidoEmIso,
        prestador: {
          cnpj: payload.prestador.cnpj,
          inscricao_municipal: payload.prestador.inscricaoMunicipal,
          codigo_municipio: payload.prestador.codIbge,
        },
        tomador: {
          cpf: payload.tomador.tipoPessoa === 'PF' ? payload.tomador.documento : undefined,
          cnpj: payload.tomador.tipoPessoa === 'PJ' ? payload.tomador.documento : undefined,
          razao_social: payload.tomador.nome,
          email: payload.tomador.email || undefined,
          telefone: payload.tomador.telefone || undefined,
          endereco: {
            logradouro: payload.tomador.logradouro || '',
            numero: payload.tomador.numero || 'S/N',
            bairro: payload.tomador.bairro || '',
            codigo_municipio: payload.tomador.codIbge || payload.prestador.codIbge || '',
            uf: payload.tomador.uf || payload.prestador.uf || '',
            cep: payload.tomador.cep || '',
          },
        },
        servico: {
          aliquota: payload.servico.aliquotaIss,
          discriminacao: payload.servico.discriminacao,
          iss_retido: payload.servico.issRetido,
          item_lista_servico: payload.servico.codigoLc116,
          valor_servicos: payload.servico.valorServicos,
          valor_ir: payload.servico.valorIr || undefined,
          valor_pis: payload.servico.valorPis || undefined,
          valor_cofins: payload.servico.valorCofins || undefined,
          valor_csll: payload.servico.valorCsll || undefined,
          valor_inss: payload.servico.valorInss || undefined,
        },
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Erro ao transmitir para Focus NFe: ${errText.slice(0, 300)}`);
    }
    const json = (await res.json()) as Record<string, unknown>;
    const numero = Number(json.numero ?? payload.numero);
    const chaveAcesso = String(
      json.chave_nfe ?? generateChaveAcesso(payload.prestador.cnpj, numero, payload.competencia)
    );
    const codigoVerificacao = String(json.codigo_verificacao ?? generateCodigoVerificacao());
    const xmlContent = buildNfseXml({
      ...payload,
      numero,
      chaveAcesso,
      codigoVerificacao,
    });
    return { provider, chaveAcesso, codigoVerificacao, numero, xmlContent };
  }

  if (provider === 'notaas' && process.env.NOTAAS_API_KEY) {
    const baseUrl =
      process.env.NOTAAS_ENV === 'producao'
        ? 'https://api.notaas.com.br'
        : 'https://sandbox.notaas.com.br';
    const res = await fetch(`${baseUrl}/v1/nfse`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.NOTAAS_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Erro ao transmitir para Notaas: ${errText.slice(0, 300)}`);
    }
    const json = (await res.json()) as Record<string, unknown>;
    const numero = Number(json.numero ?? payload.numero);
    const chaveAcesso = String(
      json.chaveAcesso ?? generateChaveAcesso(payload.prestador.cnpj, numero, payload.competencia)
    );
    const codigoVerificacao = String(json.codigoVerificacao ?? generateCodigoVerificacao());
    const xmlContent = String(
      json.xml ??
        buildNfseXml({
          ...payload,
          numero,
          chaveAcesso,
          codigoVerificacao,
        })
    );
    return { provider, chaveAcesso, codigoVerificacao, numero, xmlContent };
  }

  // Modo simulação / homologação imediata (gera XML completo padrão NFS-e Nacional)
  const chaveAcesso = generateChaveAcesso(payload.prestador.cnpj, payload.numero, payload.competencia);
  const codigoVerificacao = generateCodigoVerificacao();
  const xmlContent = buildNfseXml({
    ...payload,
    chaveAcesso,
    codigoVerificacao,
  });

  return {
    provider: 'simulation',
    chaveAcesso,
    codigoVerificacao,
    numero: payload.numero,
    xmlContent,
  };
}

export async function cancelarNfse(input: {
  chaveAcesso: string;
  motivo: string;
  codigoMotivo?: '1' | '2' | '9';
  cnpjAutor?: string;
  ambiente?: 'homologacao' | 'producao';
  provedorOrigem?: string;
  certCreds?: CertCreds | null;
}): Promise<{ ok: boolean; provider: FiscalProviderName }> {
  const provider =
    input.provedorOrigem === 'nacional' ? 'nacional' : getActiveFiscalProvider();

  if (provider === 'nacional') {
    if (!input.certCreds?.pfxBase64 || !input.cnpjAutor) {
      throw new Error('Certificado Digital A1 necessário para cancelar no Padrão Nacional.');
    }
    await cancelarNfseNacional({
      chaveAcesso: input.chaveAcesso,
      cnpjAutor: input.cnpjAutor,
      motivo: input.motivo,
      codigoMotivo: input.codigoMotivo,
      ambiente: input.ambiente === 'producao' ? 'producao' : 'homologacao',
      certCreds: input.certCreds,
    });
    return { ok: true, provider: 'nacional' };
  }

  return { ok: true, provider };
}
