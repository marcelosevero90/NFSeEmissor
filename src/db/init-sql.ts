export const INIT_DDL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  email_verified_at TIMESTAMPTZ,
  is_super_admin BOOLEAN NOT NULL DEFAULT FALSE,
  blocked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  code TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS auth_tokens_user_idx ON auth_tokens(user_id);

CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  os_agenda_addon_cents INTEGER NOT NULL DEFAULT 0,
  monthly_limit INTEGER NOT NULL,
  features_json TEXT NOT NULL,
  recommended BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS accountants (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  codigo TEXT NOT NULL UNIQUE,
  nome_responsavel TEXT NOT NULL DEFAULT '',
  nome_escritorio TEXT NOT NULL,
  documento TEXT NOT NULL,
  crc TEXT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL DEFAULT '',
  telefone_whatsapp TEXT,
  cidade TEXT,
  uf TEXT,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS accountants_codigo_idx ON accountants(codigo);
CREATE INDEX IF NOT EXISTS accountants_doc_idx ON accountants(documento);

CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY,
  cnpj TEXT NOT NULL,
  razao_social TEXT NOT NULL,
  nome_fantasia TEXT,
  inscricao_municipal TEXT,
  cnae_principal TEXT,
  regime_tributario TEXT NOT NULL DEFAULT 'simples_nacional',
  email TEXT,
  telefone TEXT,
  cep TEXT,
  logradouro TEXT,
  numero TEXT,
  complemento TEXT,
  bairro TEXT,
  cidade TEXT,
  uf TEXT,
  cod_ibge TEXT,
  serie_rps TEXT NOT NULL DEFAULT '1',
  proximo_numero_rps INTEGER NOT NULL DEFAULT 1,
  aliquota_iss_padrao DOUBLE PRECISION NOT NULL DEFAULT 2.0,
  ambiente_fiscal TEXT NOT NULL DEFAULT 'homologacao',
  certificado_nome TEXT,
  certificado_pfx_enc TEXT,
  certificado_senha_enc TEXT,
  certificado_validade TIMESTAMPTZ,
  cert_alerta_ultimo_nivel INTEGER,
  contador_email TEXT,
  contador_auto_enviar BOOLEAN NOT NULL DEFAULT FALSE,
  contador_ultimo_envio_comp TEXT,
  contador_token TEXT,
  accountant_id TEXT REFERENCES accountants(id) ON DELETE SET NULL,
  whatsapp_padrao TEXT,
  pix_tipo_chave TEXT,
  pix_chave TEXT,
  pix_titular TEXT,
  pix_incluir_padrao BOOLEAN NOT NULL DEFAULT FALSE,
  observacao_padrao TEXT,
  limite_anual_custom DOUBLE PRECISION,
  agenda_reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  agenda_reminder_days_before INTEGER NOT NULL DEFAULT 1,
  agenda_reminder_send_email BOOLEAN NOT NULL DEFAULT TRUE,
  agenda_reminder_send_whatsapp BOOLEAN NOT NULL DEFAULT TRUE,
  agenda_daily_digest_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  agenda_daily_digest_email BOOLEAN NOT NULL DEFAULT TRUE,
  agenda_daily_digest_whatsapp BOOLEAN NOT NULL DEFAULT TRUE,
  agenda_reminder_custom_note TEXT,
  agenda_last_digest_date TEXT,
  lgpd_aceito_em TIMESTAMPTZ,
  lgpd_versao TEXT NOT NULL DEFAULT '2026.1',
  blocked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS companies_cnpj_idx ON companies(cnpj);

CREATE TABLE IF NOT EXISTS company_members (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'owner',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS company_members_unique_idx ON company_members(company_id, user_id);
CREATE INDEX IF NOT EXISTS company_members_user_idx ON company_members(user_id);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES plans(id),
  status TEXT NOT NULL DEFAULT 'pending',
  provider TEXT NOT NULL DEFAULT 'sandbox',
  external_id TEXT,
  init_point_url TEXT,
  monthly_limit INTEGER NOT NULL,
  include_os_agenda BOOLEAN NOT NULL DEFAULT FALSE,
  current_period_start TIMESTAMPTZ NOT NULL,
  current_period_end TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS subscriptions_company_idx ON subscriptions(company_id);

CREATE TABLE IF NOT EXISTS lc116_services (
  codigo TEXT PRIMARY KEY,
  descricao TEXT NOT NULL,
  categoria TEXT NOT NULL,
  codigo_nbs TEXT NOT NULL,
  cnae_sugerido TEXT NOT NULL,
  aliquota_iss_sugerida DOUBLE PRECISION NOT NULL DEFAULT 2.0,
  retencao_ir_sugerida DOUBLE PRECISION NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS service_presets (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  codigo_lc116 TEXT NOT NULL,
  codigo_nbs TEXT,
  cnae TEXT,
  descricao_padrao TEXT NOT NULL,
  valor_sugerido DOUBLE PRECISION NOT NULL DEFAULT 0,
  aliquota_iss DOUBLE PRECISION NOT NULL DEFAULT 2.0,
  iss_retido BOOLEAN NOT NULL DEFAULT FALSE,
  aliquota_ir DOUBLE PRECISION NOT NULL DEFAULT 0,
  aliquota_pis DOUBLE PRECISION NOT NULL DEFAULT 0,
  aliquota_cofins DOUBLE PRECISION NOT NULL DEFAULT 0,
  aliquota_csll DOUBLE PRECISION NOT NULL DEFAULT 0,
  aliquota_inss DOUBLE PRECISION NOT NULL DEFAULT 0,
  favorito BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS service_presets_company_idx ON service_presets(company_id);

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  tipo_pessoa TEXT NOT NULL DEFAULT 'PJ',
  documento TEXT NOT NULL,
  nome TEXT NOT NULL,
  nome_fantasia TEXT,
  inscricao_municipal TEXT,
  email TEXT,
  telefone_whatsapp TEXT,
  cep TEXT,
  logradouro TEXT,
  numero TEXT,
  complemento TEXT,
  bairro TEXT,
  cidade TEXT,
  uf TEXT,
  cod_ibge TEXT,
  observacoes TEXT,
  observacao_padrao_nf TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS customers_company_idx ON customers(company_id);
CREATE INDEX IF NOT EXISTS customers_doc_idx ON customers(company_id, documento);

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  service_preset_id TEXT,
  numero INTEGER NOT NULL,
  serie TEXT NOT NULL DEFAULT '1',
  chave_acesso TEXT NOT NULL,
  codigo_verificacao TEXT NOT NULL,
  competencia TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'autorizada',
  ambiente TEXT NOT NULL DEFAULT 'homologacao',
  provedor_fiscal TEXT NOT NULL DEFAULT 'simulation',
  tomador_nome TEXT NOT NULL,
  tomador_documento TEXT NOT NULL,
  tomador_email TEXT,
  tomador_whatsapp TEXT,
  codigo_lc116 TEXT NOT NULL,
  codigo_nbs TEXT,
  discriminacao TEXT NOT NULL,
  informacoes_complementares TEXT,
  valor_servicos DOUBLE PRECISION NOT NULL,
  aliquota_iss DOUBLE PRECISION NOT NULL DEFAULT 2.0,
  valor_iss DOUBLE PRECISION NOT NULL DEFAULT 0,
  iss_retido BOOLEAN NOT NULL DEFAULT FALSE,
  valor_ir DOUBLE PRECISION NOT NULL DEFAULT 0,
  valor_pis DOUBLE PRECISION NOT NULL DEFAULT 0,
  valor_cofins DOUBLE PRECISION NOT NULL DEFAULT 0,
  valor_csll DOUBLE PRECISION NOT NULL DEFAULT 0,
  valor_inss DOUBLE PRECISION NOT NULL DEFAULT 0,
  valor_liquido DOUBLE PRECISION NOT NULL,
  xml_content TEXT NOT NULL,
  xml_storage_provider TEXT NOT NULL DEFAULT 'local',
  drive_file_id TEXT,
  drive_web_view_link TEXT,
  public_token TEXT NOT NULL UNIQUE,
  pix_payload TEXT,
  pix_chave TEXT,
  pago_em TIMESTAMPTZ,
  whatsapp_enviado_em TIMESTAMPTZ,
  email_enviado_em TIMESTAMPTZ,
  emitido_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cancelado_em TIMESTAMPTZ,
  motivo_cancelamento TEXT
);
CREATE INDEX IF NOT EXISTS invoices_company_idx ON invoices(company_id);
CREATE INDEX IF NOT EXISTS invoices_company_comp_idx ON invoices(company_id, competencia);
CREATE INDEX IF NOT EXISTS invoices_public_token_idx ON invoices(public_token);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  company_id TEXT,
  user_id TEXT,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT,
  metadata_json TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS audit_logs_company_idx ON audit_logs(company_id);
CREATE INDEX IF NOT EXISTS audit_logs_user_idx ON audit_logs(user_id);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  subscription_id TEXT REFERENCES subscriptions(id) ON DELETE SET NULL,
  plan_id TEXT NOT NULL REFERENCES plans(id),
  amount_cents INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  provider TEXT NOT NULL DEFAULT 'mercadopago',
  external_id TEXT,
  due_date TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS payments_company_idx ON payments(company_id);
CREATE INDEX IF NOT EXISTS payments_status_idx ON payments(status);

CREATE TABLE IF NOT EXISTS municipal_convenio_cache (
  cod_ibge TEXT PRIMARY KEY,
  cidade TEXT,
  uf TEXT,
  status TEXT NOT NULL,
  aderente_ambiente_nacional INTEGER NOT NULL DEFAULT 0,
  aderente_emissor_nacional INTEGER NOT NULL DEFAULT 0,
  situacao_rfb INTEGER NOT NULL DEFAULT 0,
  mensagem TEXT,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS recurring_invoices (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  service_preset_id TEXT,
  titulo TEXT NOT NULL,
  dia_emissao INTEGER NOT NULL DEFAULT 5,
  codigo_lc116 TEXT NOT NULL,
  codigo_nbs TEXT,
  discriminacao TEXT NOT NULL,
  informacoes_complementares TEXT,
  valor_servicos DOUBLE PRECISION NOT NULL,
  aliquota_iss DOUBLE PRECISION NOT NULL DEFAULT 2.0,
  iss_retido BOOLEAN NOT NULL DEFAULT FALSE,
  aliquota_ir DOUBLE PRECISION NOT NULL DEFAULT 0,
  aliquota_pis DOUBLE PRECISION NOT NULL DEFAULT 0,
  aliquota_cofins DOUBLE PRECISION NOT NULL DEFAULT 0,
  aliquota_csll DOUBLE PRECISION NOT NULL DEFAULT 0,
  aliquota_inss DOUBLE PRECISION NOT NULL DEFAULT 0,
  incluir_pix BOOLEAN NOT NULL DEFAULT TRUE,
  enviar_email BOOLEAN NOT NULL DEFAULT TRUE,
  enviar_whatsapp BOOLEAN NOT NULL DEFAULT TRUE,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  ultima_competencia_emitida TEXT,
  ultimo_lembrete_comp TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS recurring_invoices_company_idx ON recurring_invoices(company_id);

CREATE TABLE IF NOT EXISTS platform_settings (
  id TEXT PRIMARY KEY,
  notify_whatsapp_number TEXT,
  notify_sender_name TEXT NOT NULL DEFAULT 'Selo NFS Notificações',
  whatsapp_provider TEXT NOT NULL DEFAULT 'link',
  whatsapp_api_url TEXT,
  whatsapp_instance TEXT,
  whatsapp_token_enc TEXT,
  whatsapp_client_token_enc TEXT,
  whatsapp_connected BOOLEAN NOT NULL DEFAULT FALSE,
  whatsapp_connected_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_members (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  cargo TEXT,
  email TEXT,
  telefone_whatsapp TEXT,
  cor_agenda TEXT NOT NULL DEFAULT '#0f6e56',
  is_owner BOOLEAN NOT NULL DEFAULT FALSE,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  portal_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  password_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS staff_members_company_idx ON staff_members(company_id);
CREATE INDEX IF NOT EXISTS staff_members_email_idx ON staff_members(email);

CREATE TABLE IF NOT EXISTS service_orders (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  numero INTEGER NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  staff_member_id TEXT REFERENCES staff_members(id) ON DELETE SET NULL,
  service_preset_id TEXT,
  titulo TEXT NOT NULL,
  codigo_lc116 TEXT NOT NULL,
  codigo_nbs TEXT,
  discriminacao TEXT NOT NULL,
  observacoes_tecnicas TEXT,
  informacoes_complementares TEXT,
  valor_servicos DOUBLE PRECISION NOT NULL DEFAULT 0,
  aliquota_iss DOUBLE PRECISION NOT NULL DEFAULT 2.0,
  iss_retido BOOLEAN NOT NULL DEFAULT FALSE,
  aliquota_ir DOUBLE PRECISION NOT NULL DEFAULT 0,
  aliquota_pis DOUBLE PRECISION NOT NULL DEFAULT 0,
  aliquota_cofins DOUBLE PRECISION NOT NULL DEFAULT 0,
  aliquota_csll DOUBLE PRECISION NOT NULL DEFAULT 0,
  aliquota_inss DOUBLE PRECISION NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'aberta',
  prioridade TEXT NOT NULL DEFAULT 'normal',
  local_atendimento TEXT,
  local_latitude DOUBLE PRECISION,
  local_longitude DOUBLE PRECISION,
  data_prevista TIMESTAMPTZ,
  concluida_em TIMESTAMPTZ,
  invoice_id TEXT REFERENCES invoices(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS service_orders_company_idx ON service_orders(company_id);
CREATE INDEX IF NOT EXISTS service_orders_status_idx ON service_orders(company_id, status);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  staff_member_id TEXT REFERENCES staff_members(id) ON DELETE SET NULL,
  service_order_id TEXT REFERENCES service_orders(id) ON DELETE SET NULL,
  service_preset_id TEXT,
  titulo TEXT NOT NULL,
  descricao_servico TEXT NOT NULL,
  codigo_lc116 TEXT,
  codigo_nbs TEXT,
  valor_estimado DOUBLE PRECISION NOT NULL DEFAULT 0,
  local_atendimento TEXT,
  local_latitude DOUBLE PRECISION,
  local_longitude DOUBLE PRECISION,
  inicio_em TIMESTAMPTZ NOT NULL,
  fim_em TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'agendado',
  observacoes TEXT,
  reminder_email_sent_at TIMESTAMPTZ,
  reminder_whatsapp_sent_at TIMESTAMPTZ,
  invoice_id TEXT REFERENCES invoices(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS appointments_company_inicio_idx ON appointments(company_id, inicio_em);
CREATE INDEX IF NOT EXISTS appointments_staff_inicio_idx ON appointments(staff_member_id, inicio_em);

CREATE TABLE IF NOT EXISTS whatsapp_dispatch_logs (
  job_key TEXT PRIMARY KEY,
  company_id TEXT,
  kind TEXT NOT NULL,
  recipient_phone TEXT,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE plans ADD COLUMN IF NOT EXISTS os_agenda_addon_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS include_os_agenda BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS agenda_reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS agenda_reminder_days_before INTEGER NOT NULL DEFAULT 1;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS agenda_reminder_send_email BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS agenda_reminder_send_whatsapp BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS agenda_daily_digest_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS agenda_reminder_custom_note TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS agenda_last_digest_date TEXT;
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS local_atendimento TEXT;
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS local_latitude DOUBLE PRECISION;
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS local_longitude DOUBLE PRECISION;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS local_latitude DOUBLE PRECISION;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS local_longitude DOUBLE PRECISION;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS agenda_daily_digest_email BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS agenda_daily_digest_whatsapp BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS whatsapp_provider TEXT NOT NULL DEFAULT 'link';
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS whatsapp_api_url TEXT;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS whatsapp_instance TEXT;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS whatsapp_token_enc TEXT;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS whatsapp_client_token_enc TEXT;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS whatsapp_connected BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE platform_settings ADD COLUMN IF NOT EXISTS whatsapp_connected_at TIMESTAMPTZ;

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_super_admin BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS blocked_at TIMESTAMPTZ;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS blocked_at TIMESTAMPTZ;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS pix_tipo_chave TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS pix_chave TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS pix_titular TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS pix_incluir_padrao BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS observacao_padrao TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS contador_auto_enviar BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS contador_ultimo_envio_comp TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS contador_token TEXT;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS cert_alerta_ultimo_nivel INTEGER;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS limite_anual_custom DOUBLE PRECISION;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS accountant_id TEXT REFERENCES accountants(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS companies_accountant_idx ON companies(accountant_id);
ALTER TABLE accountants ADD COLUMN IF NOT EXISTS nome_responsavel TEXT NOT NULL DEFAULT '';
ALTER TABLE accountants ADD COLUMN IF NOT EXISTS password_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE accountants ALTER COLUMN user_id DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS accountants_email_unique_idx ON accountants(email);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS observacao_padrao_nf TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS informacoes_complementares TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS pix_payload TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS pix_chave TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS pago_em TIMESTAMPTZ;
`;
