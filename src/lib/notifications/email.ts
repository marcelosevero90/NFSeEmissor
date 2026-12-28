import nodemailer from 'nodemailer';

export interface EmailAttachment {
  filename: string;
  content: string | Buffer;
  contentType: string;
}

export interface SendEmailResult {
  sent: boolean;
  provider: 'resend' | 'smtp' | 'dev_log';
  devPreview?: string;
}

export function getEmailProvider(): 'resend' | 'smtp' | 'dev_log' {
  if (process.env.RESEND_API_KEY?.trim()) return 'resend';
  if (process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()) {
    return 'smtp';
  }
  return 'dev_log';
}

function getFromAddress(provider: 'resend' | 'smtp' | 'dev_log'): string {
  const configured = process.env.EMAIL_FROM?.trim();
  const smtpHost = (process.env.SMTP_HOST ?? '').toLowerCase();
  const smtpUser = process.env.SMTP_USER?.trim();

  if (configured) {
    // Em SMTP Gmail, o domínio do remetente deve coincidir com SMTP_USER para evitar spam/rejeição
    if (provider === 'smtp' && smtpHost.includes('gmail.com') && smtpUser) {
      const configuredEmail = configured.match(/<([^>]+)>/)?.[1] ?? configured;
      if (configuredEmail.toLowerCase() !== smtpUser.toLowerCase()) {
        return `Selo NFS <${smtpUser}>`;
      }
    }
    return configured;
  }
  if (provider === 'smtp' && smtpUser) return `Selo NFS <${smtpUser}>`;
  return 'Selo NFS <nao-responda@fmssistemas.com.br>';
}

