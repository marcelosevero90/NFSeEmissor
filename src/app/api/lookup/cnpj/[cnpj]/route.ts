import { NextResponse } from 'next/server';
import { lookupCnpj } from '@/lib/brazil-lookup';

export async function GET(
  _req: Request,
  context: { params: Promise<{ cnpj: string }> }
) {
  try {
    const { cnpj } = await context.params;
    const data = await lookupCnpj(cnpj);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao consultar CNPJ.' },
      { status: 400 }
    );
  }
}
