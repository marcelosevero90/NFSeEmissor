import { NextResponse } from 'next/server';
import { eq, and, isNull, gte, lte, ne, asc } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  companies,
  recurringInvoices,
  appointments,
  customers,
  staffMembers,
  platformSettings,
  companyMembers,
  users,
} from '@/db/schema';
import { requireSuperAdmin } from '@/lib/auth';
import { buildMonthZip } from '@/lib/invoices/export-zip';
import {
  sendEmail,
  buildCertExpiryEmailHtml,
  buildRecurringReminderEmailHtml,
} from '@/lib/notifications/email';
import {
  getBrDateKey,
  addDaysBrDateKey,
  getBrDayRangeUtc,
  formatBrDate,
  formatBrDateKeyLabel,
  buildCompanyAddressLine,
  buildAppointmentReminderEmailHtml,
  buildAppointmentReminderEmailText,
  buildAppointmentReminderWhatsapp,
  buildDailyDigestEmailHtml,
  buildDailyDigestWhatsapp,
} from '@/lib/notifications/agenda-messages';
import {
  getPlatformWaConfig,
  isPlatformWaConfigured,
  sendPlatformWhatsappMessage,
} from '@/lib/notifications/whatsapp-gateway';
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
    agendaRemindersSent: 0,
    agendaWhatsappRemindersSent: 0,
    agendaDigestsSent: 0,
    agendaWhatsappDigestsSent: 0,
    errors: [] as string[],
  };

  const todayKey = getBrDateKey(now);
  const { start: todayStart, end: todayEnd } = getBrDayRangeUtc(todayKey);

  const [activeCompanies, waCfg] = await Promise.all([
    db.select().from(companies).where(isNull(companies.blockedAt)),
    getPlatformWaConfig(),
  ]);
  const senderName = waCfg.notifySenderName || 'Selo NFS';
  const waAutoEnabled = isPlatformWaConfigured(waCfg);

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

    // 4. Lembretes de agenda "X dias antes" (E-mail e/ou WhatsApp automático)
    if (
      company.agendaReminderEnabled &&
      (company.agendaReminderSendEmail || (company.agendaReminderSendWhatsapp && waAutoEnabled))
    ) {
      try {
        const targetKey = addDaysBrDateKey(company.agendaReminderDaysBefore, now);
        const { end: windowEnd } = getBrDayRangeUtc(targetKey);
        const pendingApts = await db
          .select()
          .from(appointments)
          .where(
            and(
              eq(appointments.companyId, company.id),
              gte(appointments.inicioEm, todayStart),
              lte(appointments.inicioEm, windowEnd),
              ne(appointments.status, 'cancelado'),
              ne(appointments.status, 'concluido')
            )
          );

        if (pendingApts.length > 0) {
          const [custRows, staffRows] = await Promise.all([
            db
              .select()
              .from(customers)
              .where(eq(customers.companyId, company.id)),
            db
              .select()
              .from(staffMembers)
              .where(eq(staffMembers.companyId, company.id)),
          ]);
          const custMap = new Map(custRows.map((c) => [c.id, c]));
          const staffMap = new Map(staffRows.map((s) => [s.id, s]));
          const companyName = company.nomeFantasia || company.razaoSocial;
          const companyAddr = buildCompanyAddressLine(company);

          for (const apt of pendingApts) {
            const cust = custMap.get(apt.customerId);
            if (!cust) continue;
            const staff = apt.staffMemberId ? staffMap.get(apt.staffMemberId) : null;
            const payload = {
              empresaNome: companyName,
              empresaTelefone: company.whatsappPadrao || company.telefone,
              empresaEndereco: companyAddr,
              clienteNome: cust.nome,
              titulo: apt.titulo,
              descricaoServico: apt.descricaoServico,
              profissionalNome: staff?.nome ?? null,
              inicioEm: apt.inicioEm,
              fimEm: apt.fimEm,
              localAtendimento: apt.localAtendimento,
              notaPersonalizada: company.agendaReminderCustomNote,
              senderName,
            };

            const updates: Partial<typeof appointments.$inferInsert> = {};

            if (company.agendaReminderSendEmail && cust.email && !apt.reminderEmailSentAt) {
              await sendEmail({
                to: cust.email,
                replyTo: company.email || undefined,
                subject: `Lembrete: ${apt.titulo} em ${formatBrDate(apt.inicioEm)} — ${companyName}`,
                html: buildAppointmentReminderEmailHtml(payload),
                text: buildAppointmentReminderEmailText(payload),
                devHint: `Lembrete agenda cron ${apt.id}`,
              });
              updates.reminderEmailSentAt = now;
              summary.agendaRemindersSent += 1;
            }

            if (
              company.agendaReminderSendWhatsapp &&
              waAutoEnabled &&
              cust.telefoneWhatsapp &&
              !apt.reminderWhatsappSentAt
            ) {
              const waRes = await sendPlatformWhatsappMessage({
                phone: cust.telefoneWhatsapp,
                message: buildAppointmentReminderWhatsapp(payload),
              });
              if (waRes.dispatched) {
                updates.reminderWhatsappSentAt = now;
                summary.agendaWhatsappRemindersSent += 1;
              }
            }

            if (Object.keys(updates).length > 0) {
              await db
                .update(appointments)
                .set({ ...updates, updatedAt: now })
                .where(eq(appointments.id, apt.id));
            }
          }
        }
      } catch (err) {
        summary.errors.push(`apt_remind:${company.id}:${err instanceof Error ? err.message : 'erro'}`);
      }
    }

    // 5. Resumo diário da agenda (1x por dia) para o dono e cada funcionário ativo
    if (company.agendaDailyDigestEnabled && company.agendaLastDigestDate !== todayKey) {
      try {
        const [todayApts, staffRows, custRows, ownerRows] = await Promise.all([
          db
            .select()
            .from(appointments)
            .where(
              and(
                eq(appointments.companyId, company.id),
                gte(appointments.inicioEm, todayStart),
                lte(appointments.inicioEm, todayEnd),
                ne(appointments.status, 'cancelado')
              )
            )
            .orderBy(asc(appointments.inicioEm)),
          db
            .select()
            .from(staffMembers)
            .where(and(eq(staffMembers.companyId, company.id), eq(staffMembers.ativo, true))),
          db
            .select({
              id: customers.id,
              nome: customers.nome,
              telefoneWhatsapp: customers.telefoneWhatsapp,
            })
            .from(customers)
            .where(eq(customers.companyId, company.id)),
          db
            .select({ name: users.name, email: users.email })
            .from(companyMembers)
            .innerJoin(users, eq(companyMembers.userId, users.id))
            .where(and(eq(companyMembers.companyId, company.id), eq(companyMembers.role, 'owner')))
            .limit(1),
        ]);

        if (todayApts.length > 0) {
          const custMap = new Map(custRows.map((c) => [c.id, c]));
          const staffMap = new Map(staffRows.map((s) => [s.id, s]));
          const companyName = company.nomeFantasia || company.razaoSocial;
          const ownerEmail = company.email || ownerRows[0]?.email || '';
          const ownerPhone = company.whatsappPadrao || company.telefone || '';
          const ownerName = ownerRows[0]?.name || companyName;

          const items = todayApts.map((a) => ({
            staffMemberId: a.staffMemberId,
            inicioEm: a.inicioEm,
            fimEm: a.fimEm,
            titulo: a.titulo,
            clienteNome: custMap.get(a.customerId)?.nome ?? 'Cliente',
            clienteTelefone: custMap.get(a.customerId)?.telefoneWhatsapp ?? null,
            profissionalNome: a.staffMemberId
              ? staffMap.get(a.staffMemberId)?.nome ?? 'Equipe'
              : 'Sem profissional',
            status: a.status,
          }));

          if (company.agendaDailyDigestEmail && ownerEmail) {
            await sendEmail({
              to: ownerEmail,
              subject: `Agenda de hoje (${formatBrDateKeyLabel(todayKey)}) — ${companyName}`,
              html: buildDailyDigestEmailHtml({
                empresaNome: companyName,
                destinatarioNome: ownerName,
                dateKey: todayKey,
                isOwnerSummary: true,
                items,
                portalUrl: `${baseUrl}/app/agenda`,
              }),
              devHint: `Digest dono ${company.id}`,
            });
            summary.agendaDigestsSent += 1;
          }

          if (company.agendaDailyDigestWhatsapp && waAutoEnabled && ownerPhone) {
            const waRes = await sendPlatformWhatsappMessage({
              phone: ownerPhone,
              message: buildDailyDigestWhatsapp({
                empresaNome: companyName,
                destinatarioNome: ownerName,
                dateKey: todayKey,
                isOwnerSummary: true,
                items,
              }),
            });
            if (waRes.dispatched) summary.agendaWhatsappDigestsSent += 1;
          }

          for (const s of staffRows) {
            const mine = items.filter((it) => it.staffMemberId === s.id);
            if (mine.length === 0) continue;

            if (
              company.agendaDailyDigestEmail &&
              s.email &&
              s.email.toLowerCase() !== ownerEmail.toLowerCase()
            ) {
              await sendEmail({
                to: s.email,
                subject: `Sua agenda de hoje (${formatBrDateKeyLabel(todayKey)}) — ${companyName}`,
                html: buildDailyDigestEmailHtml({
                  empresaNome: companyName,
                  destinatarioNome: s.nome,
                  dateKey: todayKey,
                  isOwnerSummary: false,
                  items: mine,
                  portalUrl: `${baseUrl}/equipe`,
                }),
                devHint: `Digest staff ${s.id}`,
              });
              summary.agendaDigestsSent += 1;
            }

            if (
              company.agendaDailyDigestWhatsapp &&
              waAutoEnabled &&
              s.telefoneWhatsapp &&
              s.telefoneWhatsapp.replace(/\D/g, '') !== ownerPhone.replace(/\D/g, '')
            ) {
              const waRes = await sendPlatformWhatsappMessage({
                phone: s.telefoneWhatsapp,
                message: buildDailyDigestWhatsapp({
                  empresaNome: companyName,
                  destinatarioNome: s.nome,
                  dateKey: todayKey,
                  isOwnerSummary: false,
                  items: mine,
                }),
              });
              if (waRes.dispatched) summary.agendaWhatsappDigestsSent += 1;
            }
          }
        }

        await db
          .update(companies)
          .set({ agendaLastDigestDate: todayKey })
          .where(eq(companies.id, company.id));
      } catch (err) {
        summary.errors.push(`apt_digest:${company.id}:${err instanceof Error ? err.message : 'erro'}`);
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
