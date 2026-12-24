'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Lock, Download, Save, CheckCircle2, AlertCircle } from 'lucide-react';
import { formatCnpj, formatPhone, formatDateTimeBR } from '@/lib/validators';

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
    whatsappPadrao: string;
    certificadoNome: string | null;
    certificadoValidade: string | null;
    temCertificado: boolean;
    lgpdAceitoEm: string | null;
  };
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
        whatsappPadrao: form.whatsappPadrao,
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
          <h2 className="text-base font-bold">Dados fiscais da empresa</h2>
          <p className="text-xs font-mono text-[#525866]">CNPJ: {formatCnpj(form.cnpj)}</p>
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
            <span className="field-hint">Usado no botão &ldquo;Enviar ao contador&rdquo; para disparar o ZIP mensal de XMLs.</span>
            <input id="cfg-cont" type="email" value={form.contadorEmail} onChange={(e) => setForm((p) => ({ ...p, contadorEmail: e.target.value }))} placeholder="fiscal@suacontabilidade.com.br" className="input-field" />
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
