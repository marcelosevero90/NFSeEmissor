import { NextResponse } from 'next/server';
import { eq, and, asc, gte, lte, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import {
  appointments,
  companies,
  customers,
  staffMembers,
  platformSettings,
} from '@/db/schema';
import { requireSuperAdmin } from '@/lib/auth';
import {
  addDaysBrDateKey,
  getBrDateKey,
  getBrDayRangeUtc,
  buildAppointmentReminderWhatsapp,
  buildCompanyAddressLine,
} from '@/lib/notifications/agenda-messages';
import { buildWhatsappShareUrl } from '@/lib/notifications/whatsapp';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito ao administrador.' }, { status: 403 });
  }

  const db = await getDb();
  const todayKey = getBrDateKey();
  const { start } = getBrDayRangeUtc(todayKey);
  const maxKey = addDaysBrDateKey(30);
  const { end } = getBrDayRangeUtc(maxKey);

  const [psetRows, activeCompanies, aptRows, custRows, staffRows] = await Promise.all([
    db.select().from(platformSettings).where(eq(platformSettings.id, 'default')).limit(1),
    db.select().from(companies).where(isNull(companies.blockedAt)),
    db
      .select()
      .from(appointments)
      .where(and(gte(appointments.inicioEm, start), lte(appointments.inicioEm, end)))
      .orderBy(asc(appointments.inicioEm)),
    db
      .select({
        id: customers.id,
        nome: customers.nome,
        email: customers.email,
        telefoneWhatsapp: customers.telefoneWhatsapp,
      })
      .from(customers),
    db.select().from(staffMembers),
  ]);

  const pset = psetRows[0]
    ? {
        id: psetRows[0].id,
        notifyWhatsappNumber: psetRows[0].notifyWhatsappNumber,
        notifySenderName: psetRows[0].notifySenderName,
        whatsappProvider: psetRows[0].whatsappProvider,
        whatsappApiUrl: psetRows[0].whatsappApiUrl ?? '',
        whatsappInstance: psetRows[0].whatsappInstance ?? '',
        hasWhatsappToken: Boolean(psetRows[0].whatsappTokenEnc),
        hasWhatsappClientToken: Boolean(psetRows[0].whatsappClientTokenEnc),
        whatsappConnected: Boolean(psetRows[0].whatsappConnected),
      }
    : {
        id: 'default',
        notifyWhatsappNumber: null,
        notifySenderName: 'Selo NFS Notificações',
        whatsappProvider: 'link',
        whatsappApiUrl: '',
        whatsappInstance: '',
        hasWhatsappToken: false,
        hasWhatsappClientToken: false,
        whatsappConnected: false,
      };
  const companyMap = new Map(activeCompanies.map((c) => [c.id, c]));
  const custMap = new Map(custRows.map((c) => [c.id, c]));
  const staffMap = new Map(staffRows.map((s) => [s.id, s]));

  const queue = aptRows
    .filter((a) => {
      if (['cancelado', 'concluido', 'nao_compareceu'].includes(a.status)) return false;
      const comp = companyMap.get(a.companyId);
      if (!comp || !comp.agendaReminderEnabled) return false;
      const targetKey = addDaysBrDateKey(comp.agendaReminderDaysBefore);
      const aptKey = getBrDateKey(new Date(a.inicioEm));
      return aptKey <= targetKey && aptKey >= todayKey;
    })
    .map((a) => {
      const comp = companyMap.get(a.companyId)!;
      const cust = custMap.get(a.customerId);
      const staff = a.staffMemberId ? staffMap.get(a.staffMemberId) : null;
      const companyName = comp.nomeFantasia || comp.razaoSocial;
      const message = buildAppointmentReminderWhatsapp({
        empresaNome: companyName,
        empresaTelefone: comp.whatsappPadrao || comp.telefone,
        empresaEndereco: buildCompanyAddressLine(comp),
        clienteNome: cust?.nome ?? 'Cliente',
        titulo: a.titulo,
        descricaoServico: a.descricaoServico,
        profissionalNome: staff?.nome ?? null,
        inicioEm: a.inicioEm,
        fimEm: a.fimEm,
        localAtendimento: a.localAtendimento,
        notaPersonalizada: comp.agendaReminderCustomNote,
        senderName: pset.notifySenderName,
      });

      return {
        id: a.id,
        companyName,
        companyCnpj: comp.cnpj,
        customerName: cust?.nome ?? 'Cliente',
        customerPhone: cust?.telefoneWhatsapp ?? null,
        customerEmail: cust?.email ?? null,
        staffName: staff?.nome ?? null,
        titulo: a.titulo,
        inicioEm: a.inicioEm.toISOString(),
        fimEm: a.fimEm.toISOString(),
        daysBeforeConfig: comp.agendaReminderDaysBefore,
        reminderEmailSentAt: a.reminderEmailSentAt ? a.reminderEmailSentAt.toISOString() : null,
        reminderWhatsappSentAt: a.reminderWhatsappSentAt
          ? a.reminderWhatsappSentAt.toISOString()
          : null,
        whatsappUrl: buildWhatsappShareUrl(cust?.telefoneWhatsapp, message),
      };
    });

  return NextResponse.json({
    todayKey,
    settings: pset,
    queue,
  });
}

const markSchema = z.object({
  appointmentId: z.string().min(1),
  markWhatsappSent: z.boolean().default(true),
});

export async function PATCH(req: Request) {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    return NextResponse.json({ error: 'Acesso restrito ao administrador.' }, { status: 403 });
  }

  const body = await req.json();
  const parsed = markSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 });
  }

  const db = await getDb();
  await db
    .update(appointments)
    .set({
      reminderWhatsappSentAt: parsed.data.markWhatsappSent ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(appointments.id, parsed.data.appointmentId));

  return NextResponse.json({ ok: true });
}
