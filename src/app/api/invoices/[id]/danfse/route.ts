import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { invoices, companies } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { generateDanfsePdf } from '@/lib/fiscal/danfse-pdf';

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

    const pdf = await generateDanfsePdf({
      invoice: row.invoice,
      company: row.company,
    });

    const numPad = String(row.invoice.numero).padStart(6, '0');
    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="DANFSE_NFSe_${numPad}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    console.error('Erro ao gerar DANFSE PDF:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao gerar DANFSE PDF.' },
      { status: 500 }
    );
  }
}
