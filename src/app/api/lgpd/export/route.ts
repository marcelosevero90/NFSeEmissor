import { NextResponse } from 'next/server';
import { eq, desc } from 'drizzle-orm';
import { getDb } from '@/db';
import { customers, invoices, servicePresets, auditLogs } from '@/db/schema';
import { getAuthContext, logAudit } from '@/lib/auth';

export async function GET() {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const db = await getDb();
  const [customerRows, serviceRows, invoiceRows, logRows] = await Promise.all([
    db.select().from(customers).where(eq(customers.companyId, ctx.activeCompany.id)),
    db.select().from(servicePresets).where(eq(servicePresets.companyId, ctx.activeCompany.id)),
    db
      .select({
        id: invoices.id,
        numero: invoices.numero,
        serie: invoices.serie,
        chaveAcesso: invoices.chaveAcesso,
        competencia: invoices.competencia,
        status: invoices.status,
        tomadorNome: invoices.tomadorNome,
        tomadorDocumento: invoices.tomadorDocumento,
        valorServicos: invoices.valorServicos,
        valorLiquido: invoices.valorLiquido,
        xmlStorageProvider: invoices.xmlStorageProvider,
        emitidoEm: invoices.emitidoEm,
      })
      .from(invoices)
      .where(eq(invoices.companyId, ctx.activeCompany.id))
      .orderBy(desc(invoices.emitidoEm)),
    db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.companyId, ctx.activeCompany.id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(100),
  ]);

  await logAudit({
    companyId: ctx.activeCompany.id,
    userId: ctx.user.id,
    action: 'LGPD_DATA_EXPORT',
    entity: 'company',
    entityId: ctx.activeCompany.id,
  });

  const payload = {
    exportadoEm: new Date().toISOString(),
    baseLegal: 'LGPD Lei nº 13.709/2018 — Direito de acesso e portabilidade',
    usuario: ctx.user,
    empresaAtiva: {
      ...ctx.activeCompany,
      certificadoPfxEnc: undefined,
      certificadoSenhaEnc: undefined,
      certificadoProtegidoAes256: Boolean(ctx.activeCompany.certificadoPfxEnc),
    },
    clientes: customerRows,
    servicosConfigurados: serviceRows,
    notasEmitidasResumo: invoiceRows,
    logsAuditoria: logRows,
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="LGPD_Export_${ctx.activeCompany.cnpj}.json"`,
    },
  });
}
