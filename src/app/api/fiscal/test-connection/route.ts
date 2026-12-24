import { NextResponse } from 'next/server';
import { getAuthContext, requireActiveSubscription } from '@/lib/auth';
import { decryptSecret } from '@/lib/crypto';
import { testarConexaoNacional } from '@/lib/fiscal/nacional';

export async function POST() {
  try {
    const ctx = await getAuthContext();
    if (!ctx) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    const blocked = requireActiveSubscription(ctx);
    if (blocked) return blocked;

    if (!ctx.activeCompany.certificadoPfxEnc || !ctx.activeCompany.certificadoSenhaEnc) {
      return NextResponse.json(
        { error: 'Envie primeiro o arquivo do Certificado Digital A1 (.pfx) e a senha, depois clique em Salvar.' },
        { status: 400 }
      );
    }

    const pfxBase64 = decryptSecret(ctx.activeCompany.certificadoPfxEnc);
    const senha = decryptSecret(ctx.activeCompany.certificadoSenhaEnc);
    const ambiente =
      ctx.activeCompany.ambienteFiscal === 'producao' ? 'producao' : 'homologacao';

    const result = await testarConexaoNacional({
      codIbge: ctx.activeCompany.codIbge || '4211009',
      ambiente,
      certCreds: { pfxBase64, senha },
    });

    return NextResponse.json({
      ...result,
      ambiente,
      codIbge: ctx.activeCompany.codIbge || '4211009',
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Falha ao conectar no Padrão Nacional.',
      },
      { status: 400 }
    );
  }
}
