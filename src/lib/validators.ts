import { z } from 'zod';

export function onlyDigits(value: string | null | undefined): string {
  return (value ?? '').replace(/\D+/g, '');
}

export function isValidCpf(input: string): boolean {
  const cpf = onlyDigits(input);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(cpf[i]) * (10 - i);
  let rest = (sum * 10) % 11;
  if (rest === 10) rest = 0;
  if (rest !== Number(cpf[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) sum += Number(cpf[i]) * (11 - i);
  rest = (sum * 10) % 11;
  if (rest === 10) rest = 0;
  return rest === Number(cpf[10]);
}

export function isValidCnpj(input: string): boolean {
  const cnpj = onlyDigits(input);
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false;

  const calc = (slice: string, weights: number[]) => {
    let sum = 0;
    for (let i = 0; i < weights.length; i++) {
      sum += Number(slice[i]) * weights[i];
    }
    const rem = sum % 11;
    return rem < 2 ? 0 : 11 - rem;
  };

  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const d1 = calc(cnpj.slice(0, 12), w1);
  if (d1 !== Number(cnpj[12])) return false;
  const d2 = calc(cnpj.slice(0, 13), w2);
  return d2 === Number(cnpj[13]);
}

export function formatCnpj(value: string | null | undefined): string {
  const d = onlyDigits(value).slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12, 14)}`;
}

export function formatCpf(value: string | null | undefined): string {
  const d = onlyDigits(value).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9, 11)}`;
}

export function formatDocument(value: string | null | undefined): string {
  const d = onlyDigits(value);
  return d.length <= 11 ? formatCpf(d) : formatCnpj(d);
}

