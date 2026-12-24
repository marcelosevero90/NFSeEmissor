import { NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { getDb } from '@/db';
import { invoices } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const publicToken = searchParams.get('token');

  const db = await getDb();
  let inv: typeof invoices.$inferSelect | undefined;

  if (publicToken) {
    const [row] = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, id), eq(invoices.publicToken, publicToken)))
      .limit(1);
    inv = row;
  } else {
    const ctx = await getAuthContext();
    if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    const [row] = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, id), eq(invoices.companyId, ctx.activeCompany.id)))
      .limit(1);
    inv = row;
  }

  if (!inv) {
    return NextResponse.json({ error: 'Nota não encontrada.' }, { status: 404 });
  }

  const filename = `NFSe_${String(inv.numero).padStart(6, '0')}_${inv.codigoVerificacao}.xml`;
  return new NextResponse(inv.xmlContent, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
}
