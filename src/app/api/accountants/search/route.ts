import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { accountants, users } from '@/db/schema';
import { getAuthContext } from '@/lib/auth';
import { onlyDigits } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const raw = (searchParams.get('q') ?? '').trim();

  const db = await getDb();
  const rows = await db
    .select({
      id: accountants.id,
      codigo: accountants.codigo,
      nomeEscritorio: accountants.nomeEscritorio,
      nomeResponsavel: users.name,
      documento: accountants.documento,
      crc: accountants.crc,
      email: accountants.email,
      telefoneWhatsapp: accountants.telefoneWhatsapp,
      cidade: accountants.cidade,
      uf: accountants.uf,
    })
    .from(accountants)
    .innerJoin(users, eq(accountants.userId, users.id))
    .where(eq(accountants.ativo, true))
    .limit(100);

  if (!raw) {
    return NextResponse.json({ accountants: rows.slice(0, 10) });
  }

  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const q = norm(raw);
  const digits = onlyDigits(raw);

  const filtered = rows
    .filter((a) => {
      if (norm(a.codigo).includes(q)) return true;
      if (norm(a.nomeEscritorio).includes(q)) return true;
      if (norm(a.nomeResponsavel).includes(q)) return true;
      if (a.crc && norm(a.crc).includes(q)) return true;
      if (norm(a.email).includes(q)) return true;
      if (digits && a.documento.includes(digits)) return true;
      if (a.cidade && norm(a.cidade).includes(q)) return true;
      return false;
    })
    .slice(0, 10);

  return NextResponse.json({ accountants: filtered });
}
