import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { invoices } from '@/db/schema';
import { getAuthContext, logAudit, requireActiveSubscription } from '@/lib/auth';
import { cancelarNfse } from '@/lib/fiscal/provider';
import { decryptSecret } from '@/lib/crypto';
import { saveXmlToStorage, buildSearchableXmlFileName } from '@/lib/storage/drive';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  const blocked = requireActiveSubscription(ctx);
  if (blocked) return blocked;

  const { id } = await context.params;
  const { motivo, codigoMotivo } = (await req.json().catch(() => ({}))) as {
    motivo?: string;
    codigoMotivo?: string;
  };
  if (!motivo || motivo.trim().length < 15) {
    return NextResponse.json(
      { error: 'Informe uma justificativa com pelo menos 15 caracteres (exigência da Receita Federal).' },
      { status: 400 }
    );
  }
  const cMotivo: '1' | '2' | '9' =
    codigoMotivo === '2' || codigoMotivo === '9' ? codigoMotivo : '1';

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

  const certCreds =
    ctx.activeCompany.certificadoPfxEnc && ctx.activeCompany.certificadoSenhaEnc
      ? {
          pfxBase64: decryptSecret(ctx.activeCompany.certificadoPfxEnc),
          senha: decryptSecret(ctx.activeCompany.certificadoSenhaEnc),
        }
      : null;

  try {
    await cancelarNfse({
      chaveAcesso: inv.chaveAcesso,
      motivo: motivo.trim(),
      codigoMotivo: cMotivo,
      cnpjAutor: ctx.activeCompany.cnpj,
      ambiente: inv.ambiente === 'producao' ? 'producao' : 'homologacao',
      provedorOrigem: inv.provedorFiscal,
      certCreds,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao cancelar na SEFIN Nacional.' },
      { status: 502 }
    );
  }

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
