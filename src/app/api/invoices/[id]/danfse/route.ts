import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { invoices, companies } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { decryptSecret } from '@/lib/crypto';
import { baixarDanfsePdfNacional } from '@/lib/fiscal/nacional';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const publicToken = searchParams.get('token');

    const db = await getDb();
    let row:
      | {
          invoice: typeof invoices.$inferSelect;
          company: typeof companies.$inferSelect;
        }
      | undefined;

    if (publicToken) {
      const [found] = await db
        .select({ invoice: invoices, company: companies })
        .from(invoices)
        .innerJoin(companies, eq(invoices.companyId, companies.id))
        .where(and(eq(invoices.id, id), eq(invoices.publicToken, publicToken)))
        .limit(1);
      row = found;
    } else {
      const ctx = await getAuthContext();
      if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
      const [found] = await db
        .select({ invoice: invoices, company: companies })
        .from(invoices)
        .innerJoin(companies, eq(invoices.companyId, companies.id))
        .where(and(eq(invoices.id, id), eq(invoices.companyId, ctx.activeCompany.id)))
        .limit(1);
      row = found;
    }

    if (!row) {
      return NextResponse.json({ error: 'Nota não encontrada.' }, { status: 404 });
    }
    if (!row.company.certificadoPfxEnc || !row.company.certificadoSenhaEnc) {
      return NextResponse.json(
        { error: 'Certificado Digital A1 não configurado para esta empresa.' },
        { status: 400 }
      );
    }

    const pdf = await baixarDanfsePdfNacional({
      chaveAcesso: row.invoice.chaveAcesso,
      ambiente: row.invoice.ambiente === 'producao' ? 'producao' : 'homologacao',
      certCreds: {
        pfxBase64: decryptSecret(row.company.certificadoPfxEnc),
        senha: decryptSecret(row.company.certificadoSenhaEnc),
      },
    });

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="DANFSE_${row.invoice.numero}.pdf"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao baixar DANFSE PDF.' },
      { status: 502 }
    );
  }
}
