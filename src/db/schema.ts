import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  doublePrecision,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
  isSuperAdmin: boolean('is_super_admin').default(false).notNull(),
  blockedAt: timestamp('blocked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const authTokens = pgTable(
  'auth_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(), // 'email_verify' | 'password_reset'
    tokenHash: text('token_hash').notNull(),
    code: text('code'), // Código de 6 dígitos para verificação rápida no celular
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('auth_tokens_user_idx').on(table.userId)]
);

export const plans = pgTable('plans', {
  id: text('id').primaryKey(), // 'start' | 'pro' | 'business' | 'corporativo'
  name: text('name').notNull(),
  tagline: text('tagline').notNull(),
  priceCents: integer('price_cents').notNull(),
  osAgendaAddonCents: integer('os_agenda_addon_cents').default(0).notNull(),
  monthlyLimit: integer('monthly_limit').notNull(),
  featuresJson: text('features_json').notNull(),
  recommended: boolean('recommended').default(false).notNull(),
  active: boolean('active').default(true).notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
});

export const accountants = pgTable(
  'accountants',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    codigo: text('codigo').notNull().unique(), // ex: 'CNT-4821'
    nomeResponsavel: text('nome_responsavel').notNull().default(''),
    nomeEscritorio: text('nome_escritorio').notNull(),
    documento: text('documento').notNull(), // CPF ou CNPJ
    crc: text('crc'),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash').notNull().default(''),
    telefoneWhatsapp: text('telefone_whatsapp'),
    cidade: text('cidade'),
    uf: text('uf'),
    ativo: boolean('ativo').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('accountants_codigo_idx').on(table.codigo),
    index('accountants_doc_idx').on(table.documento),
  ]
);

