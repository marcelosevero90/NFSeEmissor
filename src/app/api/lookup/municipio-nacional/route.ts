import { NextResponse } from 'next/server';
import { checkMunicipalityNacional } from '@/lib/fiscal/municipality-check';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const q = searchParams.get('q') ?? undefined;
    const ibge = searchParams.get('ibge') ?? undefined;
    const cidade = searchParams.get('cidade') ?? undefined;
    const uf = searchParams.get('uf') ?? undefined;

    if (!q?.trim() && !ibge?.trim()) {
      return NextResponse.json(
        { error: 'Informe um CEP, CNPJ ou código IBGE para verificar.' },
        { status: 400 }
      );
    }

    const result = await checkMunicipalityNacional({ q, ibge, cidade, uf });
    return NextResponse.json(result);
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : 'Não foi possível verificar a compatibilidade da cidade agora.';
    const isUnavailable = /indisponível|instável|tempo esgotado/i.test(msg);
    return NextResponse.json(
      { error: msg },
      { status: isUnavailable ? 503 : 400 }
    );
  }
}
