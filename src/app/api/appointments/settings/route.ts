import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies } from '@/db/schema';
import { getAuthContext, requireOsAgendaModule } from '@/lib/auth';
import { agendaSettingsSchema } from '@/lib/validators';

export async function PATCH(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const denied = requireOsAgendaModule(ctx);
  if (denied) return denied;

  const body = await req.json();
  const parsed = agendaSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Configurações inválidas.' },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = await getDb();
  await db
    .update(companies)
    .set({
      agendaReminderEnabled: d.agendaReminderEnabled,
      agendaReminderDaysBefore: d.agendaReminderDaysBefore,
      agendaReminderSendEmail: d.agendaReminderSendEmail,
      agendaReminderSendWhatsapp: d.agendaReminderSendWhatsapp,
      agendaDailyDigestEnabled: d.agendaDailyDigestEnabled,
      agendaDailyDigestEmail: d.agendaDailyDigestEmail,
      agendaDailyDigestWhatsapp: d.agendaDailyDigestWhatsapp,
      agendaReminderCustomNote: d.agendaReminderCustomNote || null,
      updatedAt: new Date(),
    })
    .where(eq(companies.id, ctx.activeCompany.id));

  return NextResponse.json({ ok: true });
}
