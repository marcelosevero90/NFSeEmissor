import { eq, and, isNotNull } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies, municipalConvenioCache } from '@/db/schema';
import { decryptSecret } from '@/lib/crypto';
import { lookupCep, lookupCnpj } from '@/lib/brazil-lookup';
import { onlyDigits } from '@/lib/validators';
import { consultarConvenioProducao } from './nacional';

export type MunicipalityCompatStatus =
  | 'ativo_automatico'
  | 'ativo_verificacao'
  | 'nao_aderente';

export interface MunicipalityCheckResult {
  codIbge: string;
  cidade: string;
  uf: string;
  status: MunicipalityCompatStatus;
  title: string;
  description: string;
  canEmit: boolean;
  cached: boolean;
  mensagemGoverno?: string | null;
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

async function resolveCityNameByIbge(
  codIbge: string
): Promise<{ cidade: string; uf: string }> {
  try {
    const res = await fetch(
      `https://servicodados.ibge.gov.br/api/v1/localidades/municipios/${codIbge}`,
      {
        signal: AbortSignal.timeout(5000),
        cache: 'no-store',
      }
    );
    if (!res.ok) return { cidade: '', uf: '' };
    const data = (await res.json()) as {
      nome?: string;
      microrregiao?: { mesorregiao?: { UF?: { sigla?: string } } };
      'regiao-imediata'?: { 'regiao-intermediaria'?: { UF?: { sigla?: string } } };
    };
    const uf =
      data.microrregiao?.mesorregiao?.UF?.sigla ??
      data['regiao-imediata']?.['regiao-intermediaria']?.UF?.sigla ??
      '';
    return {
      cidade: String(data.nome ?? '').trim(),
      uf: String(uf).trim().toUpperCase(),
    };
  } catch {
    return { cidade: '', uf: '' };
  }
}

function buildResult(input: {
  codIbge: string;
  cidade: string;
  uf: string;
  status: MunicipalityCompatStatus;
  cached: boolean;
  mensagemGoverno?: string | null;
}): MunicipalityCheckResult {
  const cityLabel =
    input.cidade && input.uf
      ? `${input.cidade}/${input.uf}`
      : input.cidade || `município IBGE ${input.codIbge}`;

  if (input.status === 'ativo_automatico') {
    return {
      ...input,
      title: 'Cidade 100% compatível com o Portal Nacional',
      description: `${cityLabel} utiliza o Emissor Nacional da NFS-e com liberação automática. Você pode assinar e emitir direto pelo Selo NFS.`,
      canEmit: true,
    };
  }

  if (input.status === 'ativo_verificacao') {
    return {
      ...input,
      title: 'Cidade conveniada ao Portal Nacional (confirme sua habilitação)',
      description: `${cityLabel} possui convênio ativo no Portal Nacional, mas a prefeitura controla a habilitação por CNPJ. MEI emite normalmente; demais empresas devem confirmar se já emitem em nfse.gov.br — recomendamos testar grátis por 7 dias antes de assinar.`,
      canEmit: true,
    };
  }

  return {
    ...input,
    title: 'Cidade ainda não integrada ao Emissor Nacional',
    description: `${cityLabel} ainda utiliza emissor próprio da prefeitura e não aderiu ao Emissor Nacional da NFS-e. Como o Selo NFS emite apenas pelo Padrão Nacional, recomendamos não assinar por enquanto.`,
    canEmit: false,
  };
}

export async function checkMunicipalityNacional(input: {
  q?: string;
  ibge?: string;
  cidade?: string;
  uf?: string;
}): Promise<MunicipalityCheckResult> {
  let codIbge = onlyDigits(input.ibge);
  let cidade = (input.cidade ?? '').trim();
  let uf = (input.uf ?? '').trim().toUpperCase().slice(0, 2);

  if (codIbge.length === 7) {
    if (!cidade) {
      const info = await resolveCityNameByIbge(codIbge);
      cidade = info.cidade;
      uf = uf || info.uf;
    }
  } else {
    const digits = onlyDigits(input.q);
    if (digits.length === 14) {
      const cnpjData = await lookupCnpj(digits);
      codIbge = onlyDigits(cnpjData.codIbge);
      cidade = cnpjData.cidade || cidade;
      uf = cnpjData.uf || uf;
      if (codIbge.length !== 7 && cnpjData.cep) {
        const cepData = await lookupCep(cnpjData.cep);
        codIbge = onlyDigits(cepData.codIbge);
        cidade = cidade || cepData.cidade;
        uf = uf || cepData.uf;
      }
    } else if (digits.length === 8) {
      const cepData = await lookupCep(digits);
      codIbge = onlyDigits(cepData.codIbge);
      cidade = cepData.cidade || cidade;
      uf = cepData.uf || uf;
    } else if (digits.length === 7) {
      codIbge = digits;
      const info = await resolveCityNameByIbge(codIbge);
      cidade = info.cidade;
      uf = info.uf;
    } else {
      throw new Error('Informe um CEP (8 dígitos) ou CNPJ (14 dígitos) válido.');
    }
  }

  if (codIbge.length !== 7) {
    throw new Error(
      'Não foi possível identificar o código IBGE dessa cidade. Tente informar o CEP.'
    );
  }

  const db = await getDb();

  // Verifica cache de 24h no banco
  const [cachedRow] = await db
    .select()
    .from(municipalConvenioCache)
    .where(eq(municipalConvenioCache.codIbge, codIbge))
    .limit(1);

  if (cachedRow && Date.now() - cachedRow.checkedAt.getTime() < CACHE_TTL_MS) {
    const status =
      cachedRow.status === 'ativo_automatico' || cachedRow.status === 'ativo_verificacao'
        ? cachedRow.status
        : 'nao_aderente';
    return buildResult({
      codIbge,
      cidade: cachedRow.cidade || cidade,
      uf: cachedRow.uf || uf,
      status,
      cached: true,
      mensagemGoverno: cachedRow.mensagem,
    });
  }

  // Busca certificado A1 da plataforma armazenado criptografado no banco
  const certCompanies = await db
    .select({
      pfxEnc: companies.certificadoPfxEnc,
      senhaEnc: companies.certificadoSenhaEnc,
      validade: companies.certificadoValidade,
    })
    .from(companies)
    .where(
      and(
        isNotNull(companies.certificadoPfxEnc),
        isNotNull(companies.certificadoSenhaEnc)
      )
    );

  const now = Date.now();
  const validCertRow =
    certCompanies.find((c) => !c.validade || c.validade.getTime() > now) ??
    certCompanies[0];

  if (!validCertRow?.pfxEnc || !validCertRow?.senhaEnc) {
    throw new Error(
      'Consulta oficial temporariamente indisponível. Teste grátis por 7 dias ou fale com nosso suporte.'
    );
  }

  const pfxBase64 = decryptSecret(validCertRow.pfxEnc);
  const senha = decryptSecret(validCertRow.senhaEnc);

  const govRes = await consultarConvenioProducao(codIbge, { pfxBase64, senha });

  if (govRes.httpStatus >= 500 || (govRes.httpStatus !== 200 && govRes.httpStatus !== 404)) {
    throw new Error(
      'O servidor oficial da NFS-e Nacional está instável no momento. Tente novamente em instantes.'
    );
  }

  let status: MunicipalityCompatStatus = 'nao_aderente';
  if (
    govRes.httpStatus >= 200 &&
    govRes.httpStatus < 300 &&
    govRes.aderenteEmissorNacional === 1
  ) {
    status =
      govRes.situacaoRfb === 1 ? 'ativo_automatico' : 'ativo_verificacao';
  }

  const finalCidade = cidade || cachedRow?.cidade || '';
  const finalUf = uf || cachedRow?.uf || '';

  await db
    .insert(municipalConvenioCache)
    .values({
      codIbge,
      cidade: finalCidade || null,
      uf: finalUf || null,
      status,
      aderenteAmbienteNacional: govRes.aderenteAmbienteNacional,
      aderenteEmissorNacional: govRes.aderenteEmissorNacional,
      situacaoRfb: govRes.situacaoRfb,
      mensagem: govRes.mensagem || null,
      checkedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: municipalConvenioCache.codIbge,
      set: {
        cidade: finalCidade || null,
        uf: finalUf || null,
        status,
        aderenteAmbienteNacional: govRes.aderenteAmbienteNacional,
        aderenteEmissorNacional: govRes.aderenteEmissorNacional,
        situacaoRfb: govRes.situacaoRfb,
        mensagem: govRes.mensagem || null,
        checkedAt: new Date(),
      },
    });

  return buildResult({
    codIbge,
    cidade: finalCidade,
    uf: finalUf,
    status,
    cached: false,
    mensagemGoverno: govRes.mensagem || null,
  });
}
