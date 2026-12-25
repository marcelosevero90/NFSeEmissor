import { NextResponse } from 'next/server';
import { eq, desc } from 'drizzle-orm';
import { getDb } from '@/db';
import { customers } from '@/db/schema';
import { getAuthContext, logAudit, requireActiveSubscription } from '@/lib/auth';
import { newId } from '@/lib/crypto';
import { customerSchema, onlyDigits } from '@/lib/validators';

export async function GET(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') ?? '').trim().toLowerCase();

  const db = await getDb();
  const rows = await db
    .select()
    .from(customers)
    .where(eq(customers.companyId, ctx.activeCompany.id))
    .orderBy(desc(customers.createdAt));

  const filtered = q
    ? rows.filter(
        (c) =>
          c.nome.toLowerCase().includes(q) ||
          (c.nomeFantasia ?? '').toLowerCase().includes(q) ||
          c.documento.includes(onlyDigits(q) || q) ||
          (c.email ?? '').toLowerCase().includes(q)
      )
    : rows;

  return NextResponse.json({ customers: filtered });
}

export async function POST(req: Request) {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    const blocked = requireActiveSubscription(ctx);
    if (blocked) return blocked;

    const body = await req.json();
    const parsed = customerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Dados do cliente inválidos.' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const db = await getDb();
    const id = newId('cli');
    const [created] = await db
      .insert(customers)
      .values({
        id,
        companyId: ctx.activeCompany.id,
        tipoPessoa: d.tipoPessoa,
        documento: onlyDigits(d.documento),
        nome: d.nome,
        nomeFantasia: d.nomeFantasia || null,
        inscricaoMunicipal: d.inscricaoMunicipal || null,
        email: d.email || null,
        telefoneWhatsapp: onlyDigits(d.telefoneWhatsapp) || null,
        cep: onlyDigits(d.cep) || null,
        logradouro: d.logradouro || null,
        numero: d.numero || null,
        complemento: d.complemento || null,
        bairro: d.bairro || null,
        cidade: d.cidade || null,
        uf: d.uf?.toUpperCase() || null,
        codIbge: d.codIbge || null,
        observacoes: d.observacoes || null,
        observacaoPadraoNf: d.observacaoPadraoNf || null,
      })
      .returning();

    await logAudit({
      companyId: ctx.activeCompany.id,
      userId: ctx.user.id,
      action: 'CREATE_CUSTOMER',
      entity: 'customer',
      entityId: id,
      metadata: { tipoPessoa: d.tipoPessoa },
    });

    return NextResponse.json({ ok: true, customer: created }, { status: 201 });
  } catch (err) {
    console.error('Erro em POST /api/customers:', err);
    return NextResponse.json({ error: 'Erro ao cadastrar cliente.' }, { status: 500 });
  }
}
