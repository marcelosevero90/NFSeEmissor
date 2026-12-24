# Guia de Publicação e Configuração — Selo NFS

Este guia reúne **exatamente o que você precisa** para colocar o sistema no ar na **Vercel** com banco na nuvem, guarda de XML no **Google Drive**, **e-mail profissional** (validação de conta, recuperação de senha e envio de notas), **WhatsApp**, **Mercado Pago** e emissão fiscal real.

---

## Como rodar localmente agora (sem configurar nada)

No terminal (PowerShell) dentro de `C:\Users\marce\OneDrive\@Projetos\NFSe`:

```powershell
npm run dev
```

Acesse `http://localhost:3010`.

- Sem `DATABASE_URL`, o sistema cria automaticamente um **PostgreSQL embutido (`PGlite`)** na pasta `.local-pgdata` e já carrega os **4 planos** e os **32 códigos LC 116 / NBS**.
- Sem `GOOGLE_DRIVE_*`, os XMLs são salvos localmente em `./storage/xmls/<cnpj>/<AAAA-MM>/` e no próprio banco.
- Sem `RESEND_API_KEY` / `SMTP_*`, o código de verificação de e-mail aparece na tela/console para você testar.
- Sem `MERCADOPAGO_ACCESS_TOKEN`, os planos são ativados em **modo Sandbox**.

---

## Checklist do que você precisa criar para publicar em produção

### 1. Domínio próprio (recomendado)
- Registre um domínio `.com.br` no **Registro.br** (~R$ 40/ano), ex: `selonfs.com.br`.
- Você usará esse domínio no site (`https://selonfs.com.br`) e no e-mail (`nao-responda@selonfs.com.br`).

---

### 2. Banco de Dados PostgreSQL na Nuvem (Neon ou Supabase)
A Vercel é *serverless*, então em produção você precisa de um PostgreSQL externo (ambos têm plano gratuito ótimo para começar):

- **Opção A — Neon (`neon.tech`)**:
  1. Crie um projeto gratuito na região `São Paulo (sa-east-1)` (ou mais próxima).
  2. Copie a connection string (`postgresql://...`).
  3. Cole na Vercel em `DATABASE_URL`.
- **Opção B — Supabase (`supabase.com`)**:
  1. Crie um projeto na região `South America (São Paulo)`.
  2. Vá em **Connect → Transaction pooler** e copie a URL `postgresql://...`.
  3. Cole na Vercel em `DATABASE_URL`.

> As tabelas e a carga inicial (planos + tabela LC 116) são criadas automaticamente na primeira requisição!

---

### 3. Conta de E-mail para validação de acesso, recuperação de senha e envio de NF
Existem duas formas suportadas pelo sistema:

#### Opção A — **Resend** (Mais confiável para Vercel)
1. Crie conta em `resend.com` (grátis até 3.000 e-mails/mês).
2. Vá em **Domains → Add Domain** e adicione seu domínio.
3. Copie os registros DNS (**SPF / DKIM / DMARC**) que o Resend mostrar e cole no painel do seu domínio (Registro.br ou Cloudflare).
4. Gere uma API Key e configure na Vercel:
   - `RESEND_API_KEY=re_...`
   - `EMAIL_FROM="Selo NFS <nao-responda@seudominio.com.br>"`

#### Opção B — **Caixa SMTP tradicional** (Zoho Mail, Hostinger, Titan ou Gmail)
Configure na Vercel:
- `SMTP_HOST` (ex: `smtp.zoho.com` ou `smtp.gmail.com`)
- `SMTP_PORT=587`
- `SMTP_SECURE=false`
- `SMTP_USER=nao-responda@seudominio.com.br`
- `SMTP_PASS=senha-de-app`
- `EMAIL_FROM="Selo NFS <nao-responda@seudominio.com.br>"`

*(Para Gmail/Workspace, ative verificação em 2 etapas e crie uma **Senha de App** — nunca use a senha normal.)*

---

### 4. Google Drive para salvar os XMLs (sem servidor próprio)
O sistema cria automaticamente a estrutura separada por ambiente:

```text
Homologacao (ou Producao)
└── <CNPJ> - <Nome da Empresa>
    └── <AAAA>
        └── <MM-AAAA>
            ├── Autorizadas/
            │   └── NFSe_000001_24-12-2026_<DocTomador>_<NomeTomador>_<Verif>.xml
            └── Canceladas/
                └── NFSe_000001_24-12-2026_<DocTomador>_<NomeTomador>_<Verif>_CANCELADA.xml
```

- **Para conta `@gmail.com` pessoal (Recomendado — OAuth2 Refresh Token):**
  1. Em `console.cloud.google.com`, crie um projeto e ative a **Google Drive API**.
  2. Configure a **Tela de permissão OAuth** (Externo → adicione seu e-mail em *Usuários de teste*).
  3. Em **Credenciais → Criar credenciais → ID do cliente OAuth** (Aplicativo da Web) e adicione o redirect `https://developers.google.com/oauthplayground`.
  4. Copie `GOOGLE_OAUTH_CLIENT_ID` e `GOOGLE_OAUTH_CLIENT_SECRET`.
  5. Acesse `developers.google.com/oauthplayground`, clique na engrenagem → marque *Use your own OAuth credentials* → cole Client ID/Secret → selecione o escopo `https://www.googleapis.com/auth/drive.file` → autorize com sua conta Gmail → troque o código por **Refresh Token** (`GOOGLE_OAUTH_REFRESH_TOKEN`).
  6. Preencha na Vercel:
     - `GOOGLE_DRIVE_FOLDER_ID_HOMOLOGACAO=16caqqcU3j5Wfd6aRSzA-AKbtQGZI0ub9`
     - `GOOGLE_DRIVE_FOLDER_ID_PRODUCAO=1IZx4cyoGjyiOZJwxkYkLSrscvNqJvBwO`
     - `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN`
