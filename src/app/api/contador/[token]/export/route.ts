import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies } from '@/db/schema';
import { buildMonthZip, buildAllInvoicesZip } from '@/lib/invoices/export-zip';
import { currentCompetencia } from '@/lib/validators';

export async function GET(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token || token.length < 10) {
    return NextResponse.json({ error: 'Link inválido.' }, { status: 404 });
  }

  const db = await getDb();
  const [company] = await db
    .select({ id: companies.id, cnpj: companies.cnpj })
    .from(companies)
    .where(eq(companies.contadorToken, token))
    .limit(1);

  if (!company) {
    return NextResponse.json({ error: 'Portal do contador não encontrado.' }, { status: 404 });
  }

  const { searchParams } = new URL(req.url);
  if (searchParams.get('all') === '1' || searchParams.get('all') === 'true') {
    const pkg = await buildAllInvoicesZip(company.id);
    if (!pkg) {
      return NextResponse.json({ error: 'Nenhuma nota emitida.' }, { status: 404 });
    }
    return new NextResponse(new Uint8Array(pkg.buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="NFSe_${company.cnpj}_TODOS_XMLs.zip"`,
      },
    });
  }

  const comp = searchParams.get('competencia') || currentCompetencia();
  const pkg = await buildMonthZip(company.id, comp);
  if (!pkg) {
    return NextResponse.json({ error: `Nenhuma nota em ${comp}.` }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(pkg.buffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="NFSe_${company.cnpj}_${comp}.zip"`,
    },
  });
}
