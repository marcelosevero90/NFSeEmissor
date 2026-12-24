import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { invoices } from '@/db/schema';
import { getAuthContext, logAudit } from '@/lib/auth';
import { cancelarNfse } from '@/lib/fiscal/provider';
import { saveXmlToStorage, buildSearchableXmlFileName } from '@/lib/storage/drive';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const { id } = await context.params;
  const { motivo } = (await req.json().catch(() => ({}))) as { motivo?: string };
  if (!motivo || motivo.trim().length < 5) {
    return NextResponse.json(
      { error: 'Informe um motivo de cancelamento com pelo menos 5 caracteres.' },
      { status: 400 }
    );
  }

  const db = await getDb();
  const [inv] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, id), eq(invoices.companyId, ctx.activeCompany.id)))
    .limit(1);

  if (!inv) {
    return NextResponse.json({ error: 'Nota fiscal não encontrada.' }, { status: 404 });
  }
  if (inv.status === 'cancelada') {
    return NextResponse.json({ error: 'Esta nota já está cancelada.' }, { status: 400 });
  }

  await cancelarNfse({ chaveAcesso: inv.chaveAcesso, motivo: motivo.trim() });

  const cancelDate = new Date();
  await db
    .update(invoices)
    .set({
      status: 'cancelada',
      canceladoEm: cancelDate,
      motivoCancelamento: motivo.trim(),
    })
    .where(eq(invoices.id, inv.id));

  // Arquiva cópia identificada como CANCELADA na subpasta Canceladas do Google Drive
  try {
    const cancelFileName = buildSearchableXmlFileName({
      numero: inv.numero,
      emitidoEm: new Date(inv.emitidoEm),
      tomadorDocumento: inv.tomadorDocumento,
      tomadorNome: inv.tomadorNome,
      codigoVerificacao: inv.codigoVerificacao,
      cancelada: true,
    });
    await saveXmlToStorage({
      cnpj: ctx.activeCompany.cnpj,
      companyName: ctx.activeCompany.nomeFantasia || ctx.activeCompany.razaoSocial,
      competencia: inv.competencia,
      ambiente: inv.ambiente === 'producao' ? 'producao' : 'homologacao',
      statusFolder: 'Canceladas',
      fileName: cancelFileName,
      xmlContent: inv.xmlContent,
    });
  } catch (err) {
    console.error('Aviso: falha ao arquivar cópia de cancelamento no Drive:', err);
  }

  await logAudit({
    companyId: ctx.activeCompany.id,
    userId: ctx.user.id,
    action: 'CANCEL_INVOICE',
    entity: 'invoice',
    entityId: inv.id,
    metadata: { numero: inv.numero, motivo: motivo.trim() },
  });

  return NextResponse.json({ ok: true });
}
