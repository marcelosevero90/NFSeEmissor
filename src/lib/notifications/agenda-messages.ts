import { formatPhone } from '../validators';

const BR_TZ = 'America/Sao_Paulo';

export function getBrDateKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BR_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function addDaysBrDateKey(days: number, from: Date = new Date()): string {
  const key = getBrDateKey(from);
  const [y, m, d] = key.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return getBrDateKey(target);
}

export function getBrDayRangeUtc(dateKey: string): { start: Date; end: Date } {
  // America/Sao_Paulo é UTC-3 (sem horário de verão desde 2019)
  const start = new Date(`${dateKey}T00:00:00-03:00`);
  const end = new Date(`${dateKey}T23:59:59.999-03:00`);
  return { start, end };
}

export function formatBrDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: BR_TZ,
    dateStyle: 'short',
  }).format(d);
}

export function formatBrTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: BR_TZ,
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatBrDateTime(date: Date | string): string {
  return `${formatBrDate(date)} às ${formatBrTime(date)}`;
}

export function formatBrDateKeyLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-');
  return `${d}/${m}/${y}`;
}

export interface AppointmentReminderPayload {
  empresaNome: string;
  empresaTelefone?: string | null;
  empresaEndereco?: string | null;
  empresaCidadeUf?: string | null;
  clienteNome: string;
  titulo: string;
  descricaoServico: string;
  profissionalNome?: string | null;
  inicioEm: Date | string;
  fimEm: Date | string;
  localAtendimento?: string | null;
  notaPersonalizada?: string | null;
  senderName?: string | null;
}

export function buildCompanyAddressLine(company: {
  logradouro?: string | null;
  numero?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  uf?: string | null;
}): string {
  const parts: string[] = [];
  if (company.logradouro) {
    parts.push(`${company.logradouro}${company.numero ? `, ${company.numero}` : ''}`);
  }
  if (company.bairro) parts.push(company.bairro);
  const cityUf = [company.cidade, company.uf].filter(Boolean).join('/');
  if (cityUf) parts.push(cityUf);
  return parts.join(' • ');
}