export const companies = pgTable(
  'companies',
  {
    id: text('id').primaryKey(),
    cnpj: text('cnpj').notNull(),
    razaoSocial: text('razao_social').notNull(),
    nomeFantasia: text('nome_fantasia'),
    inscricaoMunicipal: text('inscricao_municipal'),
    cnaePrincipal: text('cnae_principal'),
    regimeTributario: text('regime_tributario').notNull().default('simples_nacional'),
    email: text('email'),
    telefone: text('telefone'),
    cep: text('cep'),
    logradouro: text('logradouro'),
    numero: text('numero'),
    complemento: text('complemento'),
    bairro: text('bairro'),
    cidade: text('cidade'),
    uf: text('uf'),
    codIbge: text('cod_ibge'),
    serieRps: text('serie_rps').notNull().default('1'),
    proximoNumeroRps: integer('proximo_numero_rps').notNull().default(1),
    aliquotaIssPadrao: doublePrecision('aliquota_iss_padrao').notNull().default(2.0),
    ambienteFiscal: text('ambiente_fiscal').notNull().default('homologacao'),
    certificadoNome: text('certificado_nome'),
    certificadoPfxEnc: text('certificado_pfx_enc'),
    certificadoSenhaEnc: text('certificado_senha_enc'),
    certificadoValidade: timestamp('certificado_validade', { withTimezone: true }),
    certAlertaUltimoNivel: integer('cert_alerta_ultimo_nivel'),
    contadorEmail: text('contador_email'),
    contadorAutoEnviar: boolean('contador_auto_enviar').notNull().default(false),
    contadorUltimoEnvioComp: text('contador_ultimo_envio_comp'),
    contadorToken: text('contador_token'),
    accountantId: text('accountant_id').references(() => accountants.id, { onDelete: 'set null' }),
    whatsappPadrao: text('whatsapp_padrao'),
    pixTipoChave: text('pix_tipo_chave'),
    pixChave: text('pix_chave'),
    pixTitular: text('pix_titular'),
    pixIncluirPadrao: boolean('pix_incluir_padrao').notNull().default(false),
    observacaoPadrao: text('observacao_padrao'),
    limiteAnualCustom: doublePrecision('limite_anual_custom'),
    agendaReminderEnabled: boolean('agenda_reminder_enabled').default(true).notNull(),
    agendaReminderDaysBefore: integer('agenda_reminder_days_before').default(1).notNull(),
    agendaReminderSendEmail: boolean('agenda_reminder_send_email').default(true).notNull(),
    agendaReminderSendWhatsapp: boolean('agenda_reminder_send_whatsapp').default(true).notNull(),
    agendaDailyDigestEnabled: boolean('agenda_daily_digest_enabled').default(true).notNull(),
    agendaDailyDigestEmail: boolean('agenda_daily_digest_email').default(true).notNull(),
    agendaDailyDigestWhatsapp: boolean('agenda_daily_digest_whatsapp').default(true).notNull(),
    agendaReminderCustomNote: text('agenda_reminder_custom_note'),
    agendaLastDigestDate: text('agenda_last_digest_date'),
    lgpdAceitoEm: timestamp('lgpd_aceito_em', { withTimezone: true }),
    lgpdVersao: text('lgpd_versao').notNull().default('2026.1'),
    blockedAt: timestamp('blocked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('companies_cnpj_idx').on(table.cnpj),
    index('companies_accountant_idx').on(table.accountantId),
  ]
);

export const companyMembers = pgTable(
  'company_members',
  {
    id: text('id').primaryKey(),
    companyId: text('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('owner'), // 'owner' | 'admin' | 'emissor' | 'contador'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('company_members_unique_idx').on(table.companyId, table.userId),
    index('company_members_user_idx').on(table.userId),
  ]
);

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: text('id').primaryKey(),
    companyId: text('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    planId: text('plan_id')
      .notNull()
      .references(() => plans.id),
    status: text('status').notNull().default('pending'), // 'trial' | 'pending' | 'active' | 'past_due' | 'cancelled'
    provider: text('provider').notNull().default('sandbox'), // 'mercadopago' | 'sandbox'
    externalId: text('external_id'),
    initPointUrl: text('init_point_url'),
    monthlyLimit: integer('monthly_limit').notNull(),
    includeOsAgenda: boolean('include_os_agenda').default(false).notNull(),
    currentPeriodStart: timestamp('current_period_start', { withTimezone: true }).notNull(),
    currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('subscriptions_company_idx').on(table.companyId)]
);

export const payments = pgTable(
  'payments',
  {
    id: text('id').primaryKey(),
    companyId: text('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    subscriptionId: text('subscription_id').references(() => subscriptions.id, {
      onDelete: 'set null',
    }),
    planId: text('plan_id')
      .notNull()
      .references(() => plans.id),
    amountCents: integer('amount_cents').notNull(),
    status: text('status').notNull().default('pending'), // 'paid' | 'pending' | 'overdue' | 'refunded'
    provider: text('provider').notNull().default('mercadopago'), // 'mercadopago' | 'pix_manual' | 'boleto' | 'sandbox'
    externalId: text('external_id'),
    dueDate: timestamp('due_date', { withTimezone: true }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('payments_company_idx').on(table.companyId),
    index('payments_status_idx').on(table.status),
  ]
);

export const lc116Services = pgTable('lc116_services', {
  codigo: text('codigo').primaryKey(), // ex: '01.07'
  descricao: text('descricao').notNull(),
  categoria: text('categoria').notNull(),
  codigoNbs: text('codigo_nbs').notNull(),
  cnaeSugerido: text('cnae_sugerido').notNull(),
  aliquotaIssSugerida: doublePrecision('aliquota_iss_sugerida').notNull().default(2.0),
  retencaoIrSugerida: doublePrecision('retencao_ir_sugerida').notNull().default(0),
});

export const servicePresets = pgTable(
  'service_presets',
  {
    id: text('id').primaryKey(),
    companyId: text('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    nome: text('nome').notNull(),
    codigoLc116: text('codigo_lc116').notNull(),
    codigoNbs: text('codigo_nbs'),
    cnae: text('cnae'),
    descricaoPadrao: text('descricao_padrao').notNull(),
    valorSugerido: doublePrecision('valor_sugerido').notNull().default(0),
    aliquotaIss: doublePrecision('aliquota_iss').notNull().default(2.0),
    issRetido: boolean('iss_retido').notNull().default(false),
    aliquotaIr: doublePrecision('aliquota_ir').notNull().default(0),
    aliquotaPis: doublePrecision('aliquota_pis').notNull().default(0),
    aliquotaCofins: doublePrecision('aliquota_cofins').notNull().default(0),
    aliquotaCsll: doublePrecision('aliquota_csll').notNull().default(0),
    aliquotaInss: doublePrecision('aliquota_inss').notNull().default(0),
    favorito: boolean('favorito').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('service_presets_company_idx').on(table.companyId)]
);

export const customers = pgTable(
  'customers',
  {
    id: text('id').primaryKey(),
    companyId: text('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    tipoPessoa: text('tipo_pessoa').notNull().default('PJ'), // 'PF' | 'PJ'
    documento: text('documento').notNull(),
    nome: text('nome').notNull(),
    nomeFantasia: text('nome_fantasia'),
    inscricaoMunicipal: text('inscricao_municipal'),
    email: text('email'),
    telefoneWhatsapp: text('telefone_whatsapp'),
    cep: text('cep'),
    logradouro: text('logradouro'),
    numero: text('numero'),
    complemento: text('complemento'),
    bairro: text('bairro'),
    cidade: text('cidade'),
    uf: text('uf'),
    codIbge: text('cod_ibge'),
    observacoes: text('observacoes'),
    observacaoPadraoNf: text('observacao_padrao_nf'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('customers_company_idx').on(table.companyId),
    index('customers_doc_idx').on(table.companyId, table.documento),
  ]
);

export const invoices = pgTable(
  'invoices',
  {
    id: text('id').primaryKey(),
    companyId: text('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    customerId: text('customer_id')
      .notNull()
      .references(() => customers.id),
    servicePresetId: text('service_preset_id'),
    numero: integer('numero').notNull(),
    serie: text('serie').notNull().default('1'),
    chaveAcesso: text('chave_acesso').notNull(),
    codigoVerificacao: text('codigo_verificacao').notNull(),
    competencia: text('competencia').notNull(), // 'YYYY-MM'
    status: text('status').notNull().default('autorizada'), // 'autorizada' | 'cancelada'
    ambiente: text('ambiente').notNull().default('homologacao'),
    provedorFiscal: text('provedor_fiscal').notNull().default('simulation'),
    tomadorNome: text('tomador_nome').notNull(),
    tomadorDocumento: text('tomador_documento').notNull(),
    tomadorEmail: text('tomador_email'),
    tomadorWhatsapp: text('tomador_whatsapp'),
    codigoLc116: text('codigo_lc116').notNull(),
    codigoNbs: text('codigo_nbs'),
    discriminacao: text('discriminacao').notNull(),
    informacoesComplementares: text('informacoes_complementares'),
    valorServicos: doublePrecision('valor_servicos').notNull(),
    aliquotaIss: doublePrecision('aliquota_iss').notNull().default(2.0),
    valorIss: doublePrecision('valor_iss').notNull().default(0),
    issRetido: boolean('iss_retido').notNull().default(false),
    valorIr: doublePrecision('valor_ir').notNull().default(0),
    valorPis: doublePrecision('valor_pis').notNull().default(0),
    valorCofins: doublePrecision('valor_cofins').notNull().default(0),
    valorCsll: doublePrecision('valor_csll').notNull().default(0),
    valorInss: doublePrecision('valor_inss').notNull().default(0),
    valorLiquido: doublePrecision('valor_liquido').notNull(),
    xmlContent: text('xml_content').notNull(),
    xmlStorageProvider: text('xml_storage_provider').notNull().default('local'), // 'google_drive' | 'local'
    driveFileId: text('drive_file_id'),
    driveWebViewLink: text('drive_web_view_link'),
    publicToken: text('public_token').notNull().unique(),
    pixPayload: text('pix_payload'),
    pixChave: text('pix_chave'),
    pagoEm: timestamp('pago_em', { withTimezone: true }),
    whatsappEnviadoEm: timestamp('whatsapp_enviado_em', { withTimezone: true }),
    emailEnviadoEm: timestamp('email_enviado_em', { withTimezone: true }),
    emitidoEm: timestamp('emitido_em', { withTimezone: true }).defaultNow().notNull(),
    canceladoEm: timestamp('cancelado_em', { withTimezone: true }),
    motivoCancelamento: text('motivo_cancelamento'),
  },
  (table) => [
    index('invoices_company_idx').on(table.companyId),
    index('invoices_company_comp_idx').on(table.companyId, table.competencia),
    index('invoices_public_token_idx').on(table.publicToken),
  ]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    companyId: text('company_id'),
    userId: text('user_id'),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entityId: text('entity_id'),
    metadataJson: text('metadata_json'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('audit_logs_company_idx').on(table.companyId),
    index('audit_logs_user_idx').on(table.userId),
  ]
);

export const recurringInvoices = pgTable(
  'recurring_invoices',
  {
    id: text('id').primaryKey(),
    companyId: text('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    customerId: text('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    servicePresetId: text('service_preset_id'),
    titulo: text('titulo').notNull(),
    diaEmissao: integer('dia_emissao').notNull().default(5),
    codigoLc116: text('codigo_lc116').notNull(),
    codigoNbs: text('codigo_nbs'),
    discriminacao: text('discriminacao').notNull(),
    informacoesComplementares: text('informacoes_complementares'),
    valorServicos: doublePrecision('valor_servicos').notNull(),
    aliquotaIss: doublePrecision('aliquota_iss').notNull().default(2.0),
    issRetido: boolean('iss_retido').notNull().default(false),
    aliquotaIr: doublePrecision('aliquota_ir').notNull().default(0),
    aliquotaPis: doublePrecision('aliquota_pis').notNull().default(0),
    aliquotaCofins: doublePrecision('aliquota_cofins').notNull().default(0),
    aliquotaCsll: doublePrecision('aliquota_csll').notNull().default(0),
    aliquotaInss: doublePrecision('aliquota_inss').notNull().default(0),
    incluirPix: boolean('incluir_pix').notNull().default(true),
    enviarEmail: boolean('enviar_email').notNull().default(true),
    enviarWhatsapp: boolean('enviar_whatsapp').notNull().default(true),
    ativo: boolean('ativo').notNull().default(true),
    ultimaCompetenciaEmitida: text('ultima_competencia_emitida'),
    ultimoLembreteComp: text('ultimo_lembrete_comp'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('recurring_invoices_company_idx').on(table.companyId)]
);

export const municipalConvenioCache = pgTable('municipal_convenio_cache', {
  codIbge: text('cod_ibge').primaryKey(),
  cidade: text('cidade'),
  uf: text('uf'),
  status: text('status').notNull(), // 'ativo_automatico' | 'ativo_verificacao' | 'nao_aderente'
  aderenteAmbienteNacional: integer('aderente_ambiente_nacional').default(0).notNull(),
  aderenteEmissorNacional: integer('aderente_emissor_nacional').default(0).notNull(),
  situacaoRfb: integer('situacao_rfb').default(0).notNull(),
  mensagem: text('mensagem'),
  checkedAt: timestamp('checked_at', { withTimezone: true }).defaultNow().notNull(),
});

export const platformSettings = pgTable('platform_settings', {
  id: text('id').primaryKey(), // 'default'
  notifyWhatsappNumber: text('notify_whatsapp_number'),
  notifySenderName: text('notify_sender_name').notNull().default('Selo NFS Notificações'),
  whatsappProvider: text('whatsapp_provider').notNull().default('link'), // 'link' | 'evolution' | 'zapi'
  whatsappApiUrl: text('whatsapp_api_url'),
  whatsappInstance: text('whatsapp_instance'),
  whatsappTokenEnc: text('whatsapp_token_enc'),
  whatsappClientTokenEnc: text('whatsapp_client_token_enc'),
  whatsappConnected: boolean('whatsapp_connected').notNull().default(false),
  whatsappConnectedAt: timestamp('whatsapp_connected_at', { withTimezone: true }),
  aiHelpEnabled: boolean('ai_help_enabled').notNull().default(true),
  deepseekApiKeyEnc: text('deepseek_api_key_enc'),
  deepseekModel: text('deepseek_model').notNull().default('deepseek-chat'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const staffMembers = pgTable(
  'staff_members',
  {
    id: text('id').primaryKey(),
    companyId: text('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    nome: text('nome').notNull(),
    cargo: text('cargo'),
    email: text('email'),
    telefoneWhatsapp: text('telefone_whatsapp'),
    corAgenda: text('cor_agenda').notNull().default('#0f6e56'),
    isOwner: boolean('is_owner').notNull().default(false),
    ativo: boolean('ativo').notNull().default(true),
    portalEnabled: boolean('portal_enabled').notNull().default(false),
    passwordHash: text('password_hash'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('staff_members_company_idx').on(table.companyId),
    index('staff_members_email_idx').on(table.email),
  ]
);

export const serviceOrders = pgTable(
  'service_orders',
  {
    id: text('id').primaryKey(),
    companyId: text('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    numero: integer('numero').notNull(),
    customerId: text('customer_id')
      .notNull()
      .references(() => customers.id),
    staffMemberId: text('staff_member_id').references(() => staffMembers.id, {
      onDelete: 'set null',
    }),
    servicePresetId: text('service_preset_id'),
    titulo: text('titulo').notNull(),
    codigoLc116: text('codigo_lc116').notNull(),
    codigoNbs: text('codigo_nbs'),
    discriminacao: text('discriminacao').notNull(),
    observacoesTecnicas: text('observacoes_tecnicas'),
    informacoesComplementares: text('informacoes_complementares'),
    valorServicos: doublePrecision('valor_servicos').notNull().default(0),
    aliquotaIss: doublePrecision('aliquota_iss').notNull().default(2.0),
    issRetido: boolean('iss_retido').notNull().default(false),
    aliquotaIr: doublePrecision('aliquota_ir').notNull().default(0),
    aliquotaPis: doublePrecision('aliquota_pis').notNull().default(0),
    aliquotaCofins: doublePrecision('aliquota_cofins').notNull().default(0),
    aliquotaCsll: doublePrecision('aliquota_csll').notNull().default(0),
    aliquotaInss: doublePrecision('aliquota_inss').notNull().default(0),
    status: text('status').notNull().default('aberta'), // 'aberta' | 'agendada' | 'em_andamento' | 'concluida' | 'faturada' | 'cancelada'
    prioridade: text('prioridade').notNull().default('normal'), // 'baixa' | 'normal' | 'alta' | 'urgente'
    localAtendimento: text('local_atendimento'),
    localLatitude: doublePrecision('local_latitude'),
    localLongitude: doublePrecision('local_longitude'),
    dataPrevista: timestamp('data_prevista', { withTimezone: true }),
    concluidaEm: timestamp('concluida_em', { withTimezone: true }),
    invoiceId: text('invoice_id').references(() => invoices.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('service_orders_company_idx').on(table.companyId),
    index('service_orders_status_idx').on(table.companyId, table.status),
  ]
);

export const appointments = pgTable(
  'appointments',
  {
    id: text('id').primaryKey(),
    companyId: text('company_id')
      .notNull()
      .references(() => companies.id, { onDelete: 'cascade' }),
    customerId: text('customer_id')
      .notNull()
      .references(() => customers.id),
    staffMemberId: text('staff_member_id').references(() => staffMembers.id, {
      onDelete: 'set null',
    }),
    serviceOrderId: text('service_order_id').references(() => serviceOrders.id, {
      onDelete: 'set null',
    }),
    servicePresetId: text('service_preset_id'),
    titulo: text('titulo').notNull(),
    descricaoServico: text('descricao_servico').notNull(),
    codigoLc116: text('codigo_lc116'),
    codigoNbs: text('codigo_nbs'),
    valorEstimado: doublePrecision('valor_estimado').notNull().default(0),
    localAtendimento: text('local_atendimento'),
    localLatitude: doublePrecision('local_latitude'),
    localLongitude: doublePrecision('local_longitude'),
    inicioEm: timestamp('inicio_em', { withTimezone: true }).notNull(),
    fimEm: timestamp('fim_em', { withTimezone: true }).notNull(),
    status: text('status').notNull().default('agendado'), // 'agendado' | 'confirmado' | 'em_atendimento' | 'concluido' | 'cancelado' | 'nao_compareceu'
    observacoes: text('observacoes'),
    reminderEmailSentAt: timestamp('reminder_email_sent_at', { withTimezone: true }),
    reminderWhatsappSentAt: timestamp('reminder_whatsapp_sent_at', { withTimezone: true }),
    invoiceId: text('invoice_id').references(() => invoices.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('appointments_company_inicio_idx').on(table.companyId, table.inicioEm),
    index('appointments_staff_inicio_idx').on(table.staffMemberId, table.inicioEm),
  ]
);

export const whatsappDispatchLogs = pgTable('whatsapp_dispatch_logs', {
  jobKey: text('job_key').primaryKey(),
  companyId: text('company_id'),
  kind: text('kind').notNull(), // 'appointment_reminder' | 'daily_digest_owner' | 'daily_digest_staff'
  recipientPhone: text('recipient_phone'),
  sentAt: timestamp('sent_at', { withTimezone: true }).defaultNow().notNull(),
});
