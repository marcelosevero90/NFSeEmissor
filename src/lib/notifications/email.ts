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

function getFromAddress(): string {
  const configured = process.env.EMAIL_FROM?.trim();
  const smtpHost = (process.env.SMTP_HOST ?? '').toLowerCase();
  const smtpUser = process.env.SMTP_USER?.trim();

  if (configured) {
    // Em SMTP Gmail, o domínio do remetente deve coincidir com SMTP_USER para evitar spam/rejeição
    if (smtpHost.includes('gmail.com') && smtpUser) {
      const configuredEmail = configured.match(/<([^>]+)>/)?.[1] ?? configured;
      if (configuredEmail.toLowerCase() !== smtpUser.toLowerCase()) {
        return `Selo NFS <${smtpUser}>`;
      }
    }
    return configured;
  }
  if (smtpUser) return `Selo NFS <${smtpUser}>`;
  return 'Selo NFS <nao-responda@selonfs.com.br>';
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
  const from = getFromAddress();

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
  discriminacao: string;
  publicUrl: string;
}): string {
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
     <a href="${input.publicUrl}" style="display:inline-block;background:#0F6E56;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:8px;">Visualizar nota e imprimir PDF</a>
     <p style="font-size:13px;color:#6B7280;margin:16px 0 0;">O PDF (DANFSE) e o arquivo XML fiscal também estão anexados a este e-mail.</p>`
  );
}

export function buildInvoiceEmailText(input: {
  tomadorNome: string;
  prestadorNome: string;
  numero: number;
  valorFormatado: string;
  discriminacao: string;
  publicUrl: string;
}): string {
  return [
    `Olá, ${input.tomadorNome}.`,
    '',
    `A empresa ${input.prestadorNome} emitiu a Nota Fiscal de Serviço eletrônica nº ${input.numero} para você.`,
    '',
    `Valor dos serviços: ${input.valorFormatado}`,
    `Descrição: ${input.discriminacao}`,
    '',
    `Visualizar nota e imprimir PDF: ${input.publicUrl}`,
    '',
    'O PDF (DANFSE) e o arquivo XML fiscal seguem anexados a este e-mail.',
    '',
    'Enviado via Selo NFS.',
  ].join('\n');
}