export function formatCep(value: string | null | undefined): string {
  const d = onlyDigits(value).slice(0, 8);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)}-${d.slice(5)}`;
}

export function formatPhone(value: string | null | undefined): string {
  const d = onlyDigits(value).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function formatBRL(value: number | null | undefined): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(value ?? 0));
}

export function formatDateTimeBR(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

export function formatDateBR(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
  }).format(date);
}

export function currentCompetencia(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome completo.'),
  email: z.string().trim().toLowerCase().email('Informe um e-mail válido.'),
  password: z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres.'),
  cnpj: z
    .string()
    .transform(onlyDigits)
    .refine((v) => isValidCnpj(v), 'Informe um CNPJ válido com 14 dígitos.'),
  razaoSocial: z.string().trim().min(2, 'Informe a razão social.'),
  nomeFantasia: z.string().trim().optional().nullable(),
  inscricaoMunicipal: z.string().trim().optional().nullable(),
  cnaePrincipal: z.string().trim().optional().nullable(),
  regimeTributario: z
    .enum(['simples_nacional', 'mei', 'lucro_presumido', 'lucro_real'])
    .default('simples_nacional'),
  telefone: z.string().trim().optional().nullable(),
  cep: z.string().trim().optional().nullable(),
  logradouro: z.string().trim().optional().nullable(),
  numero: z.string().trim().optional().nullable(),
  complemento: z.string().trim().optional().nullable(),
  bairro: z.string().trim().optional().nullable(),
  cidade: z.string().trim().optional().nullable(),
  uf: z.string().trim().max(2).optional().nullable(),
  codIbge: z.string().trim().optional().nullable(),
  planId: z.enum(['trial', 'start', 'pro', 'business', 'corporativo']).default('trial'),
  lgpdAccepted: z.boolean().refine((v) => v === true, 'É necessário aceitar os termos de privacidade e LGPD.'),
});

export const companySchema = z.object({
  cnpj: z
    .string()
    .transform(onlyDigits)
    .refine((v) => isValidCnpj(v), 'CNPJ inválido.'),
  razaoSocial: z.string().trim().min(2, 'Razão social obrigatória.'),
  nomeFantasia: z.string().trim().optional().nullable(),
  inscricaoMunicipal: z.string().trim().optional().nullable(),
  cnaePrincipal: z.string().trim().optional().nullable(),
  regimeTributario: z
    .enum(['simples_nacional', 'mei', 'lucro_presumido', 'lucro_real'])
    .default('simples_nacional'),
  email: z.string().trim().email('E-mail inválido.').optional().or(z.literal('')).nullable(),
  telefone: z.string().trim().optional().nullable(),
  cep: z.string().trim().optional().nullable(),
  logradouro: z.string().trim().optional().nullable(),
  numero: z.string().trim().optional().nullable(),
  complemento: z.string().trim().optional().nullable(),
  bairro: z.string().trim().optional().nullable(),
  cidade: z.string().trim().optional().nullable(),
  uf: z.string().trim().max(2).optional().nullable(),
  codIbge: z.string().trim().optional().nullable(),
  serieRps: z.string().trim().min(1).max(5).default('1'),
  proximoNumeroRps: z.coerce.number().int().min(1).default(1),
  aliquotaIssPadrao: z.coerce.number().min(0).max(5).default(2),
  ambienteFiscal: z.enum(['homologacao', 'producao']).default('homologacao'),
  contadorEmail: z.string().trim().email('E-mail do contador inválido.').optional().or(z.literal('')).nullable(),
  whatsappPadrao: z.string().trim().optional().nullable(),
});

export const customerSchema = z.object({
  tipoPessoa: z.enum(['PF', 'PJ']).default('PJ'),
  documento: z.string().transform(onlyDigits),
  nome: z.string().trim().min(2, 'Informe o nome ou razão social.'),
  nomeFantasia: z.string().trim().optional().nullable(),
  inscricaoMunicipal: z.string().trim().optional().nullable(),
  email: z.string().trim().email('E-mail inválido.').optional().or(z.literal('')).nullable(),
  telefoneWhatsapp: z.string().trim().optional().nullable(),
  cep: z.string().trim().optional().nullable(),
  logradouro: z.string().trim().optional().nullable(),
  numero: z.string().trim().optional().nullable(),
  complemento: z.string().trim().optional().nullable(),
  bairro: z.string().trim().optional().nullable(),
  cidade: z.string().trim().optional().nullable(),
  uf: z.string().trim().max(2).optional().nullable(),
  codIbge: z.string().trim().optional().nullable(),
  observacoes: z.string().trim().optional().nullable(),
  observacaoPadraoNf: z
    .string()
    .trim()
    .max(2000, 'Observação padrão deve ter no máximo 2.000 caracteres.')
    .optional()
    .nullable(),
}).superRefine((val, ctx) => {
  if (val.tipoPessoa === 'PF' && !isValidCpf(val.documento)) {
    ctx.addIssue({ code: 'custom', path: ['documento'], message: 'CPF inválido.' });
  }
  if (val.tipoPessoa === 'PJ' && !isValidCnpj(val.documento)) {
    ctx.addIssue({ code: 'custom', path: ['documento'], message: 'CNPJ inválido.' });
  }
});

export const servicePresetSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome do serviço.'),
  codigoLc116: z.string().trim().min(2, 'Informe o código LC 116.'),
  codigoNbs: z.string().trim().optional().nullable(),
  cnae: z.string().trim().optional().nullable(),
  descricaoPadrao: z.string().trim().min(3, 'Informe a descrição padrão.'),
  valorSugerido: z.coerce.number().min(0).default(0),
  aliquotaIss: z.coerce.number().min(0).max(5).default(2),
  issRetido: z.boolean().default(false),
  aliquotaIr: z.coerce.number().min(0).max(20).default(0),
  aliquotaPis: z.coerce.number().min(0).max(10).default(0),
  aliquotaCofins: z.coerce.number().min(0).max(10).default(0),
  aliquotaCsll: z.coerce.number().min(0).max(10).default(0),
  aliquotaInss: z.coerce.number().min(0).max(20).default(0),
  favorito: z.boolean().default(true),
});

export const emitInvoiceSchema = z.object({
  customerId: z.string().min(1, 'Selecione o cliente.'),
  servicePresetId: z.string().optional().nullable(),
  serviceOrderId: z.string().optional().nullable(),
  appointmentId: z.string().optional().nullable(),
  codigoLc116: z.string().trim().min(2, 'Informe o código LC 116.'),
  codigoNbs: z.string().trim().optional().nullable(),
  discriminacao: z.string().trim().min(5, 'Descreva o serviço prestado.'),
  informacoesComplementares: z
    .string()
    .trim()
    .max(2000, 'Informações complementares deve ter no máximo 2.000 caracteres.')
    .optional()
    .nullable(),
  valorServicos: z.coerce.number().positive('O valor precisa ser maior que zero.'),
  aliquotaIss: z.coerce.number().min(0).max(5).default(2),
  issRetido: z.boolean().default(false),
  aliquotaIr: z.coerce.number().min(0).max(20).default(0),
  aliquotaPis: z.coerce.number().min(0).max(10).default(0),
  aliquotaCofins: z.coerce.number().min(0).max(10).default(0),
  aliquotaCsll: z.coerce.number().min(0).max(10).default(0),
  aliquotaInss: z.coerce.number().min(0).max(20).default(0),
  competencia: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  incluirPix: z.boolean().default(false),
  enviarEmail: z.boolean().default(false),
  enviarWhatsapp: z.boolean().default(false),
});

export const recurringInvoiceSchema = z.object({
  titulo: z.string().trim().min(2, 'Informe um título para a recorrência.'),
  customerId: z.string().min(1, 'Selecione o cliente.'),
  servicePresetId: z.string().optional().nullable(),
  diaEmissao: z.coerce.number().int().min(1).max(28).default(5),
  codigoLc116: z.string().trim().min(2, 'Informe o código LC 116.'),
  codigoNbs: z.string().trim().optional().nullable(),
  discriminacao: z.string().trim().min(5, 'Descreva o serviço prestado.'),
  informacoesComplementares: z
    .string()
    .trim()
    .max(2000, 'Informações complementares deve ter no máximo 2.000 caracteres.')
    .optional()
    .nullable(),
  valorServicos: z.coerce.number().positive('O valor precisa ser maior que zero.'),
  aliquotaIss: z.coerce.number().min(0).max(5).default(2),
  issRetido: z.boolean().default(false),
  aliquotaIr: z.coerce.number().min(0).max(20).default(0),
  aliquotaPis: z.coerce.number().min(0).max(10).default(0),
  aliquotaCofins: z.coerce.number().min(0).max(10).default(0),
  aliquotaCsll: z.coerce.number().min(0).max(10).default(0),
  aliquotaInss: z.coerce.number().min(0).max(20).default(0),
  incluirPix: z.boolean().default(true),
  enviarEmail: z.boolean().default(true),
  enviarWhatsapp: z.boolean().default(true),
  ativo: z.boolean().default(true),
});

export const staffMemberSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome do profissional.'),
  cargo: z.string().trim().max(80).optional().nullable(),
  email: z.string().trim().email('E-mail inválido.').optional().or(z.literal('')).nullable(),
  telefoneWhatsapp: z.string().trim().max(30).optional().nullable(),
  corAgenda: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida.')
    .default('#0f6e56'),
  isOwner: z.boolean().default(false),
  ativo: z.boolean().default(true),
  portalEnabled: z.boolean().default(false),
  portalPassword: z.string().optional().nullable(),
});

export const serviceOrderSchema = z.object({
  customerId: z.string().min(1, 'Selecione o cliente.'),
  staffMemberId: z.string().optional().nullable(),
  servicePresetId: z.string().optional().nullable(),
  titulo: z.string().trim().min(2, 'Informe o título da ordem de serviço.').max(140),
  codigoLc116: z.string().trim().min(2, 'Informe o código LC 116.'),
  codigoNbs: z.string().trim().optional().nullable(),
  discriminacao: z.string().trim().min(5, 'Descreva o serviço a ser realizado.'),
  observacoesTecnicas: z.string().trim().max(2000).optional().nullable(),
  informacoesComplementares: z.string().trim().max(2000).optional().nullable(),
  valorServicos: z.coerce.number().min(0, 'Valor inválido.').default(0),
  aliquotaIss: z.coerce.number().min(0).max(5).default(2),
  issRetido: z.boolean().default(false),
  aliquotaIr: z.coerce.number().min(0).max(20).default(0),
  aliquotaPis: z.coerce.number().min(0).max(10).default(0),
  aliquotaCofins: z.coerce.number().min(0).max(10).default(0),
  aliquotaCsll: z.coerce.number().min(0).max(10).default(0),
  aliquotaInss: z.coerce.number().min(0).max(20).default(0),
  status: z
    .enum(['aberta', 'agendada', 'em_andamento', 'concluida', 'faturada', 'cancelada'])
    .default('aberta'),
  prioridade: z.enum(['baixa', 'normal', 'alta', 'urgente']).default('normal'),
  dataPrevista: z.string().optional().nullable(),
  agendarInicioEm: z.string().optional().nullable(),
  agendarFimEm: z.string().optional().nullable(),
  localAtendimento: z.string().trim().max(240).optional().nullable(),
  localLatitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  localLongitude: z.coerce.number().min(-180).max(180).optional().nullable(),
});

export const appointmentSchema = z.object({
  customerId: z.string().min(1, 'Selecione o cliente.'),
  staffMemberId: z.string().optional().nullable(),
  serviceOrderId: z.string().optional().nullable(),
  servicePresetId: z.string().optional().nullable(),
  titulo: z.string().trim().min(2, 'Informe o título do atendimento.').max(140),
  descricaoServico: z.string().trim().min(3, 'Informe a descrição do serviço.'),
  codigoLc116: z.string().trim().optional().nullable(),
  codigoNbs: z.string().trim().optional().nullable(),
  valorEstimado: z.coerce.number().min(0).default(0),
  localAtendimento: z.string().trim().max(240).optional().nullable(),
  localLatitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  localLongitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  inicioEm: z.string().min(1, 'Informe a data e hora de início.'),
  fimEm: z.string().min(1, 'Informe a data e hora de término.'),
  status: z
    .enum(['agendado', 'confirmado', 'em_atendimento', 'concluido', 'cancelado', 'nao_compareceu'])
    .default('agendado'),
  observacoes: z.string().trim().max(1500).optional().nullable(),
  criarOs: z.boolean().optional(),
});

export const agendaSettingsSchema = z.object({
  agendaReminderEnabled: z.boolean(),
  agendaReminderDaysBefore: z.coerce.number().int().min(0).max(30),
  agendaReminderSendEmail: z.boolean(),
  agendaReminderSendWhatsapp: z.boolean(),
  agendaDailyDigestEnabled: z.boolean(),
  agendaDailyDigestEmail: z.boolean().default(true),
  agendaDailyDigestWhatsapp: z.boolean().default(true),
  agendaReminderCustomNote: z.string().trim().max(500).optional().nullable(),
});
