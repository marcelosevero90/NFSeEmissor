import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies, invoices } from '@/db/schema';
import { getAccountantContext } from '@/lib/auth';
import { generateDanfsePdf } from '@/lib/fiscal/danfse-pdf';

export async function GET(req: Request) {
  const ctx = await getAccountantContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Não autenticado como contador.' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const invoiceId = (searchParams.get('invoiceId') ?? '').trim();
  const type = searchParams.get('type') === 'danfse' ? 'danfse' : 'xml';

  if (!invoiceId) {
    return NextResponse.json({ error: 'invoiceId obrigatório.' }, { status: 400 });
  }

  const db = await getDb();
  const [row] = await db
    .select({ invoice: invoices, company: companies })
    .from(invoices)
    .innerJoin(companies, eq(invoices.companyId, companies.id))
    .where(and(eq(invoices.id, invoiceId), eq(companies.accountantId, ctx.accountant.id)))
    .limit(1);

  if (!row) {
    return NextResponse.json({ error: 'Nota não encontrada na sua carteira.' }, { status: 404 });
  }

  const numPad = String(row.invoice.numero).padStart(6, '0');
  if (type === 'xml') {
    return new NextResponse(row.invoice.xmlContent, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Content-Disposition': `attachment; filename="NFSe_${row.company.cnpj}_${numPad}_${row.invoice.codigoVerificacao}.xml"`,
      },
    });
  }

  const pdfBytes = await generateDanfsePdf({
    invoice: row.invoice,
    company: row.company,
  });
  return new NextResponse(new Uint8Array(pdfBytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="DANFSE_${row.company.cnpj}_${numPad}.pdf"`,
    },
  });
}
