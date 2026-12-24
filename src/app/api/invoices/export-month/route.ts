import { NextResponse } from 'next/server';
import { eq, and, asc } from 'drizzle-orm';
import JSZip from 'jszip';
import { getDb } from '@/db';
import { invoices } from '@/db/schema';
import { getAuthContext, logAudit, requireActiveSubscription } from '@/lib/auth';
import { currentCompetencia, formatBRL } from '@/lib/validators';
import { sendEmail } from '@/lib/notifications/email';

async function buildMonthZip(companyId: string, competencia: string) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.companyId, companyId), eq(invoices.competencia, competencia)))
    .orderBy(asc(invoices.numero));

  if (rows.length === 0) return null;

  const zip = new JSZip();
  for (const inv of rows) {
    const fileName = `NFSe_${String(inv.numero).padStart(6, '0')}_${inv.status}_${inv.codigoVerificacao}.xml`;
    zip.file(fileName, inv.xmlContent);
  }
  const csvHeader = 'Numero;Status;EmitidoEm;Tomador;Documento;ValorServicos;ISS;ValorLiquido;ChaveAcesso\n';
  const csvLines = rows
    .map(
      (r) =>
        `${r.numero};${r.status};${new Date(r.emitidoEm).toISOString()};"${r.tomadorNome.replace(/"/g, '""')}";${r.tomadorDocumento};${r.valorServicos.toFixed(2)};${r.valorIss.toFixed(2)};${r.valorLiquido.toFixed(2)};${r.chaveAcesso}`
    )
    .join('\n');
  zip.file(`resumo_${competencia}.csv`, csvHeader + csvLines);

  const buffer = await zip.generateAsync({ type: 'nodebuffer' });
  const totalAutorizadas = rows
    .filter((r) => r.status === 'autorizada')
    .reduce((acc, r) => acc + r.valorServicos, 0);

  return { buffer, count: rows.length, totalAutorizadas };
}

async function buildAllInvoicesZip(companyId: string) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(invoices)
    .where(eq(invoices.companyId, companyId))
    .orderBy(asc(invoices.competencia), asc(invoices.numero));

  if (rows.length === 0) return null;

  const zip = new JSZip();
  for (const inv of rows) {
    const fileName = `${inv.competencia}/NFSe_${String(inv.numero).padStart(6, '0')}_${inv.status}_${inv.codigoVerificacao}.xml`;
    zip.file(fileName, inv.xmlContent);
  }
  const csvHeader =
    'Competencia;Numero;Status;EmitidoEm;Tomador;Documento;ValorServicos;ISS;ValorLiquido;ChaveAcesso\n';
  const csvLines = rows
    .map(
      (r) =>
        `${r.competencia};${r.numero};${r.status};${new Date(r.emitidoEm).toISOString()};"${r.tomadorNome.replace(/"/g, '""')}";${r.tomadorDocumento};${r.valorServicos.toFixed(2)};${r.valorIss.toFixed(2)};${r.valorLiquido.toFixed(2)};${r.chaveAcesso}`
    )
    .join('\n');
  zip.file('resumo_completo.csv', csvHeader + csvLines);

  const buffer = await zip.generateAsync({ type: 'nodebuffer' });
  return { buffer, count: rows.length };
}

export async function GET(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const allFlag = searchParams.get('all');
  if (allFlag === '1' || allFlag === 'true') {
    const allPkg = await buildAllInvoicesZip(ctx.activeCompany.id);
    if (!allPkg) {
      return NextResponse.json({ error: 'Nenhuma nota emitida até o momento.' }, { status: 404 });
    }
    return new NextResponse(new Uint8Array(allPkg.buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="NFSe_${ctx.activeCompany.cnpj}_TODOS_XMLs.zip"`,
      },
    });
  }

  const comp = searchParams.get('competencia') || currentCompetencia();
  const pkg = await buildMonthZip(ctx.activeCompany.id, comp);
  if (!pkg) {
    return NextResponse.json({ error: `Nenhuma nota emitida em ${comp}.` }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(pkg.buffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="NFSe_${ctx.activeCompany.cnpj}_${comp}.zip"`,
    },
  });
}

export async function POST(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;

  const body = (await req.json().catch(() => ({}))) as { competencia?: string; email?: string };
  const comp = body.competencia || currentCompetencia();
  const targetEmail = (body.email || ctx.activeCompany.contadorEmail || '').trim();

  if (!targetEmail) {
    return NextResponse.json(
      { error: 'Cadastre o e-mail do contador em Configurações antes de enviar o pacote.' },
      { status: 400 }
    );
  }

  const pkg = await buildMonthZip(ctx.activeCompany.id, comp);
  if (!pkg) {
    return NextResponse.json({ error: `Nenhuma nota emitida em ${comp}.` }, { status: 404 });
  }

  const emailRes = await sendEmail({
    to: targetEmail,
    subject: `XMLs NFS-e ${comp} — ${ctx.activeCompany.razaoSocial}`,
    html: `<p>Seguem anexados os <strong>${pkg.count} XMLs</strong> e o resumo CSV da competência <strong>${comp}</strong>.</p><p>Faturamento autorizado no período: <strong>${formatBRL(pkg.totalAutorizadas)}</strong>.</p>`,
    attachments: [
      {
        filename: `NFSe_${ctx.activeCompany.cnpj}_${comp}.zip`,
        content: pkg.buffer,
        contentType: 'application/zip',
      },
    ],
    devHint: `ZIP ${comp} com ${pkg.count} notas para ${targetEmail}`,
  });

  await logAudit({
    companyId: ctx.activeCompany.id,
    userId: ctx.user.id,
    action: 'SEND_ACCOUNTANT_ZIP',
    entity: 'company',
    entityId: ctx.activeCompany.id,
    metadata: { competencia: comp, email: targetEmail, count: pkg.count },
  });

  return NextResponse.json({ ok: true, count: pkg.count, provider: emailRes.provider, sent: emailRes.sent });
}
