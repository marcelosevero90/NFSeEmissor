import { NextResponse } from 'next/server';
import { lookupCep } from '@/lib/brazil-lookup';

export async function GET(
  _req: Request,
  context: { params: Promise<{ cep: string }> }
) {
  try {
    const { cep } = await context.params;
    const data = await lookupCep(cep);
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao consultar CEP.' },
      { status: 400 }
    );
  }
}