- **Para Google Workspace (Shared Drive — Service Account):** mantenha `GOOGLE_SERVICE_ACCOUNT_EMAIL` e `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` e compartilhe as pastas como **Editor**.

---

### 5. Celular para enviar o link da NF por WhatsApp
Você tem **2 modos** prontos no código:

#### Modo 1 — Link `wa.me` gratuito (já funciona imediatamente!)
- `WHATSAPP_PROVIDER=link`
- Ao clicar em **Enviar no WhatsApp**, abre o WhatsApp do próprio cliente/operador já com o número do tomador, o valor e o link público `/nf/<token>` preenchidos. Custo zero e **risco zero de banimento**.

#### Modo 2 — Disparo automático pelo seu celular dedicado
Conecte um número de celular dedicado em um dos provedores abaixo:
- **Evolution API** (open-source, hospedada em VPS simples ex: Hetzner/DigitalOcean/Railway):
  - Você escaneia o QR Code pelo WhatsApp Business do seu celular dedicado.
  - Configure na Vercel:
    - `WHATSAPP_PROVIDER=evolution`
    - `EVOLUTION_API_URL=https://sua-evolution.com`
    - `EVOLUTION_API_KEY=...`
    - `EVOLUTION_INSTANCE=selonfs`
- **Z-API** (serviço pago gerenciado, ~R$ 99/mês):
  - `WHATSAPP_PROVIDER=zapi`, `ZAPI_INSTANCE_ID`, `ZAPI_TOKEN`, `ZAPI_CLIENT_TOKEN`.
- **WhatsApp Cloud API (Oficial da Meta)** — sem risco de banimento para volume alto:
  - `WHATSAPP_PROVIDER=meta`, `META_WA_PHONE_NUMBER_ID`, `META_WA_ACCESS_TOKEN`.

---

### 6. Mercado Pago (receber as assinaturas mensais)
1. Acesse `mercadopago.com.br/developers` → **Suas integrações → Criar aplicação**.
2. Em **Credenciais de produção**, copie o **Access Token** (`APP_USR-...`).
3. Configure na Vercel:
   - `MERCADOPAGO_ACCESS_TOKEN=APP_USR-...`
4. No painel da aplicação no Mercado Pago, vá em **Webhooks → Configurar notificações**:
   - URL: `https://seudominio.com.br/api/billing/webhook`
   - Evento: **Assinaturas (`subscription_preapproval`)**

---

### 7. Motor Fiscal real (sair do modo simulação para emitir NFS-e válida)
Por padrão `FISCAL_PROVIDER=simulation` gera um XML estruturado no padrão NFS-e Nacional para você validar todo o fluxo com clientes teste sem pagar nada.

Quando for emitir notas com valor fiscal real:
1. Contrate uma API fiscal multi-CNPJ:
   - **Focus NFe** (`focusnfe.com.br`): configure `FISCAL_PROVIDER=focusnfe`, `FOCUS_NFE_TOKEN=...`, `FOCUS_NFE_ENV=homologacao` (ou `producao`).
   - **Notaas** (`notaas.com.br`): configure `FISCAL_PROVIDER=notaas`, `NOTAAS_API_KEY=...`, `NOTAAS_ENV=sandbox` (ou `producao`).
2. Teste primeiro em **homologação** com seu próprio CNPJ e Certificado Digital A1 antes de mudar para `producao`.

---

### 8. Publicar na Vercel
1. Suba esta pasta para um repositório privado no **GitHub**.
2. Acesse `vercel.com` → **Add New Project** → selecione o repositório.
3. Antes de clicar em **Deploy**, cadastre em **Settings → Environment Variables**:
   - `NEXT_PUBLIC_APP_URL=https://seudominio.com.br`
   - `SESSION_SECRET` (string aleatória forte de 64 caracteres)
   - `ENCRYPTION_KEY` (outra string aleatória forte de 64 caracteres)
   - `DATABASE_URL` (Neon ou Supabase)
   - Demais chaves acima (Resend/SMTP, Google Drive, WhatsApp, Mercado Pago, Fiscal)
4. Gere as duas chaves aleatórias no terminal com:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
5. Faça o deploy e aponte seu domínio em **Settings → Domains**.

---

## Checklist rápido de LGPD antes de abrir ao público
- [x] Termo de aceite LGPD obrigatório no cadastro (`/cadastro` → `/privacidade`)
- [x] Isolamento multi-empresa por `company_id` em todas as APIs
- [x] Criptografia `AES-256-GCM` para Certificado Digital A1 e senha
- [x] Hash `scrypt` com salt exclusivo para senhas de usuário
- [x] Exportação completa de dados + trilha de auditoria (`Ajustes → Central LGPD`)
- [x] Trava de exclusão de clientes que já possuem notas emitidas (guarda legal de 5 anos)
- [ ] Adicionar seu **CNPJ**, razão social e **e-mail do encarregado (DPO)** na página `/privacidade` antes do lançamento oficial.