export function buildAppointmentReminderWhatsapp(input: AppointmentReminderPayload): string {
  const phoneDisplay = input.empresaTelefone ? formatPhone(input.empresaTelefone) : '';
  const dataHora = `${formatBrDate(input.inicioEm)} das ${formatBrTime(input.inicioEm)} às ${formatBrTime(input.fimEm)}`;
  const lines = [
    `*LEMBRETE DE AGENDAMENTO — ${input.empresaNome.toUpperCase()}*`,
    '',
    `Olá, ${input.clienteNome}!`,
    `Este é um lembrete automático do seu atendimento agendado:`,
    '',
    `🏢 *Empresa:* ${input.empresaNome}`,
    ...(input.empresaEndereco ? [`📍 *Endereço:* ${input.empresaEndereco}`] : []),
    ...(input.localAtendimento ? [`📌 *Local:* ${input.localAtendimento}`] : []),
    ...(phoneDisplay ? [`📞 *Contato da empresa:* ${phoneDisplay}`] : []),
    '',
    `📅 *Data e hora:* ${dataHora}`,
    `🛠 *Serviço:* ${input.titulo}`,
    ...(input.descricaoServico && input.descricaoServico !== input.titulo
      ? [`📝 *Detalhes:* ${input.descricaoServico}`]
      : []),
    ...(input.profissionalNome ? [`👤 *Profissional:* ${input.profissionalNome}`] : []),
  ];

  if (input.notaPersonalizada?.trim()) {
    lines.push('', `ℹ️ ${input.notaPersonalizada.trim()}`);
  }

  lines.push(
    '',
    phoneDisplay
      ? `_Mensagem automática enviada via central ${input.senderName || 'Selo NFS'}. Para confirmar ou reagendar, fale diretamente com ${input.empresaNome} pelo telefone/WhatsApp ${phoneDisplay}._`
      : `_Mensagem automática enviada via central ${input.senderName || 'Selo NFS'}. Para confirmar ou reagendar, entre em contato diretamente com ${input.empresaNome}._`
  );

  return lines.join('\n');
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildAppointmentReminderEmailHtml(input: AppointmentReminderPayload): string {
  const phoneDisplay = input.empresaTelefone ? formatPhone(input.empresaTelefone) : '';
  const dataHora = `${formatBrDate(input.inicioEm)} das ${formatBrTime(input.inicioEm)} às ${formatBrTime(input.fimEm)}`;
  return `<!doctype html>
<html lang="pt-BR">
<body style="margin:0;padding:24px;background:#F7F6F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#14181F;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E4E1D8;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="padding:20px 28px;border-bottom:1px solid #E4E1D8;background:#FFFFFF;">
        <span style="font-size:17px;font-weight:700;color:#0F6E56;letter-spacing:-0.02em;">${escapeHtml(input.empresaNome)}</span>
        <span style="font-size:12px;color:#525866;margin-left:8px;">Lembrete de agendamento</span>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#14181F;">Seu atendimento está chegando</h1>
        <p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 16px;">Olá, <strong>${escapeHtml(input.clienteNome)}</strong>. Confirmamos os detalhes do seu agendamento com <strong>${escapeHtml(input.empresaNome)}</strong>:</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FAF9F5;border:1px solid #E4E1D8;border-radius:8px;margin:0 0 18px;">
          <tr>
            <td style="padding:12px 16px;font-size:13px;color:#525866;">Data e hora</td>
            <td style="padding:12px 16px;font-size:14px;font-weight:700;text-align:right;color:#0F6E56;">${escapeHtml(dataHora)}</td>
          </tr>
          <tr>
            <td style="padding:12px 16px;border-top:1px solid #E4E1D8;font-size:13px;color:#525866;">Serviço</td>
            <td style="padding:12px 16px;border-top:1px solid #E4E1D8;font-size:14px;font-weight:600;text-align:right;color:#14181F;">${escapeHtml(input.titulo)}</td>
          </tr>
          ${
            input.profissionalNome
              ? `<tr>
                   <td style="padding:12px 16px;border-top:1px solid #E4E1D8;font-size:13px;color:#525866;">Profissional</td>
                   <td style="padding:12px 16px;border-top:1px solid #E4E1D8;font-size:14px;text-align:right;color:#14181F;">${escapeHtml(input.profissionalNome)}</td>
                 </tr>`
              : ''
          }
          ${
            input.localAtendimento || input.empresaEndereco
              ? `<tr>
                   <td style="padding:12px 16px;border-top:1px solid #E4E1D8;font-size:13px;color:#525866;">Local</td>
                   <td style="padding:12px 16px;border-top:1px solid #E4E1D8;font-size:13px;text-align:right;color:#374151;">${escapeHtml(input.localAtendimento || input.empresaEndereco || '')}</td>
                 </tr>`
              : ''
          }
          <tr>
            <td colspan="2" style="padding:12px 16px;border-top:1px solid #E4E1D8;font-size:13px;color:#374151;">${escapeHtml(input.descricaoServico)}</td>
          </tr>
        </table>
        ${
          input.notaPersonalizada?.trim()
            ? `<div style="margin:0 0 16px;padding:12px 14px;border-radius:8px;background:#ECF6F2;border:1px solid #BDDED3;font-size:13px;color:#0F6E56;">${escapeHtml(input.notaPersonalizada.trim())}</div>`
            : ''
        }
        <p style="font-size:13px;line-height:1.5;color:#525866;margin:0;">
          ${phoneDisplay ? `Dúvidas ou reagendamento? Fale com <strong>${escapeHtml(input.empresaNome)}</strong> pelo telefone/WhatsApp <strong>${escapeHtml(phoneDisplay)}</strong>.` : `Dúvidas ou reagendamento? Entre em contato diretamente com <strong>${escapeHtml(input.empresaNome)}</strong>.`}
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:16px 28px;background:#FAF9F5;border-top:1px solid #E4E1D8;font-size:12px;color:#6B7280;">
        Lembrete automático enviado pela plataforma ${escapeHtml(input.senderName || 'Selo NFS')}.
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildAppointmentReminderEmailText(input: AppointmentReminderPayload): string {
  const phoneDisplay = input.empresaTelefone ? formatPhone(input.empresaTelefone) : '';
  const dataHora = `${formatBrDate(input.inicioEm)} das ${formatBrTime(input.inicioEm)} às ${formatBrTime(input.fimEm)}`;
  return [
    `LEMBRETE DE AGENDAMENTO — ${input.empresaNome}`,
    '',
    `Olá, ${input.clienteNome}!`,
    `Data e hora: ${dataHora}`,
    `Serviço: ${input.titulo}`,
    input.descricaoServico ? `Detalhes: ${input.descricaoServico}` : '',
    input.profissionalNome ? `Profissional: ${input.profissionalNome}` : '',
    input.localAtendimento || input.empresaEndereco
      ? `Local: ${input.localAtendimento || input.empresaEndereco}`
      : '',
    input.notaPersonalizada?.trim() ? `Obs: ${input.notaPersonalizada.trim()}` : '',
    '',
    phoneDisplay
      ? `Para confirmar ou reagendar, fale com ${input.empresaNome}: ${phoneDisplay}`
      : `Para confirmar ou reagendar, entre em contato com ${input.empresaNome}.`,
  ]
    .filter(Boolean)
    .join('\n');
}

export interface DigestItem {
  inicioEm: Date | string;
  fimEm: Date | string;
  titulo: string;
  clienteNome: string;
  clienteTelefone?: string | null;
  profissionalNome: string;
  status: string;
}

export function buildDailyDigestWhatsapp(input: {
  empresaNome: string;
  destinatarioNome: string;
  dateKey: string;
  isOwnerSummary: boolean;
  items: DigestItem[];
}): string {
  const dateLabel = formatBrDateKeyLabel(input.dateKey);
  const header = input.isOwnerSummary
    ? `*AGENDA DO DIA (${dateLabel}) — ${input.empresaNome}*`
    : `*SUA AGENDA DE HOJE (${dateLabel}) — ${input.empresaNome}*`;

  if (input.items.length === 0) {
    return `${header}\n\nOlá, ${input.destinatarioNome}! Não há atendimentos agendados para ${dateLabel}.`;
  }

  const lines = [
    header,
    '',
    `Olá, ${input.destinatarioNome}! Você tem *${input.items.length}* ${
      input.items.length === 1 ? 'atendimento' : 'atendimentos'
    } hoje:`,
    '',
  ];

  for (const it of input.items) {
    const hora = `${formatBrTime(it.inicioEm)}-${formatBrTime(it.fimEm)}`;
    const prof = input.isOwnerSummary ? ` [${it.profissionalNome}]` : '';
    const tel = it.clienteTelefone ? ` • ${formatPhone(it.clienteTelefone)}` : '';
    lines.push(`• *${hora}* — ${it.titulo} (${it.clienteNome}${tel})${prof}`);
  }

  lines.push('', '_Resumo diário enviado pelo Selo NFS._');
  return lines.join('\n');
}

export function buildDailyDigestEmailHtml(input: {
  empresaNome: string;
  destinatarioNome: string;
  dateKey: string;
  isOwnerSummary: boolean;
  items: DigestItem[];
  portalUrl: string;
}): string {
  const dateLabel = formatBrDateKeyLabel(input.dateKey);
  const rows = input.items
    .map(
      (it) =>
        `<tr>
           <td style="padding:10px 12px;border-top:1px solid #E4E1D8;font-family:monospace;font-size:12px;color:#0F6E56;white-space:nowrap;">${formatBrTime(it.inicioEm)} - ${formatBrTime(it.fimEm)}</td>
           <td style="padding:10px 12px;border-top:1px solid #E4E1D8;font-size:13px;color:#14181F;"><strong>${escapeHtml(it.titulo)}</strong><br/><span style="font-size:12px;color:#525866;">${escapeHtml(it.clienteNome)}${it.clienteTelefone ? ` • ${escapeHtml(formatPhone(it.clienteTelefone))}` : ''}</span></td>
           ${input.isOwnerSummary ? `<td style="padding:10px 12px;border-top:1px solid #E4E1D8;font-size:12px;color:#374151;">${escapeHtml(it.profissionalNome)}</td>` : ''}
         </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="pt-BR">
<body style="margin:0;padding:24px;background:#F7F6F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#14181F;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E4E1D8;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="padding:20px 28px;border-bottom:1px solid #E4E1D8;">
        <span style="font-size:17px;font-weight:700;color:#0F6E56;">${escapeHtml(input.empresaNome)}</span>
        <span style="font-size:12px;color:#525866;margin-left:8px;">Agenda de ${dateLabel}</span>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <h1 style="margin:0 0 10px;font-size:19px;color:#14181F;">${input.isOwnerSummary ? 'Agenda completa da equipe' : 'Sua agenda do dia'}</h1>
        <p style="margin:0 0 16px;font-size:14px;color:#374151;">Olá, <strong>${escapeHtml(input.destinatarioNome)}</strong>. Confira os <strong>${input.items.length}</strong> ${input.items.length === 1 ? 'atendimento programado' : 'atendimentos programados'} para <strong>${dateLabel}</strong>:</p>
        ${
          input.items.length === 0
            ? `<p style="padding:14px;border-radius:8px;background:#FAF9F5;border:1px solid #E4E1D8;font-size:13px;color:#525866;">Nenhum agendamento para hoje.</p>`
            : `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FAF9F5;border:1px solid #E4E1D8;border-radius:8px;margin:0 0 18px;">
                 <tr>
                   <th style="padding:9px 12px;text-align:left;font-size:11px;text-transform:uppercase;color:#6E7582;">Horário</th>
                   <th style="padding:9px 12px;text-align:left;font-size:11px;text-transform:uppercase;color:#6E7582;">Serviço / Cliente</th>
                   ${input.isOwnerSummary ? `<th style="padding:9px 12px;text-align:left;font-size:11px;text-transform:uppercase;color:#6E7582;">Profissional</th>` : ''}
                 </tr>
                 ${rows}
               </table>`
        }
        <a href="${input.portalUrl}" style="display:inline-block;background:#0F6E56;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:11px 20px;border-radius:8px;">Abrir Agenda</a>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 28px;background:#FAF9F5;border-top:1px solid #E4E1D8;font-size:12px;color:#6B7280;">
        Resumo diário enviado automaticamente pelo Selo NFS.
      </td>
    </tr>
  </table>
</body>
</html>`;
}
