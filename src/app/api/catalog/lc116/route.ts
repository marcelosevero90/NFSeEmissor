import { NextResponse } from 'next/server';
import { asc } from 'drizzle-orm';
import { getDb } from '@/db';
import { lc116Services } from '@/db/schema';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') ?? '').trim().toLowerCase();

  const db = await getDb();
  const rows = await db.select().from(lc116Services).orderBy(asc(lc116Services.codigo));

  const filtered = q
    ? rows.filter(
        (r) =>
          r.codigo.toLowerCase().includes(q) ||
          r.descricao.toLowerCase().includes(q) ||
          r.categoria.toLowerCase().includes(q) ||
          r.cnaeSugerido.toLowerCase().includes(q) ||
          r.codigoNbs.toLowerCase().includes(q)
      )
    : rows;

  return NextResponse.json({ services: filtered });
}
