import { NextResponse } from 'next/server';
import { eq, and, isNull } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies, recurringInvoices } from '@/db/schema';
import { requireSuperAdmin } from '@/lib/auth';
import { buildMonthZip } from '@/lib/invoices/export-zip';
import {
  sendEmail,
  buildCertExpiryEmailHtml,
  buildRecurringReminderEmailHtml,
} from '@/lib/notifications/email';
import { currentCompetencia, formatBRL, formatCnpj, formatDateBR } from '@/lib/validators';

export const dynamic = 'force-dynamic';

function previousCompetencia(now: Date): string {
  const yr = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  const mo = now.getMonth() === 0 ? 12 : now.getMonth();
  return `${yr}-${String(mo).padStart(2, '0')}`;
}

async function authorizeCron(req: Request): Promise<boolean> {
  const secret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get('authorization');
  if (secret && authHeader === `Bearer ${secret}`) return true;
  const admin = await requireSuperAdmin().catch(() => null);
  return Boolean(admin);
}

async function runDailyJobs(req: Request) {
  if (!(await authorizeCron(req))) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const db = await getDb();
  const now = new Date();
  const compAtual = currentCompetencia();
  const compAnterior = previousCompetencia(now);
  const diaAtual = now.getDate();
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, '') || 'https://selonfs-seven.vercel.app';

  const summary = {
    certAlertsSent: 0,
    accountantZipsSent: 0,
    recurringRemindersSent: 0,
    errors: [] as string[],
  };

  const activeCompanies = await db
    .select()
    .from(companies)
    .where(isNull(companies.blockedAt));

  for (const company of activeCompanies) {
    // 1. Alerta de vencimento do Certificado Digital A1 (30, 15, 7 e 0 dias)
    if (company.certificadoValidade && company.email) {
      const diffMs = new Date(company.certificadoValidade).getTime() - now.getTime();
      const daysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      let threshold: number | null = null;
      if (daysLeft <= 0) threshold = 0;
      else if (daysLeft <= 7) threshold = 7;
      else if (daysLeft <= 15) threshold = 15;
      else if (daysLeft <= 30) threshold = 30;

      if (
        threshold !== null &&
        (company.certAlertaUltimoNivel === null || threshold < company.certAlertaUltimoNivel)
      ) {
        try {
          await sendEmail({
            to: company.email,
            subject:
              daysLeft <= 0
                ? `URGENTE: Certificado A1 vencido — ${company.nomeFantasia || company.razaoSocial}`
                : `Aviso: Certificado A1 vence em ${daysLeft} dias — ${company.nomeFantasia || company.razaoSocial}`,
            html: buildCertExpiryEmailHtml({
              empresaNome: company.nomeFantasia || company.razaoSocial,
              cnpj: formatCnpj(company.cnpj),
              validUntilBR: formatDateBR(company.certificadoValidade),
              daysRemaining: daysLeft,
              settingsUrl: `${baseUrl}/app/configuracoes`,
            }),
            devHint: `Alerta Cert A1 (${daysLeft}d) para ${company.email}`,
          });
          await db
            .update(companies)
            .set({ certAlertaUltimoNivel: threshold })
            .where(eq(companies.id, company.id));
          summary.certAlertsSent += 1;
        } catch (err) {
          summary.errors.push(`cert:${company.id}:${err instanceof Error ? err.message : 'erro'}`);
        }
      }
    }

    // 2. Fechamento automático mensal para o contador (dias 1 a 3 do mês)
    if (
      diaAtual <= 3 &&
      company.contadorAutoEnviar &&
      company.contadorEmail &&
      company.contadorUltimoEnvioComp !== compAnterior
    ) {
      try {
        const pkg = await buildMonthZip(company.id, compAnterior);
        if (pkg) {
          await sendEmail({
            to: company.contadorEmail,
            replyTo: company.email || undefined,
            subject: `XMLs NFS-e ${compAnterior} — ${company.razaoSocial}`,
            html: `<p>Fechamento mensal automático da empresa <strong>${company.razaoSocial}</strong> (CNPJ ${formatCnpj(company.cnpj)}).</p><p>Seguem anexados <strong>${pkg.count} XMLs</strong> e o resumo CSV da competência <strong>${compAnterior}</strong> (total autorizado: <strong>${formatBRL(pkg.totalAutorizadas)}</strong>).</p>`,
            attachments: [
              {
                filename: `NFSe_${company.cnpj}_${compAnterior}.zip`,
                content: pkg.buffer,
                contentType: 'application/zip',
              },
            ],
            devHint: `Auto ZIP ${compAnterior} para ${company.contadorEmail}`,
          });
          summary.accountantZipsSent += 1;
        }
        await db
          .update(companies)
          .set({ contadorUltimoEnvioComp: compAnterior })
          .where(eq(companies.id, company.id));
      } catch (err) {
        summary.errors.push(`contador:${company.id}:${err instanceof Error ? err.message : 'erro'}`);
      }
    }

    // 3. Lembrete de notas recorrentes pendentes
    if (company.email) {
      const recRows = await db
        .select()
        .from(recurringInvoices)
        .where(
          and(
            eq(recurringInvoices.companyId, company.id),
            eq(recurringInvoices.ativo, true)
          )
        );
      const due = recRows.filter(
        (r) =>
          r.diaEmissao <= diaAtual &&
          r.ultimaCompetenciaEmitida !== compAtual &&
          r.ultimoLembreteComp !== compAtual
      );
      if (due.length > 0) {
        try {
          await sendEmail({
            to: company.email,
            subject: `${due.length} ${due.length === 1 ? 'nota recorrente pronta' : 'notas recorrentes prontas'} em ${compAtual} — Selo NFS`,
            html: buildRecurringReminderEmailHtml({
              empresaNome: company.nomeFantasia || company.razaoSocial,
              competencia: compAtual,
              items: due.map((r) => ({
                titulo: r.titulo,
                valorFormatado: formatBRL(r.valorServicos),
              })),
              recorrentesUrl: `${baseUrl}/app/recorrentes`,
            }),
            devHint: `Lembrete ${due.length} recorrentes para ${company.email}`,
          });
          for (const r of due) {
            await db
              .update(recurringInvoices)
              .set({ ultimoLembreteComp: compAtual })
              .where(eq(recurringInvoices.id, r.id));
          }
          summary.recurringRemindersSent += 1;
        } catch (err) {
          summary.errors.push(`rec:${company.id}:${err instanceof Error ? err.message : 'erro'}`);
        }
      }
    }
  }

  return NextResponse.json({ ok: true, competencia: compAtual, ...summary });
}

export async function GET(req: Request) {
  return runDailyJobs(req);
}

export async function POST(req: Request) {
  return runDailyJobs(req);
}