export async function sendEmail(input: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
  devHint?: string;
}): Promise<SendEmailResult> {
  const provider = getEmailProvider();
  const from = getFromAddress(provider);

  if (provider === 'resend') {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
        subject: input.subject,
        html: input.html,
        text: input.text,
        attachments: input.attachments?.map((att) => ({
          filename: att.filename,
          content: Buffer.isBuffer(att.content)
            ? att.content.toString('base64')
            : Buffer.from(att.content, 'utf8').toString('base64'),
        })),
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) {
      throw new Error(`Erro ao enviar e-mail via Resend: ${await res.text()}`);
    }
    return { sent: true, provider: 'resend' };
  }

  if (provider === 'smtp') {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
    });
    await transporter.sendMail({
      from,
      to: input.to,
      ...(input.replyTo ? { replyTo: input.replyTo } : {}),
      subject: input.subject,
      html: input.html,
      text: input.text,
      attachments: input.attachments?.map((att) => ({
        filename: att.filename,
        content: att.content,
        contentType: att.contentType,
      })),
    });
    return { sent: true, provider: 'smtp' };
  }

  console.info(`[EMAIL DEV] Para: ${input.to} | Assunto: ${input.subject} | Hint: ${input.devHint ?? 'ok'}`);
  return {
    sent: false,
    provider: 'dev_log',
    devPreview: input.devHint,
  };
}

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="pt-BR">
<body style="margin:0;padding:24px;background:#F7F6F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#14181F;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E4E1D8;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="padding:20px 28px;border-bottom:1px solid #E4E1D8;background:#FFFFFF;">
        <span style="font-size:17px;font-weight:700;color:#0F6E56;letter-spacing:-0.02em;">Selo NFS</span>
        <span style="font-size:12px;color:#525866;margin-left:8px;">Emissor de NFS-e</span>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#14181F;">${title}</h1>
        ${bodyHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:16px 28px;background:#FAF9F5;border-top:1px solid #E4E1D8;font-size:12px;color:#6B7280;">
        Enviado automaticamente pelo Selo NFS. Dados protegidos conforme a LGPD.
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildVerificationEmailHtml(name: string, code: string, verifyUrl: string): string {
  return wrapEmailLayout(
    'Confirme seu acesso',
    `<p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 16px;">Olá, ${name}. Use o código abaixo para validar seu e-mail e liberar sua conta:</p>
     <div style="background:#ECF6F2;border:1px solid #B8DDD1;border-radius:8px;padding:16px;text-align:center;margin:0 0 20px;">
       <span style="font-family:monospace;font-size:28px;font-weight:700;letter-spacing:0.25em;color:#0F6E56;">${code}</span>
     </div>
     <p style="font-size:14px;line-height:1.5;color:#525866;margin:0 0 20px;">Ou clique diretamente no botão abaixo (válido por 24 horas):</p>
     <a href="${verifyUrl}" style="display:inline-block;background:#0F6E56;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:8px;">Confirmar meu e-mail</a>`
  );
}

export function buildResetPasswordEmailHtml(name: string, resetUrl: string): string {
  return wrapEmailLayout(
    'Redefinir senha',
    `<p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 16px;">Olá, ${name}. Recebemos um pedido para criar uma nova senha na sua conta Selo NFS.</p>
     <a href="${resetUrl}" style="display:inline-block;background:#0F6E56;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:8px;margin:0 0 16px;">Criar nova senha</a>
     <p style="font-size:13px;line-height:1.5;color:#6B7280;margin:16px 0 0;">Este link expira em 1 hora. Se você não pediu essa troca, basta ignorar este e-mail.</p>`
  );
}

export function buildInvoiceEmailHtml(input: {
  tomadorNome: string;
  prestadorNome: string;
  numero: number;
  valorFormatado: string;
  valorLiquidoFormatado?: string;
  discriminacao: string;
  publicUrl: string;
  pixPayload?: string | null;
}): string {
  const pixBlock = input.pixPayload
    ? `<div style="margin:20px 0;padding:16px;background:#ECF6F2;border:1px solid #BDDED3;border-radius:8px;">
         <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#0F6E56;text-transform:uppercase;letter-spacing:0.04em;">Pagamento via Pix</p>
         <p style="margin:0 0 10px;font-size:13px;color:#374151;">Valor líquido: <strong>${input.valorLiquidoFormatado || input.valorFormatado}</strong> — abra o link abaixo para escanear o QR Code ou copie o código:</p>
         <div style="background:#FFFFFF;border:1px solid #D5D0C5;border-radius:6px;padding:10px;font-family:monospace;font-size:11px;line-height:1.4;color:#14181F;word-break:break-all;">${input.pixPayload}</div>
       </div>`
    : '';

  return wrapEmailLayout(
    `NFS-e nº ${input.numero} emitida`,
    `<p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 16px;">Olá, <strong>${input.tomadorNome}</strong>. A empresa <strong>${input.prestadorNome}</strong> emitiu uma Nota Fiscal de Serviço eletrônica para você.</p>
     <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FAF9F5;border:1px solid #E4E1D8;border-radius:8px;margin:0 0 20px;">
       <tr>
         <td style="padding:14px 16px;font-size:13px;color:#525866;">Número</td>
         <td style="padding:14px 16px;font-size:14px;font-weight:600;text-align:right;font-family:monospace;">NFS-e #${input.numero}</td>
       </tr>
       <tr>
         <td style="padding:14px 16px;border-top:1px solid #E4E1D8;font-size:13px;color:#525866;">Valor dos serviços</td>
         <td style="padding:14px 16px;border-top:1px solid #E4E1D8;font-size:15px;font-weight:700;color:#0F6E56;text-align:right;font-family:monospace;">${input.valorFormatado}</td>
       </tr>
       <tr>
         <td colspan="2" style="padding:14px 16px;border-top:1px solid #E4E1D8;font-size:13px;color:#374151;">${input.discriminacao}</td>
       </tr>
     </table>
     ${pixBlock}
     <a href="${input.publicUrl}" style="display:inline-block;background:#0F6E56;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:8px;">Visualizar nota${input.pixPayload ? ', QR Code Pix' : ''} e imprimir PDF</a>
     <p style="font-size:13px;color:#6B7280;margin:16px 0 0;">O PDF (DANFSE) e o arquivo XML fiscal também estão anexados a este e-mail.</p>`
  );
}

export function buildInvoiceEmailText(input: {
  tomadorNome: string;
  prestadorNome: string;
  numero: number;
  valorFormatado: string;
  valorLiquidoFormatado?: string;
  discriminacao: string;
  publicUrl: string;
  pixPayload?: string | null;
}): string {
  const lines = [
    `Olá, ${input.tomadorNome}.`,
    '',
    `A empresa ${input.prestadorNome} emitiu a Nota Fiscal de Serviço eletrônica nº ${input.numero} para você.`,
    '',
    `Valor dos serviços: ${input.valorFormatado}`,
    `Descrição: ${input.discriminacao}`,
    '',
  ];
  if (input.pixPayload) {
    lines.push(
      `--- PAGAMENTO VIA PIX (${input.valorLiquidoFormatado || input.valorFormatado}) ---`,
      'Pix Copia e Cola:',
      input.pixPayload,
      ''
    );
  }
  lines.push(
    `Visualizar nota${input.pixPayload ? ', QR Code Pix' : ''} e imprimir PDF: ${input.publicUrl}`,
    '',
    'O PDF (DANFSE) e o arquivo XML fiscal seguem anexados a este e-mail.',
    '',
    'Enviado via Selo NFS.'
  );
  return lines.join('\n');
}

export function buildCertExpiryEmailHtml(input: {
  empresaNome: string;
  cnpj: string;
  validUntilBR: string;
  daysRemaining: number;
  settingsUrl: string;
}): string {
  const expired = input.daysRemaining <= 0;
  const heading = expired
    ? 'Seu Certificado Digital A1 venceu'
    : `Seu Certificado Digital A1 vence em ${input.daysRemaining} ${input.daysRemaining === 1 ? 'dia' : 'dias'}`;
  const accent = expired ? '#B42318' : '#9A5B00';
  const bg = expired ? '#FEF3F2' : '#FEF6E7';
  const border = expired ? '#F5CCC8' : '#F3D9A8';

  return wrapEmailLayout(
    heading,
    `<p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 16px;">Atenção para a empresa <strong>${input.empresaNome}</strong> (CNPJ ${input.cnpj}):</p>
     <div style="background:${bg};border:1px solid ${border};border-radius:8px;padding:14px 16px;margin:0 0 20px;color:${accent};font-size:14px;">
       Data de vencimento registrada: <strong>${input.validUntilBR}</strong>.<br />
       ${expired ? 'A emissão de notas fiscais está interrompida até o envio de um novo arquivo .pfx válido.' : 'Renove e atualize o arquivo .pfx com antecedência para não interromper sua emissão de NFS-e.'}
     </div>
     <a href="${input.settingsUrl}" style="display:inline-block;background:#0F6E56;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:8px;">Atualizar Certificado em Ajustes</a>`
  );
}

export function buildRecurringReminderEmailHtml(input: {
  empresaNome: string;
  competencia: string;
  items: Array<{ titulo: string; valorFormatado: string }>;
  recorrentesUrl: string;
}): string {
  const rowsHtml = input.items
    .map(
      (item) =>
        `<tr>
           <td style="padding:10px 14px;border-top:1px solid #E4E1D8;font-size:13px;color:#14181F;">${item.titulo}</td>
           <td style="padding:10px 14px;border-top:1px solid #E4E1D8;font-size:13px;font-weight:700;text-align:right;font-family:monospace;color:#0F6E56;">${item.valorFormatado}</td>
         </tr>`
    )
    .join('');

  return wrapEmailLayout(
    `${input.items.length} ${input.items.length === 1 ? 'nota recorrente pronta' : 'notas recorrentes prontas'} em ${input.competencia}`,
    `<p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 16px;">Olá! A empresa <strong>${input.empresaNome}</strong> tem contratos mensais prontos para emissão nesta competência:</p>
     <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FAF9F5;border:1px solid #E4E1D8;border-radius:8px;margin:0 0 20px;">
       <tr>
         <th style="padding:10px 14px;text-align:left;font-size:11px;text-transform:uppercase;color:#6E7582;">Contrato</th>
         <th style="padding:10px 14px;text-align:right;font-size:11px;text-transform:uppercase;color:#6E7582;">Valor</th>
       </tr>
       ${rowsHtml}
     </table>
     <a href="${input.recorrentesUrl}" style="display:inline-block;background:#0F6E56;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:8px;">Revisar e emitir em 1 clique</a>`
  );
}
