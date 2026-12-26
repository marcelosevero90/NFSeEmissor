'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Lock, Download, Save, CheckCircle2, AlertCircle, QrCode, Copy, Check, FileText, RefreshCw, Search, Link2, Unlink, Loader2 } from 'lucide-react';
import { formatCnpj, formatDocument, formatPhone, formatDateTimeBR } from '@/lib/validators';

interface AccountantInfo {
  id: string;
  codigo: string;
  nomeEscritorio: string;
  nomeResponsavel?: string;
  documento: string;
  crc: string | null;
  email: string;
  telefoneWhatsapp: string | null;
  cidade: string | null;
  uf: string | null;
}

export function ConfiguracoesClient(props: {
  company: {
    cnpj: string;
    razaoSocial: string;
    nomeFantasia: string;
    inscricaoMunicipal: string;
    cnaePrincipal: string;
    codIbge: string;
    regimeTributario: string;
    serieRps: string;
    proximoNumeroRps: number;
    aliquotaIssPadrao: number;
    ambienteFiscal: string;
    contadorEmail: string;
    contadorAutoEnviar: boolean;
    contadorToken: string;
    whatsappPadrao: string;
    pixTipoChave: string;
    pixChave: string;
    pixTitular: string;
    pixIncluirPadrao: boolean;
    observacaoPadrao: string;
    limiteAnualCustom: number | null;
    certificadoNome: string | null;
    certificadoValidade: string | null;
    temCertificado: boolean;
    lgpdAceitoEm: string | null;
  };
  linkedAccountant: AccountantInfo | null;
  integrations: {
    drive: boolean;
    driveMode?: string;
    email: string;
    whatsapp: string;
    fiscal: string;
  };
}) {
  const router = useRouter();
  const [form, setForm] = useState(props.company);
  const certInputRef = useRef<HTMLInputElement>(null);
  const [certPassword, setCertPassword] = useState('');
  const [certFile, setCertFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [copiedContadorLink, setCopiedContadorLink] = useState(false);
  const [limiteAnualStr, setLimiteAnualStr] = useState(
    props.company.limiteAnualCustom ? String(props.company.limiteAnualCustom) : ''
  );
  const [linkedAccountant, setLinkedAccountant] = useState<AccountantInfo | null>(
    props.linkedAccountant
  );
  const [accQuery, setAccQuery] = useState('');
  const [accResults, setAccResults] = useState<AccountantInfo[]>([]);
  const [searchingAcc, setSearchingAcc] = useState(false);
  const [linkingAcc, setLinkingAcc] = useState(false);
  const [testingCert, setTestingCert] = useState(false);
  const [certTestResult, setCertTestResult] = useState<{
    tone: 'success' | 'warn' | 'error';
    text: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  async function handleTestNacional() {
    setTestingCert(true);
    setCertTestResult(null);
    try {
      const res = await fetch('/api/fiscal/test-connection', { method: 'POST' });
      const d = await res.json();
      if (!res.ok || !d.ok) {
        setCertTestResult({
          tone: 'error',
          text: d.error || `Falha na conexão (HTTP ${d.sefinHttpStatus ?? d.httpStatus ?? res.status}). ${d.convenioResumo ?? ''}`,
        });
        return;
      }
      if (d.convenioAmbienteAtivo) {
        setCertTestResult({
          tone: 'success',
          text: `Certificado A1 autenticado via mTLS no Padrão Nacional (${d.ambiente}${d.sefinVersao ? ` • ${d.sefinVersao}` : ''})! Titular: ${d.subjectCn} (válido até ${formatDateTimeBR(d.validUntil)}). Convênio do município IBGE ${d.codIbge} ativo.`,
        });
      } else {
        setCertTestResult({
          tone: 'warn',
          text: `Certificado A1 autenticado via mTLS na Sefin Nacional (${d.ambiente}${d.sefinVersao ? ` • ${d.sefinVersao}` : ''})! Titular: ${d.subjectCn} (válido até ${formatDateTimeBR(d.validUntil)}). Atenção: o convênio do município IBGE ${d.codIbge} retornou "${d.convenioMensagem || 'não ativo'}" em ${d.ambiente}${d.convenioProducaoAtivo ? ', mas está ATIVO no ambiente de Produção do Padrão Nacional' : ''}.`,
        });
      }
    } finally {
      setTestingCert(false);
    }
  }

  async function fileToBase64(file: File): Promise<string> {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (certFile && !certPassword.trim()) {
      setFeedback({
        type: 'error',
        text: 'Informe a senha do Certificado Digital A1 antes de salvar.',
      });
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        razaoSocial: form.razaoSocial,
        nomeFantasia: form.nomeFantasia,
        inscricaoMunicipal: form.inscricaoMunicipal,
        cnaePrincipal: form.cnaePrincipal,
        codIbge: form.codIbge,
        regimeTributario: form.regimeTributario,
        serieRps: form.serieRps,
        proximoNumeroRps: Number(form.proximoNumeroRps),
        aliquotaIssPadrao: Number(form.aliquotaIssPadrao),
        ambienteFiscal: form.ambienteFiscal,
        contadorEmail: form.contadorEmail,
        contadorAutoEnviar: form.contadorAutoEnviar,
        whatsappPadrao: form.whatsappPadrao,
        pixTipoChave: form.pixTipoChave,
        pixChave: form.pixChave,
        pixTitular: form.pixTitular,
        pixIncluirPadrao: form.pixIncluirPadrao,
        observacaoPadrao: form.observacaoPadrao,
        limiteAnualCustom: limiteAnualStr.trim() ? Number(limiteAnualStr.replace(',', '.')) : null,
      };
      if (certFile) {
        payload.certificadoPfxBase64 = await fileToBase64(certFile);
        payload.certificadoNome = certFile.name;
        payload.certificadoSenha = certPassword;
      }

      const res = await fetch('/api/companies/current', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      let data: {
        error?: string;
        certificate?: { filename?: string; validUntil: string };
      } = {};
      try {
        data = await res.json();
      } catch {
        setFeedback({
          type: 'error',
          text: `Resposta inválida do servidor (HTTP ${res.status}). Tente novamente.`,
        });
        return;
      }

      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: data.error || 'Erro ao salvar configurações.',
        });
        return;
      }
      if (data.certificate) {
        setForm((p) => ({
          ...p,
          temCertificado: true,
          certificadoNome: data.certificate?.filename || certFile?.name || p.certificadoNome,
          certificadoValidade: data.certificate!.validUntil,
        }));
      }
      setFeedback({
        type: 'success',
        text: data.certificate
          ? 'Configurações e Certificado Digital A1 salvos com segurança.'
          : 'Configurações salvas com segurança.',
      });
      setCertFile(null);
      setCertPassword('');
      if (certInputRef.current) certInputRef.current.value = '';
      router.refresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error && err.message
            ? `Falha ao salvar: ${err.message}`
            : 'Falha de conexão ao salvar configurações. Tente novamente.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSearchAccountants(term?: string) {
    const q = (term ?? accQuery).trim();
    setSearchingAcc(true);
    try {
      const res = await fetch(`/api/accountants/search?q=${encodeURIComponent(q)}`);
      if (!res.ok) return;
      const d = await res.json();
      setAccResults(d.accountants ?? []);
    } finally {
      setSearchingAcc(false);
    }
  }

  async function handleLinkAccountant(acc: AccountantInfo | null) {
    setLinkingAcc(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/companies/current', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountantId: acc ? acc.id : null,
          syncContadorEmail: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Erro ao atualizar vínculo do contador.' });
        return;
      }
      setLinkedAccountant(data.linkedAccountant ?? null);
      if (acc && !form.contadorEmail) {
        setForm((p) => ({ ...p, contadorEmail: acc.email }));
      }
      setAccResults([]);
      setAccQuery('');
      setFeedback({
        type: 'success',
        text: acc
          ? `Contador ${acc.nomeEscritorio} (${acc.codigo}) vinculado! Ele já pode consultar suas notas e XMLs no Portal do Contador.`
          : 'Vínculo com o contador removido.',
      });
      router.refresh();
    } finally {
      setLinkingAcc(false);
    }
  }

  async function handleGenerateContadorLink() {
    setGeneratingLink(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/companies/current', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gerarContadorToken: true }),
      });
      const data = await res.json();
      if (!res.ok || !data.contadorToken) {
        setFeedback({ type: 'error', text: data.error || 'Erro ao gerar link do contador.' });
        return;
      }
      setForm((p) => ({ ...p, contadorToken: data.contadorToken }));
      const url = `${window.location.origin}/contador/${data.contadorToken}`;
      try {
        await navigator.clipboard.writeText(url);
        setCopiedContadorLink(true);
        window.setTimeout(() => setCopiedContadorLink(false), 3000);
      } catch {
        // segue apenas com exibição
      }
      setFeedback({ type: 'success', text: 'Novo link somente leitura do contador gerado!' });
    } finally {
      setGeneratingLink(false);
    }
  }

  function FeedbackBanner() {
    if (!feedback) return null;
    const isError = feedback.type === 'error';
    return (
      <div
        role={isError ? 'alert' : 'status'}
        className={`p-3.5 rounded-lg border text-sm flex items-center gap-2 ${
          isError
            ? 'bg-[#fef3f2] border-[#f5ccc8] text-[#b42318]'
            : 'bg-[#ecf6f2] border-[#bdded3] text-[#0f6e56]'
        }`}
      >
        {isError ? (
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span>{feedback.text}</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <FeedbackBanner />

      {/* Status das integrações do servidor */}
      <section className="card p-5 space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[#525866]">
          Status das integrações do ambiente
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {[
            ['Google Drive (XMLs)', props.integrations.drive ? `Conectado (${props.integrations.driveMode === 'oauth2' ? 'OAuth2' : 'SA'})` : 'Fallback local', props.integrations.drive],
            ['E-mail transacional', props.integrations.email === 'dev_log' ? 'Modo dev (log)' : props.integrations.email.toUpperCase(), props.integrations.email !== 'dev_log'],
            ['WhatsApp', props.integrations.whatsapp === 'link' ? 'Link wa.me (grátis)' : props.integrations.whatsapp.toUpperCase(), true],
            ['Motor fiscal', props.integrations.fiscal === 'simulation' ? 'Simulação' : props.integrations.fiscal === 'nacional' ? 'Padrão Nacional (R$ 0)' : props.integrations.fiscal.toUpperCase(), props.integrations.fiscal !== 'simulation'],
          ].map(([label, val, ok]) => (
            <div key={label as string} className="p-3 rounded-lg bg-[#faf9f5] border border-[#e4e1d8]">
              <p className="text-[#6e7582] font-medium">{label as string}</p>
              <p className="mt-1 font-semibold inline-flex items-center gap-1.5 text-[#14181f]">
                {ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0f6e56]" aria-hidden="true" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-[#9a5b00]" aria-hidden="true" />
                )}
                {val as string}
              </p>
            </div>
          ))}
        </div>
      </section>

      <form onSubmit={handleSave} className="space-y-6">
        <section className="card p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold">Dados fiscais da empresa</h2>
            <p className="text-xs text-[#525866] mt-0.5">
              Editando ajustes exclusivos de: <strong>{form.nomeFantasia || form.razaoSocial}</strong> •{' '}
              <span className="font-mono">{formatCnpj(form.cnpj)}</span>
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cfg-razao" className="field-label">Razão social</label>
              <input id="cfg-razao" value={form.razaoSocial} onChange={(e) => setForm((p) => ({ ...p, razaoSocial: e.target.value }))} className="input-field" />
            </div>
            <div>
              <label htmlFor="cfg-fant" className="field-label">Nome fantasia</label>
              <input id="cfg-fant" value={form.nomeFantasia} onChange={(e) => setForm((p) => ({ ...p, nomeFantasia: e.target.value }))} className="input-field" />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="cfg-im" className="field-label">Inscrição municipal</label>
              <input id="cfg-im" value={form.inscricaoMunicipal} onChange={(e) => setForm((p) => ({ ...p, inscricaoMunicipal: e.target.value }))} className="input-field font-mono" />
            </div>
            <div>
              <label htmlFor="cfg-ibge" className="field-label">Código IBGE (7 dígitos)</label>
              <input id="cfg-ibge" inputMode="numeric" maxLength={7} value={form.codIbge} onChange={(e) => setForm((p) => ({ ...p, codIbge: e.target.value.replace(/\D/g, '') }))} placeholder="4211009 (Mondaí/SC)" className="input-field font-mono tabular" />
            </div>
            <div>
              <label htmlFor="cfg-serie" className="field-label">Série DPS / RPS</label>
              <input id="cfg-serie" value={form.serieRps} onChange={(e) => setForm((p) => ({ ...p, serieRps: e.target.value }))} className="input-field font-mono" />
            </div>
            <div>
              <label htmlFor="cfg-prox" className="field-label">Próximo nº DPS / RPS</label>
              <input id="cfg-prox" type="number" min="1" value={form.proximoNumeroRps} onChange={(e) => setForm((p) => ({ ...p, proximoNumeroRps: Number(e.target.value) }))} className="input-field font-mono tabular" />
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="cfg-iss" className="field-label">Alíquota ISS padrão (%)</label>
              <input id="cfg-iss" type="number" step="0.01" min="0" max="5" value={form.aliquotaIssPadrao} onChange={(e) => setForm((p) => ({ ...p, aliquotaIssPadrao: Number(e.target.value) }))} className="input-field font-mono tabular" />
            </div>
            <div>
              <label htmlFor="cfg-amb" className="field-label">Ambiente</label>
              <select id="cfg-amb" value={form.ambienteFiscal} onChange={(e) => setForm((p) => ({ ...p, ambienteFiscal: e.target.value }))} className="input-field">
                <option value="homologacao">Homologação (testes)</option>
                <option value="producao">Produção (com valor fiscal)</option>
              </select>
            </div>
            <div>
              <label htmlFor="cfg-wa" className="field-label">WhatsApp padrão</label>
              <input id="cfg-wa" value={form.whatsappPadrao} onChange={(e) => setForm((p) => ({ ...p, whatsappPadrao: formatPhone(e.target.value) }))} className="input-field font-mono tabular" />
            </div>
          </div>
          <div>
            <label htmlFor="cfg-cont" className="field-label">E-mail da contabilidade</label>
            <span className="field-hint">Usado no botão &ldquo;Enviar ao contador&rdquo; e no envio automático mensal.</span>
            <input id="cfg-cont" type="email" value={form.contadorEmail} onChange={(e) => setForm((p) => ({ ...p, contadorEmail: e.target.value }))} placeholder="fiscal@suacontabilidade.com.br" className="input-field" />
          </div>
          <div className="pt-2 border-t border-[#eeebe3] space-y-4">
            {/* Vínculo com contador cadastrado no Selo NFS */}
            <div className="p-4 rounded-lg bg-[#faf9f5] border border-[#e4e1d8] space-y-3">
              <div>
                <p className="text-xs font-bold text-[#14181f]">
                  Contador cadastrado no Selo NFS
                </p>
                <p className="text-[11px] text-[#6e7582]">
                  Se o seu contador já possui conta aqui, busque pelo <strong>nome, CNPJ/CPF, CRC ou código (CNT-...)</strong> para liberar acesso automático no Portal do Contador.
                </p>
              </div>

              {linkedAccountant ? (
                <div className="p-3.5 rounded-lg bg-[#ecf6f2] border border-[#bdded3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-[#0f6e56]">
                        {linkedAccountant.nomeEscritorio}
                      </span>
                      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-white border border-[#bdded3] text-[#0f6e56]">
                        {linkedAccountant.codigo}
                      </span>
                    </div>
                    <p className="text-xs text-[#374151] mt-0.5">
                      <span className="font-mono">{formatDocument(linkedAccountant.documento)}</span>
                      {linkedAccountant.crc ? ` • CRC ${linkedAccountant.crc}` : ''}
                      {linkedAccountant.cidade ? ` • ${linkedAccountant.cidade}/${linkedAccountant.uf}` : ''}
                    </p>
                    <p className="text-xs text-[#525866]">{linkedAccountant.email}</p>
                  </div>
                  <button
                    type="button"
                    disabled={linkingAcc}
                    onClick={() => handleLinkAccountant(null)}
                    className="btn-danger-outline min-h-[36px] px-3 text-xs shrink-0"
                  >
                    <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
                    Desvincular
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Search
                        className="w-4 h-4 text-[#6e7582] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={accQuery}
                        onChange={(e) => setAccQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSearchAccountants();
                          }
                        }}
                        placeholder="Buscar por nome, CNPJ/CPF, CRC ou código CNT-..."
                        className="input-field pl-10 min-h-[40px] text-sm bg-white"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={searchingAcc}
                      onClick={() => handleSearchAccountants()}
                      className="btn-secondary min-h-[40px] px-3.5 text-xs shrink-0"
                    >
                      {searchingAcc ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Buscar'}
                    </button>
                  </div>

                  {accResults.length > 0 && (
                    <div className="divide-y divide-[#e4e1d8] border border-[#dcd7cb] rounded-lg bg-white max-h-52 overflow-y-auto">
                      {accResults.map((acc) => (
                        <div
                          key={acc.id}
                          className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-[#14181f] truncate">
                              {acc.nomeEscritorio}{' '}
                              <span className="font-mono text-[#0f6e56]">({acc.codigo})</span>
                            </p>
                            <p className="text-[11px] font-mono text-[#6e7582] truncate">
                              {formatDocument(acc.documento)}
                              {acc.crc ? ` • CRC ${acc.crc}` : ''}
                              {acc.cidade ? ` • ${acc.cidade}/${acc.uf}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={linkingAcc}
                            onClick={() => handleLinkAccountant(acc)}
                            className="btn-primary min-h-[34px] px-3 text-xs shrink-0"
                          >
                            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Vincular
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <label className="inline-flex items-start gap-2.5 text-sm text-[#14181f] cursor-pointer">
              <input
                type="checkbox"
                checked={form.contadorAutoEnviar}
                onChange={(e) => setForm((p) => ({ ...p, contadorAutoEnviar: e.target.checked }))}
                className="w-4 h-4 mt-0.5 accent-[#0f6e56]"
              />
              <span>
                <strong>Fechamento automático para o contador:</strong> enviar o ZIP mensal de XMLs + CSV todo dia 1º automaticamente.
              </span>
            </label>

            <div className="p-3.5 rounded-lg bg-[#faf9f5] border border-[#e4e1d8] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#14181f]">
                    Link externo somente leitura (para contador não cadastrado)
                  </p>
                  <p className="text-[11px] text-[#6e7582]">
                    Compartilhe este link com sua contabilidade para baixar XMLs por mês sem precisar criar conta ou senha.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={generatingLink}
                  onClick={handleGenerateContadorLink}
                  className="btn-secondary min-h-[36px] px-3 text-xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${generatingLink ? 'animate-spin' : ''}`} aria-hidden="true" />
                  {form.contadorToken ? 'Gerar novo link' : 'Gerar link do contador'}
                </button>
              </div>
              {form.contadorToken && (
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <input
                    readOnly
                    aria-label="Link do portal do contador"
                    value={
                      typeof window !== 'undefined'
                        ? `${window.location.origin}/contador/${form.contadorToken}`
                        : `/contador/${form.contadorToken}`
                    }
                    className="input-field min-h-[38px] text-xs font-mono flex-1 bg-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const url = `${window.location.origin}/contador/${form.contadorToken}`;
                      await navigator.clipboard.writeText(url).catch(() => {});
                      setCopiedContadorLink(true);
                      window.setTimeout(() => setCopiedContadorLink(false), 3000);
                    }}
                    className="btn-secondary min-h-[38px] px-3 text-xs shrink-0"
                  >
                    {copiedContadorLink ? <Check className="w-3.5 h-3.5 text-[#0f6e56]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedContadorLink ? 'Copiado!' : 'Copiar link'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Cobrança via Pix */}
        <section className="card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-[#0f6e56]" aria-hidden="true" />
            <h2 className="text-base font-bold">Cobrança via Pix na NFS-e (opcional)</h2>
          </div>
          <p className="text-xs text-[#525866] leading-relaxed">
            Gera <strong>QR Code e Pix Copia e Cola</strong> oficial do Banco Central no valor líquido da nota (o dinheiro cai direto na sua conta, sem taxas). Se a nota for cancelada, o Pix é ocultado automaticamente.
          </p>
          <div className="grid sm:grid-cols-12 gap-4">
            <div className="sm:col-span-3">
              <label htmlFor="cfg-pix-tipo" className="field-label">Tipo de chave</label>
              <select
                id="cfg-pix-tipo"
                value={form.pixTipoChave}
                onChange={(e) => setForm((p) => ({ ...p, pixTipoChave: e.target.value }))}
                className="input-field"
              >
                <option value="cnpj">CNPJ</option>
                <option value="cpf">CPF</option>
                <option value="email">E-mail</option>
                <option value="telefone">Telefone</option>
                <option value="aleatoria">Chave aleatória</option>
              </select>
            </div>
            <div className="sm:col-span-5">
              <label htmlFor="cfg-pix-chave" className="field-label">Chave Pix</label>
              <input
                id="cfg-pix-chave"
                value={form.pixChave}
                onChange={(e) => setForm((p) => ({ ...p, pixChave: e.target.value }))}
                placeholder="Ex: 00.000.000/0001-00 ou email@empresa.com"
                className="input-field font-mono text-sm"
              />
            </div>
            <div className="sm:col-span-4">
              <label htmlFor="cfg-pix-titular" className="field-label">Nome do titular (recebedor)</label>
              <input
                id="cfg-pix-titular"
                value={form.pixTitular}
                onChange={(e) => setForm((p) => ({ ...p, pixTitular: e.target.value }))}
                placeholder={form.nomeFantasia || form.razaoSocial}
                className="input-field"
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2.5 text-sm text-[#14181f] cursor-pointer">
            <input
              type="checkbox"
              checked={form.pixIncluirPadrao}
              onChange={(e) => setForm((p) => ({ ...p, pixIncluirPadrao: e.target.checked }))}
              className="w-4 h-4 accent-[#0f6e56]"
            />
            Incluir Pix automaticamente nas novas notas emitidas
          </label>
        </section>

        {/* Observações padrão e Termômetro anual */}
        <section className="card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#0f6e56]" aria-hidden="true" />
            <h2 className="text-base font-bold">Observações padrão e meta anual</h2>
          </div>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <label htmlFor="cfg-obs" className="field-label mb-0">
                Texto padrão de Informações Complementares
              </label>
              <button
                type="button"
                onClick={() =>
                  setForm((p) => ({
                    ...p,
                    observacaoPadrao: [
                      p.observacaoPadrao.trim(),
                      'Totais aproximados dos Tributos cfe. Lei nº 12.741/2012: Federais: 13,45%; Estaduais: 0,00%; Municipais: 3,31%.',
                    ]
                      .filter(Boolean)
                      .join('\n'),
                  }))
                }
                className="text-xs font-semibold text-[#0f6e56] hover:underline cursor-pointer"
              >
                + Inserir modelo Lei 12.741/2012
              </button>
            </div>
            <span className="field-hint">
              Já vem preenchido automaticamente em toda nova nota (se o cliente tiver uma observação própria, ela tem prioridade).
            </span>
            <textarea
              id="cfg-obs"
              rows={3}
              maxLength={2000}
              value={form.observacaoPadrao}
              onChange={(e) => setForm((p) => ({ ...p, observacaoPadrao: e.target.value }))}
              placeholder="Ex: Dados bancários, chave Pix ou aviso de tributos aproximados..."
              className="input-field min-h-[84px]"
            />
          </div>
          <div className="max-w-sm">
            <label htmlFor="cfg-lim-anual" className="field-label">
              Meta / limite anual no Termômetro (R$, opcional)
            </label>
            <span className="field-hint">
              Deixe em branco para usar automaticamente R$ 81.000 (MEI) ou R$ 180.000 (1ª faixa do Simples).
            </span>
            <input
              id="cfg-lim-anual"
              type="number"
              min="1"
              step="100"
              value={limiteAnualStr}
              onChange={(e) => setLimiteAnualStr(e.target.value)}
              placeholder="Automático pelo regime tributário"
              className="input-field font-mono tabular"
            />
          </div>
        </section>

        <section className="card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-[#0f6e56]" aria-hidden="true" />
            <h2 className="text-base font-bold">Certificado Digital A1 (.pfx)</h2>
          </div>
          <p className="text-xs text-[#525866]">
            O arquivo e a senha são criptografados com <strong>AES-256-GCM</strong> antes de salvar no banco e nunca voltam para o navegador.
            {form.temCertificado && (
              <span className="block mt-1 text-[#0f6e56] font-semibold">
                Certificado atual cadastrado: {form.certificadoNome || 'certificado-a1.pfx'}
                {form.certificadoValidade
                  ? ` • Válido até ${formatDateTimeBR(form.certificadoValidade)}`
                  : ''}
              </span>
            )}
          </p>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cfg-pfx" className="field-label">Arquivo .pfx / .p12</label>
              <input
                ref={certInputRef}
                id="cfg-pfx"
                type="file"
                accept=".pfx,.p12"
                onChange={(e) => setCertFile(e.target.files?.[0] ?? null)}
                className="input-field py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cfg-pfx-pwd" className="field-label">Senha do certificado</label>
              <input
                id="cfg-pfx-pwd"
                type="password"
                autoComplete="off"
                value={certPassword}
                onChange={(e) => setCertPassword(e.target.value)}
                className="input-field"
              />
            </div>
          </div>
          {form.temCertificado && (
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                disabled={testingCert}
                onClick={handleTestNacional}
                className="btn-secondary text-sm"
              >
                <ShieldCheck className="w-4 h-4 text-[#0f6e56]" aria-hidden="true" />
                {testingCert
                  ? 'Testando conexão mTLS no Gov.br...'
                  : 'Testar Certificado A1 no Padrão Nacional'}
              </button>
              {certTestResult && (
                <div
                  role={certTestResult.tone === 'error' ? 'alert' : 'status'}
                  className={`p-3 rounded-lg text-xs border ${
                    certTestResult.tone === 'success'
                      ? 'bg-[#ecf6f2] border-[#bdded3] text-[#0f6e56]'
                      : certTestResult.tone === 'warn'
                      ? 'bg-[#fef6e7] border-[#f3d9a8] text-[#7a4700]'
                      : 'bg-[#fef3f2] border-[#f5ccc8] text-[#b42318]'
                  }`}
                >
                  {certTestResult.text}
                </div>
              )}
            </div>
          )}
        </section>

        <FeedbackBanner />

        <button type="submit" disabled={saving} className="btn-primary">
          <Save className="w-4 h-4" aria-hidden="true" />
          {saving ? 'Salvando...' : 'Salvar configurações'}
        </button>
      </form>

      {/* Central LGPD */}
      <section className="card p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2 text-[#0f6e56]">
          <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          <h2 className="text-base font-bold text-[#14181f]">Central LGPD (Lei nº 13.709/2018)</h2>
        </div>
        <p className="text-sm text-[#525866]">
          Consentimento registrado em: <strong>{formatDateTimeBR(form.lgpdAceitoEm)}</strong>.
          Baixe a qualquer momento uma cópia completa dos dados da sua empresa, clientes, serviços e trilha de auditoria.
        </p>
        <a href="/api/lgpd/export" className="btn-secondary text-sm">
          <Download className="w-4 h-4" aria-hidden="true" />
          Exportar meus dados (JSON LGPD)
        </a>
      </section>
    </div>
  );
}
