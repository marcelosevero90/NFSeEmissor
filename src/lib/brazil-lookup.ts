import { onlyDigits } from './validators';

export interface CnpjLookupResult {
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string;
  cnaePrincipal: string;
  email: string;
  telefone: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
  codIbge: string;
  situacao: string;
  optanteSimples: boolean;
  optanteMei: boolean;
  source: 'brasilapi' | 'receitaws';
}

export interface CepLookupResult {
  cep: string;
  logradouro: string;
  bairro: string;
  cidade: string;
  uf: string;
  codIbge: string;
  source: 'viacep' | 'brasilapi';
}

export async function lookupCnpj(rawCnpj: string): Promise<CnpjLookupResult> {
  const cnpj = onlyDigits(rawCnpj);
  if (cnpj.length !== 14) {
    throw new Error('CNPJ deve conter 14 dígitos.');
  }

  // Tentativa 1: BrasilAPI
  try {
    const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`, {
      headers: { 'User-Agent': 'NotaClara/1.0' },
      signal: AbortSignal.timeout(7000),
      cache: 'no-store',
    });
    if (res.ok) {
      const d = (await res.json()) as Record<string, unknown>;
      const streetPrefix = String(d.descricao_tipo_de_logradouro ?? '').trim();
      const streetName = String(d.logradouro ?? '').trim();
      return {
        cnpj,
        razaoSocial: String(d.razao_social ?? '').trim(),
        nomeFantasia: String(d.nome_fantasia ?? '').trim(),
        cnaePrincipal: String(d.cnae_fiscal ?? '').trim(),
        email: String(d.email ?? '').trim().toLowerCase(),
        telefone: onlyDigits(String(d.ddd_telefone_1 ?? '')),
        cep: onlyDigits(String(d.cep ?? '')),
        logradouro: [streetPrefix, streetName].filter(Boolean).join(' ').trim(),
        numero: String(d.numero ?? '').trim(),
        complemento: String(d.complemento ?? '').trim(),
        bairro: String(d.bairro ?? '').trim(),
        cidade: String(d.municipio ?? '').trim(),
        uf: String(d.uf ?? '').trim().toUpperCase(),
        codIbge: String(d.codigo_municipio_ibge ?? '').trim(),
        situacao: String(d.descricao_situacao_cadastral ?? '').trim(),
        optanteSimples: Boolean(d.opcao_pelo_simples),
        optanteMei: Boolean(d.opcao_pelo_mei),
        source: 'brasilapi',
      };
    }
  } catch {
    // Cai para fallback ReceitaWS
  }

  // Tentativa 2: ReceitaWS
  const resFallback = await fetch(`https://receitaws.com.br/v1/cnpj/${cnpj}`, {
    headers: { 'User-Agent': 'NotaClara/1.0' },
    signal: AbortSignal.timeout(7000),
    cache: 'no-store',
  });
  if (!resFallback.ok) {
    throw new Error('Não foi possível consultar este CNPJ agora. Preencha manualmente.');
  }
  const r = (await resFallback.json()) as Record<string, unknown>;
  if (r.status === 'ERROR') {
    throw new Error(String(r.message ?? 'CNPJ não encontrado na Receita Federal.'));
  }
  const atividade = Array.isArray(r.atividade_principal) ? (r.atividade_principal[0] as Record<string, unknown>) : null;
  const simplesObj = (r.simples ?? {}) as Record<string, unknown>;
  const simeiObj = (r.simei ?? {}) as Record<string, unknown>;
  return {
    cnpj,
    razaoSocial: String(r.nome ?? '').trim(),
    nomeFantasia: String(r.fantasia ?? '').trim(),
    cnaePrincipal: onlyDigits(String(atividade?.code ?? '')),
    email: String(r.email ?? '').trim().toLowerCase(),
    telefone: onlyDigits(String(r.telefone ?? '').split('/')[0]),
    cep: onlyDigits(String(r.cep ?? '')),
    logradouro: String(r.logradouro ?? '').trim(),
    numero: String(r.numero ?? '').trim(),
    complemento: String(r.complemento ?? '').trim(),
    bairro: String(r.bairro ?? '').trim(),
    cidade: String(r.municipio ?? '').trim(),
    uf: String(r.uf ?? '').trim().toUpperCase(),
    codIbge: '',
    situacao: String(r.situacao ?? '').trim(),
    optanteSimples: Boolean(simplesObj.optante),
    optanteMei: Boolean(simeiObj.optante),
    source: 'receitaws',
  };
}

export async function lookupCep(rawCep: string): Promise<CepLookupResult> {
  const cep = onlyDigits(rawCep);
  if (cep.length !== 8) {
    throw new Error('CEP deve conter 8 dígitos.');
  }

  // Tentativa 1: ViaCEP
  try {
    const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
      signal: AbortSignal.timeout(5000),
      cache: 'no-store',
    });
    if (res.ok) {
      const d = (await res.json()) as Record<string, unknown>;
      if (!d.erro) {
        return {
          cep,
          logradouro: String(d.logradouro ?? '').trim(),
          bairro: String(d.bairro ?? '').trim(),
          cidade: String(d.localidade ?? '').trim(),
          uf: String(d.uf ?? '').trim().toUpperCase(),
          codIbge: String(d.ibge ?? '').trim(),
          source: 'viacep',
        };
      }
    }
  } catch {
    // Cai para fallback BrasilAPI
  }

  // Tentativa 2: BrasilAPI CEP
  const res2 = await fetch(`https://brasilapi.com.br/api/cep/v2/${cep}`, {
    signal: AbortSignal.timeout(5000),
    cache: 'no-store',
  });
  if (!res2.ok) {
    throw new Error('CEP não encontrado.');
  }
  const b = (await res2.json()) as Record<string, unknown>;
  return {
    cep,
    logradouro: String(b.street ?? '').trim(),
    bairro: String(b.neighborhood ?? '').trim(),
    cidade: String(b.city ?? '').trim(),
    uf: String(b.state ?? '').trim().toUpperCase(),
    codIbge: '',
    source: 'brasilapi',
  };
}
