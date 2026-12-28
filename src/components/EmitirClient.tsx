'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  UserPlus,
  Search,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Check,
  MessageCircle,
  Mail,
  ExternalLink,
  Download,
  FilePlus2,
  QrCode,
  Copy,
  X,
} from 'lucide-react';
import {
  formatBRL,
  formatDocument,
  formatCnpj,
  formatCpf,
  formatCep,
  formatPhone,
  onlyDigits,
} from '@/lib/validators';
import { NativeDialog } from './NativeDialog';
import { StatusBadge } from './StatusBadge';

interface CustomerOption {
  id: string;
  tipoPessoa: string;
  documento: string;
  nome: string;
  email: string | null;
  telefoneWhatsapp: string | null;
  cidade: string | null;
  uf: string | null;
  observacaoPadraoNf?: string | null;
}

interface ServiceOption {
  id: string;
  nome: string;
  codigoLc116: string;
  codigoNbs: string;
  descricaoPadrao: string;
  valorSugerido: number;
  aliquotaIss: number;
  issRetido: boolean;
  aliquotaIr: number;
  aliquotaPis: number;
  aliquotaCofins: number;
  aliquotaCsll: number;
  aliquotaInss: number;
}

interface EmittedSummary {
  id: string;
  numero: number;
  chaveAcesso: string;
  codigoVerificacao: string;
  valorServicos: number;
  valorLiquido: number;
  publicUrl: string;
  pixPayload?: string | null;
  whatsappShareUrl: string;
  whatsappDispatched: boolean;
  emailDispatched: boolean;
  xmlStorageProvider: string;
}

