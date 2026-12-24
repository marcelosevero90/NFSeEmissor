function xmlEsc(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface NfseXmlData {
  chaveAcesso: string;
  codigoVerificacao: string;
  numero: number;
  serie: string;
  ambiente: 'homologacao' | 'producao';
  emitidoEmIso: string;
  competencia: string;
  prestador: {
    cnpj: string;
    razaoSocial: string;
    nomeFantasia?: string | null;
    inscricaoMunicipal?: string | null;
    regimeTributario: string;
    cidade?: string | null;
    uf?: string | null;
    codIbge?: string | null;
    cep?: string | null;
    logradouro?: string | null;
    numero?: string | null;
    bairro?: string | null;
  };
  tomador: {
    tipoPessoa: string;
    documento: string;
    nome: string;
    email?: string | null;
    telefone?: string | null;
    cidade?: string | null;
    uf?: string | null;
    codIbge?: string | null;
    cep?: string | null;
    logradouro?: string | null;
    numero?: string | null;
    bairro?: string | null;
  };
  servico: {
    codigoLc116: string;
    codigoNbs?: string | null;
    discriminacao: string;
    informacoesComplementares?: string | null;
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
  };
}

export function buildNfseXml(data: NfseXmlData): string {
  const tpAmb = data.ambiente === 'producao' ? '1' : '2';
  const docTag = data.tomador.tipoPessoa === 'PF' ? 'CPF' : 'CNPJ';
  const regimeMap: Record<string, string> = {
    mei: '2',
    simples_nacional: '3',
    lucro_presumido: '1',
    lucro_real: '1',
  };
  const opSimpNac = regimeMap[data.prestador.regimeTributario] ?? '3';
  const infoComplXml = data.servico.informacoesComplementares?.trim()
    ? `\n          <infoCompl>\n            <xInfComp>${xmlEsc(data.servico.informacoesComplementares.trim().slice(0, 2000))}</xInfComp>\n          </infoCompl>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<NFSe versao="1.01" xmlns="http://www.sped.fazenda.gov.br/nfse">
  <infNFSe Id="NFS${xmlEsc(data.chaveAcesso)}">
    <xLocEmi>${xmlEsc(data.prestador.cidade ?? '')}</xLocEmi>
    <xLocPrestacao>${xmlEsc(data.prestador.cidade ?? '')}</xLocPrestacao>
    <nNFSe>${xmlEsc(data.numero)}</nNFSe>
    <cVerif>${xmlEsc(data.codigoVerificacao)}</cVerif>
    <ambGer>${tpAmb}</ambGer>
    <dhProc>${xmlEsc(data.emitidoEmIso)}</dhProc>
    <cStat>100</cStat>
    <emit>
      <CNPJ>${xmlEsc(data.prestador.cnpj)}</CNPJ>
      <IM>${xmlEsc(data.prestador.inscricaoMunicipal ?? '')}</IM>
      <xNome>${xmlEsc(data.prestador.razaoSocial)}</xNome>
      <xFant>${xmlEsc(data.prestador.nomeFantasia ?? data.prestador.razaoSocial)}</xFant>
      <enderNac>
        <xLgr>${xmlEsc(data.prestador.logradouro ?? '')}</xLgr>
        <nro>${xmlEsc(data.prestador.numero ?? 'S/N')}</nro>
        <xBairro>${xmlEsc(data.prestador.bairro ?? '')}</xBairro>
        <cMun>${xmlEsc(data.prestador.codIbge ?? '')}</cMun>
        <UF>${xmlEsc(data.prestador.uf ?? '')}</UF>
        <CEP>${xmlEsc(data.prestador.cep ?? '')}</CEP>
      </enderNac>
    </emit>
    <valores>
      <vBC>${data.servico.valorServicos.toFixed(2)}</vBC>
      <pAliqAplic>${data.servico.aliquotaIss.toFixed(2)}</pAliqAplic>
      <vISSQN>${data.servico.valorIss.toFixed(2)}</vISSQN>
      <vTotalRet>${(
        data.servico.valorIr +
        data.servico.valorPis +
        data.servico.valorCofins +
        data.servico.valorCsll +
        data.servico.valorInss +
        (data.servico.issRetido ? data.servico.valorIss : 0)
      ).toFixed(2)}</vTotalRet>
      <vLiq>${data.servico.valorLiquido.toFixed(2)}</vLiq>
    </valores>
    <DPS versao="1.01">
      <infDPS Id="DPS${xmlEsc(data.chaveAcesso)}">
        <tpAmb>${tpAmb}</tpAmb>
        <dhEmi>${xmlEsc(data.emitidoEmIso)}</dhEmi>
        <serie>${xmlEsc(data.serie)}</serie>
        <nDPS>${xmlEsc(data.numero)}</nDPS>
        <dCompet>${xmlEsc(data.competencia)}-01</dCompet>
        <prest>
          <CNPJ>${xmlEsc(data.prestador.cnpj)}</CNPJ>
          <regTrib>
            <opSimpNac>${opSimpNac}</opSimpNac>
          </regTrib>
        </prest>
        <toma>
          <${docTag}>${xmlEsc(data.tomador.documento)}</${docTag}>
          <xNome>${xmlEsc(data.tomador.nome)}</xNome>
          <end>
            <xLgr>${xmlEsc(data.tomador.logradouro ?? '')}</xLgr>
            <nro>${xmlEsc(data.tomador.numero ?? 'S/N')}</nro>
            <xBairro>${xmlEsc(data.tomador.bairro ?? '')}</xBairro>
            <cMun>${xmlEsc(data.tomador.codIbge ?? '')}</cMun>
            <UF>${xmlEsc(data.tomador.uf ?? '')}</UF>
            <CEP>${xmlEsc(data.tomador.cep ?? '')}</CEP>
          </end>
          <fone>${xmlEsc(data.tomador.telefone ?? '')}</fone>
          <email>${xmlEsc(data.tomador.email ?? '')}</email>
        </toma>
        <serv>
          <cServ>
            <cTribNac>${xmlEsc(data.servico.codigoLc116.replace(/\./g, ''))}</cTribNac>
            <xDescServ>${xmlEsc(data.servico.discriminacao)}</xDescServ>
            <cNBS>${xmlEsc(data.servico.codigoNbs ?? '')}</cNBS>
          </cServ>${infoComplXml}
        </serv>
        <valores>
          <vServPrest>
            <vServ>${data.servico.valorServicos.toFixed(2)}</vServ>
          </vServPrest>
          <trib>
            <tribMun>
              <tpRetISSQN>${data.servico.issRetido ? '2' : '1'}</tpRetISSQN>
              <pAliq>${data.servico.aliquotaIss.toFixed(2)}</pAliq>
            </tribMun>
            <tribFed>
              <vRetCP>${data.servico.valorInss.toFixed(2)}</vRetCP>
              <vRetIRRF>${data.servico.valorIr.toFixed(2)}</vRetIRRF>
              <vRetCSLL>${data.servico.valorCsll.toFixed(2)}</vRetCSLL>
              <piscofins>
                <vPis>${data.servico.valorPis.toFixed(2)}</vPis>
                <vCofins>${data.servico.valorCofins.toFixed(2)}</vCofins>
              </piscofins>
            </tribFed>
          </trib>
        </valores>
      </infDPS>
    </DPS>
  </infNFSe>
</NFSe>`;
}
