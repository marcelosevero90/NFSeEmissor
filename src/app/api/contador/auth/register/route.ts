import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '@/db';
import { accountants } from '@/db/schema';
import { hashPassword, createAccountantSessionCookie, logAudit } from '@/lib/auth';
import { newId } from '@/lib/crypto';
import { isValidCnpj, isValidCpf, onlyDigits } from '@/lib/validators';

const accountantRegisterSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome completo.'),
  nomeEscritorio: z.string().trim().min(2, 'Informe o nome do escritório ou seu nome profissional.'),
  documento: z
    .string()
    .transform(onlyDigits)
    .refine(
      (v) => (v.length === 14 ? isValidCnpj(v) : v.length === 11 ? isValidCpf(v) : false),
      'Informe um CPF ou CNPJ válido.'
    ),
  crc: z.string().trim().max(40).optional().nullable(),
  email: z.string().trim().toLowerCase().email('Informe um e-mail válido.'),
  telefoneWhatsapp: z.string().trim().optional().nullable(),
  cidade: z.string().trim().optional().nullable(),
  uf: z.string().trim().max(2).optional().nullable(),
  password: z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres.'),
});

async function generateUniqueCodigo(): Promise<string> {
  const db = await getDb();
  for (let i = 0; i < 15; i++) {
    const num = crypto.randomInt(1000, 9999);
    const codigo = `CNT-${num}`;
    const [exists] = await db
      .select({ id: accountants.id })
      .from(accountants)
      .where(eq(accountants.codigo, codigo))
      .limit(1);
    if (!exists) return codigo;
  }
  return `CNT-${Date.now().toString().slice(-5)}`;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = accountantRegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const db = await getDb();

    // Checa duplicidade APENAS na tabela de contadores (mesmo e-mail pode ser cliente e contador)
    const [existingAcc] = await db
      .select({ id: accountants.id })
      .from(accountants)
      .where(eq(accountants.email, d.email))
      .limit(1);

    if (existingAcc) {
      return NextResponse.json(
        { error: 'Já existe uma conta de contador cadastrada com este e-mail. Use a tela de login do contador.' },
        { status: 409 }
      );
    }

    const accountantId = newId('acc');
    const codigo = await generateUniqueCodigo();

    await db.insert(accountants).values({
      id: accountantId,
      userId: null,
      codigo,
      nomeResponsavel: d.name,
      nomeEscritorio: d.nomeEscritorio,
      documento: d.documento,
      crc: d.crc || null,
      email: d.email,
      passwordHash: hashPassword(d.password),
      telefoneWhatsapp: onlyDigits(d.telefoneWhatsapp ?? '') || null,
      cidade: d.cidade || null,
      uf: d.uf?.toUpperCase() || null,
      ativo: true,
    });

    await createAccountantSessionCookie({
      accountantId,
      email: d.email,
    });

    await logAudit({
      action: 'REGISTER_ACCOUNTANT',
      entity: 'accountant',
      entityId: accountantId,
      metadata: { codigo, documento: d.documento, email: d.email },
    });

    return NextResponse.json(
      { ok: true, accountantId, codigo, redirectTo: '/contador' },
      { status: 201 }
    );
  } catch (err) {
    console.error('Erro em POST /api/contador/auth/register:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao criar conta de contador.' },
      { status: 500 }
    );
  }
}