export function EmitirClient(props: {
  initialCustomers: CustomerOption[];
  services: ServiceOption[];
  defaultAliquotaIss: number;
  regimeTributario: string;
  ambienteFiscal: string;
  companyPix: {
    configured: boolean;
    pixChave: string | null;
    pixIncluirPadrao: boolean;
  };
  defaultObservacao: string;
  preselectedCustomerId: string;
  repeatData: {
    customerId: string;
    codigoLc116: string;
    codigoNbs: string;
    discriminacao: string;
    informacoesComplementares?: string;
    valorServicos: number;
    aliquotaIss: number;
    issRetido: boolean;
    aliquotaIr: number;
    aliquotaPis: number;
    aliquotaCofins: number;
    aliquotaCsll: number;
    aliquotaInss: number;
  } | null;
  sourceLabel?: string | null;
  sourceServiceOrderId?: string | null;
  sourceAppointmentId?: string | null;
  usageThisMonth: number;
  monthlyLimit: number;
}) {
  const router = useRouter();
  const [customers, setCustomers] = useState(props.initialCustomers);

  const isSimplesOrMei =
    props.regimeTributario === 'simples_nacional' || props.regimeTributario === 'mei';
  const firstSvc = props.services[0];
  const initialCustId = props.preselectedCustomerId || props.initialCustomers[0]?.id || '';
  const initialCustObj = props.initialCustomers.find((c) => c.id === initialCustId);
  const initialAutoObs = initialCustObj?.observacaoPadraoNf?.trim() || props.defaultObservacao.trim() || '';

  const [customerId, setCustomerId] = useState(initialCustId);
  const [customerFilter, setCustomerFilter] = useState('');
  const [obsTouched, setObsTouched] = useState(Boolean(props.repeatData));

  function selectCustomer(newId: string) {
    setCustomerId(newId);
    if (!obsTouched) {
      const nextCust = customers.find((c) => c.id === newId);
      setInformacoesComplementares(
        nextCust?.observacaoPadraoNf?.trim() || props.defaultObservacao.trim() || ''
      );
    }
  }

  const filteredCustomers = useMemo(() => {
    const raw = customerFilter.trim();
    if (!raw) return customers;
    const norm = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const q = norm(raw);
    const digits = onlyDigits(raw);
    return customers.filter((c) => {
      if (norm(c.nome).includes(q)) return true;
      if (digits && c.documento.includes(digits)) return true;
      if (c.cidade && norm(c.cidade).includes(q)) return true;
      if (c.uf && norm(c.uf).includes(q)) return true;
      if (c.email && norm(c.email).includes(q)) return true;
      return false;
    });
  }, [customers, customerFilter]);
  const [servicePresetId, setServicePresetId] = useState(props.repeatData ? '' : firstSvc?.id || '');
  const [codigoLc116, setCodigoLc116] = useState(
    props.repeatData ? props.repeatData.codigoLc116 : firstSvc?.codigoLc116 || '17.01'
  );
  const [codigoNbs, setCodigoNbs] = useState(
    props.repeatData ? props.repeatData.codigoNbs : firstSvc?.codigoNbs || ''
  );
  const [discriminacao, setDiscriminacao] = useState(
    props.repeatData ? props.repeatData.discriminacao : firstSvc?.descricaoPadrao || ''
  );
  const [informacoesComplementares, setInformacoesComplementares] = useState(
    props.repeatData ? (props.repeatData.informacoesComplementares ?? '') : initialAutoObs
  );
  const [valorStr, setValorStr] = useState(
    props.repeatData
      ? String(props.repeatData.valorServicos)
      : firstSvc?.valorSugerido
      ? String(firstSvc.valorSugerido)
      : ''
  );
  const [aliquotaIss, setAliquotaIss] = useState(
    props.repeatData
      ? props.repeatData.aliquotaIss
      : (firstSvc?.aliquotaIss ?? props.defaultAliquotaIss)
  );
  const [issRetido, setIssRetido] = useState(
    props.repeatData ? props.repeatData.issRetido : (firstSvc?.issRetido ?? false)
  );
  const [aliquotaIr, setAliquotaIr] = useState(
    props.repeatData
      ? props.repeatData.aliquotaIr
      : isSimplesOrMei
      ? 0
      : (firstSvc?.aliquotaIr ?? 0)
  );
  const [aliquotaPis, setAliquotaPis] = useState(
    props.repeatData
      ? props.repeatData.aliquotaPis
      : isSimplesOrMei
      ? 0
      : (firstSvc?.aliquotaPis ?? 0)
  );
  const [aliquotaCofins, setAliquotaCofins] = useState(
    props.repeatData
      ? props.repeatData.aliquotaCofins
      : isSimplesOrMei
      ? 0
      : (firstSvc?.aliquotaCofins ?? 0)
  );
  const [aliquotaCsll, setAliquotaCsll] = useState(
    props.repeatData
      ? props.repeatData.aliquotaCsll
      : isSimplesOrMei
      ? 0
      : (firstSvc?.aliquotaCsll ?? 0)
  );
  const [aliquotaInss, setAliquotaInss] = useState(
    props.repeatData ? props.repeatData.aliquotaInss : (firstSvc?.aliquotaInss ?? 0)
  );
  const [showRetencoes, setShowRetencoes] = useState(true);

  const [incluirPix, setIncluirPix] = useState(
    props.companyPix.configured && props.companyPix.pixIncluirPadrao
  );
  const [enviarEmail, setEnviarEmail] = useState(true);
  const [enviarWhatsapp, setEnviarWhatsapp] = useState(true);
  const [pixCopied, setPixCopied] = useState(false);

  const [emitting, setEmitting] = useState(false);
  const [emitModalState, setEmitModalState] = useState<'idle' | 'processing' | 'error'>('idle');
  const [emitStep, setEmitStep] = useState(0);
  const [error, setError] = useState('');
  const [emitted, setEmitted] = useState<EmittedSummary | null>(null);
  const [emailResendMsg, setEmailResendMsg] = useState('');

  useEffect(() => {
    if (emitModalState !== 'processing') return;
    const t1 = window.setTimeout(() => setEmitStep(1), 900);
    const t2 = window.setTimeout(() => setEmitStep(2), 2600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [emitModalState]);

  // Modal de cadastro rápido de cliente
  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [qcLoading, setQcLoading] = useState(false);
  const [qcLookingUp, setQcLookingUp] = useState(false);
  const [qcError, setQcError] = useState('');
  const [qc, setQc] = useState({
    tipoPessoa: 'PJ' as 'PJ' | 'PF',
    documento: '',
    nome: '',
    email: '',
    telefoneWhatsapp: '',
    cep: '',
    logradouro: '',
    numero: '',
    bairro: '',
    cidade: '',
    uf: '',
    codIbge: '',
  });

  function applyService(svcId: string) {
    setServicePresetId(svcId);
    const s = props.services.find((x) => x.id === svcId);
    if (!s) return;
    setCodigoLc116(s.codigoLc116);
    setCodigoNbs(s.codigoNbs);
    setDiscriminacao(s.descricaoPadrao);
    if (s.valorSugerido > 0) setValorStr(String(s.valorSugerido));
    setAliquotaIss(s.aliquotaIss);
    setIssRetido(s.issRetido);
    setAliquotaIr(isSimplesOrMei ? 0 : s.aliquotaIr);
    setAliquotaPis(isSimplesOrMei ? 0 : s.aliquotaPis);
    setAliquotaCofins(isSimplesOrMei ? 0 : s.aliquotaCofins);
    setAliquotaCsll(isSimplesOrMei ? 0 : s.aliquotaCsll);
    setAliquotaInss(s.aliquotaInss);
  }

  const valorNum = useMemo(() => {
    const cleaned = valorStr.replace(/\./g, '').replace(',', '.');
    const parsed = Number(valorStr.includes(',') ? cleaned : valorStr);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [valorStr]);

  const preview = useMemo(() => {
    const iss = (valorNum * aliquotaIss) / 100;
    const ir = (valorNum * aliquotaIr) / 100;
    const pis = (valorNum * aliquotaPis) / 100;
    const cofins = (valorNum * aliquotaCofins) / 100;
    const csll = (valorNum * aliquotaCsll) / 100;
    const inss = (valorNum * aliquotaInss) / 100;
    const retencoes = (issRetido ? iss : 0) + ir + pis + cofins + csll + inss;
    return {
      iss,
      retencoes,
      liquido: Math.max(0, valorNum - retencoes),
    };
  }, [valorNum, aliquotaIss, issRetido, aliquotaIr, aliquotaPis, aliquotaCofins, aliquotaCsll, aliquotaInss]);

  async function lookupQuickCnpj(raw?: string) {
    const digits = onlyDigits(raw ?? qc.documento);
    if (digits.length !== 14) return;
    setQcLookingUp(true);
    setQcError('');
    try {
      const res = await fetch(`/api/lookup/cnpj/${digits}`);
      const d = await res.json();
      if (!res.ok) {
        setQcError(d.error || 'CNPJ não encontrado.');
        return;
      }
      setQc((p) => ({
        ...p,
        documento: formatCnpj(digits),
        nome: d.razaoSocial || p.nome,
        email: d.email || p.email,
        telefoneWhatsapp: d.telefone ? formatPhone(d.telefone) : p.telefoneWhatsapp,
        cep: d.cep ? formatCep(d.cep) : p.cep,
        logradouro: d.logradouro || p.logradouro,
        numero: d.numero || p.numero,
        bairro: d.bairro || p.bairro,
        cidade: d.cidade || p.cidade,
        uf: d.uf || p.uf,
        codIbge: d.codIbge || p.codIbge,
      }));
    } finally {
      setQcLookingUp(false);
    }
  }

  async function lookupQuickCep(raw?: string) {
    const digits = onlyDigits(raw ?? qc.cep);
    if (digits.length !== 8) return;
    const res = await fetch(`/api/lookup/cep/${digits}`);
    if (!res.ok) return;
    const d = await res.json();
    setQc((p) => ({
      ...p,
      cep: formatCep(digits),
      logradouro: d.logradouro || p.logradouro,
      bairro: d.bairro || p.bairro,
      cidade: d.cidade || p.cidade,
      uf: d.uf || p.uf,
      codIbge: d.codIbge || p.codIbge,
    }));
  }

  async function handleSaveQuickCustomer(e: React.FormEvent) {
    e.preventDefault();
    setQcLoading(true);
    setQcError('');
    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(qc),
      });
      const d = await res.json();
      if (!res.ok) {
        setQcError(d.error || 'Erro ao salvar cliente.');
        return;
      }
      const created = d.customer as CustomerOption;
      setCustomers((prev) => [created, ...prev]);
      setCustomerId(created.id);
      setCustomerFilter('');
      setNewCustomerOpen(false);
      setQc({
        tipoPessoa: 'PJ',
        documento: '',
        nome: '',
        email: '',
        telefoneWhatsapp: '',
        cep: '',
        logradouro: '',
        numero: '',
        bairro: '',
        cidade: '',
        uf: '',
        codIbge: '',
      });
    } finally {
      setQcLoading(false);
    }
  }

  async function handleEmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!customerId) {
      setError('Selecione ou cadastre um cliente antes de emitir.');
      setEmitModalState('error');
      return;
    }
    if (valorNum <= 0) {
      setError('Informe um valor maior que zero.');
      setEmitModalState('error');
      return;
    }
    setEmitting(true);
    setEmitStep(0);
    setEmitModalState('processing');
    try {
      const res = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId,
          servicePresetId: servicePresetId || null,
          serviceOrderId: props.sourceServiceOrderId || null,
          appointmentId: props.sourceAppointmentId || null,
          codigoLc116,
          codigoNbs,
          discriminacao,
          informacoesComplementares: informacoesComplementares.trim() || null,
          valorServicos: valorNum,
          aliquotaIss,
          issRetido,
          aliquotaIr,
          aliquotaPis,
          aliquotaCofins,
          aliquotaCsll,
          aliquotaInss,
          incluirPix: props.companyPix.configured && incluirPix,
          enviarEmail,
          enviarWhatsapp,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || 'Erro ao emitir NFS-e.');
        setEmitModalState('error');
        return;
      }
      setEmitModalState('idle');
      setEmailResendMsg('');
      setEmitted(d.invoice);
      router.refresh();
    } catch {
      setError('Erro de comunicação ao emitir a nota.');
      setEmitModalState('error');
    } finally {
      setEmitting(false);
    }
  }

  const isProducao = props.ambienteFiscal === 'producao';
  const selectedCustomer = customers.find((c) => c.id === customerId);

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight">Emitir NFS-e</h1>
            <StatusBadge status={props.ambienteFiscal} />
          </div>
          <p className="text-sm text-[#525866] mt-0.5">
            Uso no mês: <span className="font-mono font-semibold tabular">{props.usageThisMonth}/{props.monthlyLimit}</span> notas
          </p>
        </div>
        <Link href="/app" className="text-sm font-medium text-[#525866] hover:text-[#14181f]">
          Voltar ao painel
        </Link>
      </div>

      {isProducao ? (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-[#ecf6f2] border border-[#bdded3] text-xs sm:text-sm text-[#0f6e56] flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            <strong>Ambiente de Produção (validade fiscal oficial):</strong> a nota será transmitida oficialmente na Sefin Nacional.
          </span>
          <Link href="/app/configuracoes" className="font-semibold underline whitespace-nowrap">
            Alterar em Ajustes
          </Link>
        </div>
      ) : (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-[#fef6e7] border border-[#f3d9a8] text-xs sm:text-sm text-[#7a4700] flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            <strong>Ambiente de Homologação (testes):</strong> esta nota não possui validade fiscal oficial.
          </span>
          <Link href="/app/configuracoes" className="font-semibold underline whitespace-nowrap">
            Alterar em Ajustes
          </Link>
        </div>
      )}

      {props.sourceLabel && (
        <div className="p-3.5 rounded-lg bg-[#ecf6f2] border border-[#bdded3] text-sm text-[#0f6e56] flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{props.sourceLabel} — revise os valores e clique em Emitir NFS-e.</span>
        </div>
      )}

      {error && emitModalState === 'idle' && (
        <div role="alert" className="p-3.5 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-sm text-[#b42318]">
          {error}
        </div>
      )}

      <form onSubmit={handleEmit} className="space-y-5">
        {/* Passo 1: Cliente */}
        <section className="card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#525866]">
              1. Cliente (tomador)
            </h2>
            <button
              type="button"
              onClick={() => setNewCustomerOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f6e56] hover:underline cursor-pointer"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              Novo cliente rápido
            </button>
          </div>

          {customers.length === 0 ? (
            <div className="p-4 rounded-lg bg-[#faf9f5] border border-dashed border-[#cfc9bc] text-center space-y-2.5">
              <p className="text-sm text-[#525866]">Você ainda não cadastrou nenhum cliente.</p>
              <button
                type="button"
                onClick={() => setNewCustomerOpen(true)}
                className="btn-primary text-sm"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                Cadastrar primeiro cliente (busca CNPJ)
              </button>
            </div>
          ) : (
            <>
              <div className="relative">
                <label htmlFor="emit-customer-filter" className="visually-hidden">
                  Filtrar cliente por nome, CNPJ/CPF ou cidade
                </label>
                <Search
                  className="w-4 h-4 text-[#6e7582] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="emit-customer-filter"
                  type="search"
                  value={customerFilter}
                  onChange={(e) => setCustomerFilter(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && customerFilter.trim()) {
                      e.preventDefault();
                      if (filteredCustomers.length === 1) {
                        selectCustomer(filteredCustomers[0].id);
                        setCustomerFilter('');
                      }
                    }
                  }}
                  placeholder="Filtrar cliente por nome, CNPJ/CPF ou cidade..."
                  className="input-field pl-10 pr-9 min-h-[42px] text-sm"
                />
                {customerFilter && (
                  <button
                    type="button"
                    onClick={() => setCustomerFilter('')}
                    aria-label="Limpar filtro de cliente"
                    className="p-1 rounded text-[#6e7582] hover:text-[#14181f] hover:bg-[#f1efe8] absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              {customerFilter.trim() && (
                <div className="space-y-1.5">
                  {filteredCustomers.length > 0 ? (
                    <>
                      <p className="text-[11px] font-medium text-[#6e7582]">
                        {filteredCustomers.length}{' '}
                        {filteredCustomers.length === 1
                          ? 'cliente encontrado — toque para selecionar'
                          : 'clientes encontrados — toque para selecionar'}
                      </p>
                      <div className="max-h-48 overflow-y-auto divide-y divide-[#e4e1d8] border border-[#dcd7cb] rounded-lg bg-white">
                        {filteredCustomers.map((c) => {
                          const isSelected = c.id === customerId;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                selectCustomer(c.id);
                                setCustomerFilter('');
                              }}
                              className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                isSelected ? 'bg-[#ecf6f2]' : 'hover:bg-[#faf9f5]'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#14181f] truncate">
                                  {c.nome}
                                </p>
                                <p className="text-xs font-mono text-[#6e7582] truncate">
                                  {formatDocument(c.documento)}
                                  {c.cidade ? ` • ${c.cidade}/${c.uf}` : ''}
                                </p>
                              </div>
                              {isSelected && (
                                <Check
                                  className="w-4 h-4 text-[#0f6e56] shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div className="p-3 rounded-lg bg-[#faf9f5] border border-dashed border-[#cfc9bc] flex flex-wrap items-center justify-between gap-2 text-xs text-[#525866]">
                      <span>
                        Nenhum cliente encontrado para{' '}
                        <strong>&ldquo;{customerFilter.trim()}&rdquo;</strong>.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const term = customerFilter.trim();
                          const digits = onlyDigits(term);
                          if (digits && !/[a-zA-Z]/.test(term)) {
                            const isPf = digits.length <= 11;
                            setQc((p) => ({
                              ...p,
                              tipoPessoa: isPf ? 'PF' : 'PJ',
                              documento: isPf ? formatCpf(digits) : formatCnpj(digits),
                            }));
                            if (digits.length === 14) lookupQuickCnpj(digits);
                          } else {
                            setQc((p) => ({ ...p, nome: term }));
                          }
                          setNewCustomerOpen(true);
                        }}
                        className="font-semibold text-[#0f6e56] hover:underline cursor-pointer"
                      >
                        + Cadastrar agora
                      </button>
                    </div>
                  )}
                </div>
              )}

              <label htmlFor="emit-customer" className="visually-hidden">Selecione o cliente</label>
              <select
                id="emit-customer"
                required
                value={customerId}
                onChange={(e) => selectCustomer(e.target.value)}
                className="input-field"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome} — {formatDocument(c.documento)}
                  </option>
                ))}
              </select>
              {selectedCustomer && (
                <p className="text-xs text-[#6e7582]">
                  {selectedCustomer.cidade ? `${selectedCustomer.cidade}/${selectedCustomer.uf} • ` : ''}
                  {selectedCustomer.email || 'Sem e-mail'} •{' '}
                  {selectedCustomer.telefoneWhatsapp ? formatPhone(selectedCustomer.telefoneWhatsapp) : 'Sem WhatsApp'}
                </p>
              )}
            </>
          )}
        </section>

        {/* Passo 2: Serviço e Valor */}
        <section className="card p-5 space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#525866]">
            2. Serviço e valor
          </h2>

          {props.services.length > 0 && (
            <div>
              <label htmlFor="emit-service" className="field-label">Usar serviço favorito</label>
              <select
                id="emit-service"
                value={servicePresetId}
                onChange={(e) => applyService(e.target.value)}
                className="input-field"
              >
                <option value="">Personalizar manualmente</option>
                {props.services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome} (LC 116: {s.codigoLc116})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid sm:grid-cols-12 gap-4">
            <div className="sm:col-span-5">
              <label htmlFor="emit-valor" className="field-label">Valor dos serviços (R$) *</label>
              <input
                id="emit-valor"
                type="text"
                inputMode="decimal"
                required
                value={valorStr}
                onChange={(e) => setValorStr(e.target.value.replace(/[^\d.,]/g, ''))}
                placeholder="0,00"
                className="input-field font-mono text-xl font-bold tabular text-[#0f6e56]"
              />
            </div>
            <div className="sm:col-span-4">
              <label htmlFor="emit-lc116" className="field-label">Código LC 116 *</label>
              <input
                id="emit-lc116"
                required
                value={codigoLc116}
                onChange={(e) => setCodigoLc116(e.target.value)}
                className="input-field font-mono"
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="emit-iss" className="field-label">ISS (%)</label>
              <input
                id="emit-iss"
                type="number"
                step="0.01"
                min="0"
                max="5"
                value={aliquotaIss}
                onChange={(e) => setAliquotaIss(Number(e.target.value))}
                className="input-field font-mono tabular"
              />
            </div>
          </div>

          <div>
            <label htmlFor="emit-desc" className="field-label">Descrição que sai na nota *</label>
            <textarea
              id="emit-desc"
              required
              minLength={5}
              value={discriminacao}
              onChange={(e) => setDiscriminacao(e.target.value)}
              placeholder="Ex: Serviços de consultoria técnica referente a dezembro/2026."
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="emit-inf-comp" className="field-label">
              Informações complementares / Observações (opcional)
            </label>
            <span className="field-hint">
              Sai no bloco oficial &ldquo;Informações Complementares&rdquo; da NFS-e (ex: dados bancários, nº do pedido/contrato, tributos aproximados).
            </span>
            <textarea
              id="emit-inf-comp"
              maxLength={2000}
              rows={3}
              value={informacoesComplementares}
              onChange={(e) => {
                setObsTouched(true);
                setInformacoesComplementares(e.target.value);
              }}
              placeholder="Ex: Dados bancários, nº do pedido/contrato ou observações exigidas pelo cliente..."
              className="input-field min-h-[78px]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-sm text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                checked={issRetido}
                onChange={(e) => setIssRetido(e.target.checked)}
                className="w-4 h-4 accent-[#0f6e56]"
              />
              ISS retido pelo cliente
            </label>
            <button
              type="button"
              onClick={() => setShowRetencoes((v) => !v)}
              className="text-xs font-semibold text-[#0f6e56] hover:underline cursor-pointer"
            >
              {showRetencoes ? 'Ocultar retenções federais' : 'Informar retenções (IR, PIS, COFINS, CSLL, INSS)'}
            </button>
          </div>

          {showRetencoes && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 p-3.5 rounded-lg bg-[#faf9f5] border border-[#e4e1d8]">
              {[
                ['IR (%)', aliquotaIr, setAliquotaIr],
                ['PIS (%)', aliquotaPis, setAliquotaPis],
                ['COFINS (%)', aliquotaCofins, setAliquotaCofins],
                ['CSLL (%)', aliquotaCsll, setAliquotaCsll],
                ['INSS (%)', aliquotaInss, setAliquotaInss],
              ].map(([label, val, setter]) => (
                <div key={label as string}>
                  <label className="text-[11px] font-semibold text-[#525866] block mb-1">
                    {label as string}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="20"
                    value={val as number}
                    onChange={(e) => (setter as (n: number) => void)(Number(e.target.value))}
                    className="input-field min-h-[38px] text-sm font-mono tabular"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Resumo ao vivo */}
          <div className="grid grid-cols-3 gap-3 p-4 rounded-lg bg-[#faf9f5] border border-[#e4e1d8]">
            <div>
              <p className="text-[11px] font-semibold uppercase text-[#6e7582]">ISS estimado</p>
              <p className="text-sm sm:text-base font-mono font-semibold tabular mt-0.5">{formatBRL(preview.iss)}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase text-[#6e7582]">Retenções</p>
              <p className="text-sm sm:text-base font-mono font-semibold tabular mt-0.5">{formatBRL(preview.retencoes)}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase text-[#0f6e56]">Valor líquido</p>
              <p className="text-sm sm:text-base font-mono font-bold tabular text-[#0f6e56] mt-0.5">{formatBRL(preview.liquido)}</p>
            </div>
          </div>
        </section>

        {/* Passo 3: Envio automático */}
        <section className="card p-5 space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#525866]">
            3. Entrega ao cliente
          </h2>
          <div className="flex flex-col sm:flex-row flex-wrap gap-4">
            <label className="inline-flex items-center gap-2 text-sm text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                checked={enviarEmail}
                onChange={(e) => setEnviarEmail(e.target.checked)}
                className="w-4 h-4 accent-[#0f6e56]"
              />
              Enviar link + XML por e-mail
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                checked={enviarWhatsapp}
                onChange={(e) => setEnviarWhatsapp(e.target.checked)}
                className="w-4 h-4 accent-[#0f6e56]"
              />
              Preparar/enviar link por WhatsApp
            </label>
          </div>
          {props.companyPix.configured ? (
            <label className="inline-flex items-start gap-2.5 text-sm text-[#14181f] cursor-pointer pt-2 border-t border-[#eeebe3] w-full">
              <input
                type="checkbox"
                checked={incluirPix}
                onChange={(e) => setIncluirPix(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#0f6e56]"
              />
              <span>
                <span className="font-semibold inline-flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 text-[#0f6e56]" aria-hidden="true" />
                  Incluir Pix (QR Code + Copia e Cola) no valor líquido de {formatBRL(preview.liquido)}
                </span>
                <span className="block text-xs text-[#6e7582]">
                  Chave: <span className="font-mono">{props.companyPix.pixChave}</span> — cai direto na sua conta.
                </span>
              </span>
            </label>
          ) : (
            <p className="text-xs text-[#6e7582] pt-2 border-t border-[#eeebe3]">
              Quer cobrar junto com a nota?{' '}
              <Link href="/app/configuracoes" className="text-[#0f6e56] font-semibold hover:underline">
                Cadastre sua chave Pix em Ajustes
              </Link>{' '}
              para gerar QR Code + Copia e Cola automaticamente.
            </p>
          )}
          {enviarEmail && (
            <p className="p-3 rounded-lg bg-[#fef6e7] border border-[#f3d9a8] text-xs text-[#7a4700] leading-relaxed">
              <strong>Dica:</strong> o e-mail pode cair na caixa de <strong>Spam / Lixo Eletrônico</strong> do destinatário — avise seu cliente para verificar lá caso não encontre na caixa de entrada.
            </p>
          )}
        </section>

        <button
          type="submit"
          disabled={emitting || customers.length === 0}
          className="btn-primary w-full min-h-[52px] text-base"
        >
          <FilePlus2 className="w-5 h-5" aria-hidden="true" />
          {emitting
            ? 'Emitindo e salvando XML...'
            : `Emitir NFS-e de ${formatBRL(valorNum)} (${isProducao ? 'Produção' : 'Homologação'})`}
        </button>
      </form>

      {/* Overlay bloqueante: acompanhamento em tempo real e resultado/erro na frente do usuário */}
      {emitModalState !== 'idle' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="emit-overlay-title"
          className="fixed inset-0 z-50 bg-[#14181f]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#e4e1d8] rounded-xl shadow-[0_24px_60px_rgba(20,24,31,0.22)] w-full max-w-md p-6 space-y-5">
            {emitModalState === 'processing' ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-[#ecf6f2] border border-[#bdded3] flex items-center justify-center shrink-0">
                    <Loader2 className="w-5 h-5 text-[#0f6e56] animate-spin" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="emit-overlay-title" className="text-lg font-bold text-[#14181f]">
                      Emitindo NFS-e...
                    </h2>
                    <p className="text-xs text-[#6e7582]">
                      Aguarde alguns segundos. Não feche esta página.
                    </p>
                  </div>
                </div>

                <ol className="space-y-2.5 text-sm">
                  {[
                    'Assinando DPS com Certificado Digital A1',
                    'Transmitindo e validando na Sefin Nacional',
                    'Salvando XML no Google Drive e preparando entrega',
                  ].map((label, idx) => {
                    const done = emitStep > idx;
                    const active = emitStep === idx;
                    return (
                      <li
                        key={label}
                        className={`flex items-center gap-2.5 p-2.5 rounded-lg border ${
                          done
                            ? 'bg-[#ecf6f2] border-[#bdded3] text-[#0f6e56]'
                            : active
                            ? 'bg-[#faf9f5] border-[#dcd7cb] text-[#14181f] font-medium'
                            : 'bg-white border-[#eeebe3] text-[#8a909b]'
                        }`}
                      >
                        {done ? (
                          <Check className="w-4 h-4 shrink-0 text-[#0f6e56]" aria-hidden="true" />
                        ) : active ? (
                          <Loader2 className="w-4 h-4 shrink-0 animate-spin text-[#0f6e56]" aria-hidden="true" />
                        ) : (
                          <span className="w-2 h-2 mx-1 rounded-full bg-[#cfc9bc] shrink-0" aria-hidden="true" />
                        )}
                        <span className="text-xs sm:text-sm">{label}</span>
                      </li>
                    );
                  })}
                </ol>
              </>
            ) : (
              <>
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-full bg-[#fef3f2] border border-[#f5ccc8] flex items-center justify-center shrink-0">
                    <AlertCircle className="w-5 h-5 text-[#b42318]" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="emit-overlay-title" className="text-lg font-bold text-[#14181f]">
                      Não foi possível emitir a NFS-e
                    </h2>
                    <p className="text-xs text-[#6e7582]">
                      Revise o detalhe abaixo — seus dados preenchidos continuam salvos na tela.
                    </p>
                  </div>
                </div>

                <div
                  role="alert"
                  className="p-3.5 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-xs sm:text-sm text-[#b42318] break-words leading-relaxed max-h-56 overflow-y-auto"
                >
                  {error}
                </div>

                <button
                  type="button"
                  onClick={() => setEmitModalState('idle')}
                  className="btn-primary w-full text-sm"
                >
                  Entendi, revisar dados
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Dialog: Cadastro rápido de cliente */}
      <NativeDialog
        open={newCustomerOpen}
        onClose={() => setNewCustomerOpen(false)}
        title="Cadastrar cliente rápido"
      >
        <form onSubmit={handleSaveQuickCustomer} className="space-y-4">
          {qcError && (
            <div role="alert" className="p-3 rounded-lg bg-[#fef3f2] border border-[#f5ccc8] text-xs text-[#b42318]">
              {qcError}
            </div>
          )}
          <div className="flex gap-4">
            <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input
                type="radio"
                name="qc-tipo"
                checked={qc.tipoPessoa === 'PJ'}
                onChange={() => setQc((p) => ({ ...p, tipoPessoa: 'PJ', documento: '' }))}
                className="accent-[#0f6e56]"
              />
              Pessoa Jurídica (CNPJ)
            </label>
            <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input
                type="radio"
                name="qc-tipo"
                checked={qc.tipoPessoa === 'PF'}
                onChange={() => setQc((p) => ({ ...p, tipoPessoa: 'PF', documento: '' }))}
                className="accent-[#0f6e56]"
              />
              Pessoa Física (CPF)
            </label>
          </div>

          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <label htmlFor="qc-doc" className="field-label">
                {qc.tipoPessoa === 'PJ' ? 'CNPJ *' : 'CPF *'}
              </label>
              <input
                id="qc-doc"
                required
                inputMode="numeric"
                value={qc.documento}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (qc.tipoPessoa === 'PJ') {
                    const masked = formatCnpj(raw);
                    setQc((p) => ({ ...p, documento: masked }));
                    if (onlyDigits(masked).length === 14) lookupQuickCnpj(masked);
                  } else {
                    setQc((p) => ({ ...p, documento: formatCpf(raw) }));
                  }
                }}
                placeholder={qc.tipoPessoa === 'PJ' ? '00.000.000/0001-00' : '000.000.000-00'}
                className="input-field font-mono tabular"
              />
            </div>
            {qc.tipoPessoa === 'PJ' && (
              <button
                type="button"
                onClick={() => lookupQuickCnpj()}
                disabled={qcLookingUp}
                className="btn-secondary min-h-[46px]"
              >
                {qcLookingUp ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                Buscar
              </button>
            )}
          </div>

          <div>
            <label htmlFor="qc-nome" className="field-label">Nome ou Razão Social *</label>
            <input
              id="qc-nome"
              required
              value={qc.nome}
              onChange={(e) => setQc((p) => ({ ...p, nome: e.target.value }))}
              className="input-field"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="qc-email" className="field-label">E-mail (para enviar a NF)</label>
              <input
                id="qc-email"
                type="email"
                value={qc.email}
                onChange={(e) => setQc((p) => ({ ...p, email: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="qc-wa" className="field-label">WhatsApp</label>
              <input
                id="qc-wa"
                type="tel"
                value={qc.telefoneWhatsapp}
                onChange={(e) => setQc((p) => ({ ...p, telefoneWhatsapp: formatPhone(e.target.value) }))}
                placeholder="(11) 99999-9999"
                className="input-field font-mono tabular"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="qc-cep" className="field-label">CEP</label>
              <input
                id="qc-cep"
                inputMode="numeric"
                value={qc.cep}
                onChange={(e) => {
                  const masked = formatCep(e.target.value);
                  setQc((p) => ({ ...p, cep: masked }));
                  if (onlyDigits(masked).length === 8) lookupQuickCep(masked);
                }}
                placeholder="00000-000"
                className="input-field font-mono tabular"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="qc-cidade" className="field-label">Cidade / UF</label>
              <div className="flex gap-2">
                <input
                  id="qc-cidade"
                  value={qc.cidade}
                  onChange={(e) => setQc((p) => ({ ...p, cidade: e.target.value }))}
                  placeholder="Cidade"
                  className="input-field flex-1"
                />
                <input
                  maxLength={2}
                  aria-label="UF"
                  value={qc.uf}
                  onChange={(e) => setQc((p) => ({ ...p, uf: e.target.value.toUpperCase() }))}
                  placeholder="UF"
                  className="input-field w-16 uppercase text-center"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setNewCustomerOpen(false)} className="btn-secondary">
              Cancelar
            </button>
            <button type="submit" disabled={qcLoading} className="btn-primary">
              {qcLoading ? 'Salvando...' : 'Salvar e usar na nota'}
            </button>
          </div>
        </form>
      </NativeDialog>

      {/* Dialog: Sucesso na emissão */}
      <NativeDialog
        open={Boolean(emitted)}
        onClose={() => {
          setEmitted(null);
          router.push('/app');
        }}
        title={emitted ? `NFS-e nº ${emitted.numero} emitida!` : 'Nota emitida'}
      >
        {emitted && (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-[#ecf6f2] border border-[#bdded3] flex items-center gap-3">
              <CheckCircle2 className="w-7 h-7 text-[#0f6e56] shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-[#0f6e56]">
                  Valor: <span className="font-mono">{formatBRL(emitted.valorServicos)}</span>
                </p>
                <p className="text-xs text-[#374151] mt-0.5">
                  XML arquivado ({emitted.xmlStorageProvider === 'google_drive' ? 'Google Drive' : 'Armazenamento local + nuvem'}).
                </p>
              </div>
            </div>

            {(emitted.emailDispatched || emailResendMsg) && (
              <div
                role="status"
                className="p-3 rounded-lg bg-[#fef6e7] border border-[#f3d9a8] text-xs text-[#7a4700] leading-relaxed"
              >
                {emailResendMsg ||
                  'E-mail enviado com PDF e XML anexados. Avise seu cliente para conferir também a pasta de Spam/Lixo Eletrônico caso não apareça na caixa de entrada.'}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-2.5">
              <a
                href={emitted.whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary w-full text-sm"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                {emitted.whatsappDispatched ? 'Abrir no WhatsApp' : 'Enviar no WhatsApp'}
              </a>
              <a
                href={emitted.publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary w-full text-sm"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                Ver DANFSE / PDF
              </a>
              <a
                href={`/api/invoices/${emitted.id}/xml`}
                className="btn-secondary w-full text-sm"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                Baixar XML
              </a>
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch(`/api/invoices/${emitted.id}/send-email`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
                  if (res.ok) {
                    setEmailResendMsg(
                      'E-mail enviado com PDF e XML anexados. Avise seu cliente para conferir também a pasta de Spam/Lixo Eletrônico caso não apareça na caixa de entrada.'
                    );
                  } else {
                    const errData = await res.json().catch(() => ({}));
                    setEmailResendMsg(errData.error || 'Não foi possível enviar o e-mail agora.');
                  }
                }}
                className="btn-secondary w-full text-sm"
              >
                <Mail className="w-4 h-4" aria-hidden="true" />
                {emitted.emailDispatched || emailResendMsg ? 'Reenviar e-mail' : 'Enviar por e-mail'}
              </button>
            </div>

            {emitted.pixPayload && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(emitted.pixPayload!);
                    setPixCopied(true);
                    window.setTimeout(() => setPixCopied(false), 3000);
                  } catch {
                    window.prompt('Copie o código Pix abaixo:', emitted.pixPayload!);
                  }
                }}
                className="btn-secondary w-full text-sm border-[#bdded3] bg-[#ecf6f2] text-[#0f6e56]"
              >
                {pixCopied ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
                {pixCopied
                  ? 'Pix Copia e Cola copiado!'
                  : `Copiar Pix Copia e Cola (${formatBRL(emitted.valorLiquido)})`}
              </button>
            )}

            <div className="pt-2 border-t border-[#e4e1d8] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEmitted(null);
                  setValorStr('');
                }}
                className="btn-secondary text-sm"
              >
                Emitir outra nota
              </button>
              <Link href="/app" className="btn-primary text-sm">
                Ir ao painel
              </Link>
            </div>
          </div>
        )}
      </NativeDialog>
    </div>
  );
}
