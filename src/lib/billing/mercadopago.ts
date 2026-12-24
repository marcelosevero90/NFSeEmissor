export function isMercadoPagoConfigured(): boolean {
  return Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim());
}

export async function createMercadoPagoSubscription(input: {
  companyId: string;
  payerEmail: string;
  planId: string;
  planName: string;
  priceCents: number;
  backUrl: string;
}): Promise<{
  provider: 'mercadopago' | 'sandbox';
  externalId: string;
  initPointUrl: string;
  status: 'pending' | 'active';
}> {
  if (!isMercadoPagoConfigured()) {
    return {
      provider: 'sandbox',
      externalId: `mp_sandbox_${Date.now()}`,
      initPointUrl: `${input.backUrl}?sandbox=1&plan=${input.planId}`,
      status: 'active',
    };
  }

  const token = process.env.MERCADOPAGO_ACCESS_TOKEN!.trim();
  const res = await fetch('https://api.mercadopago.com/preapproval', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      reason: `NotaClara NFS-e — Plano ${input.planName}`,
      external_reference: `${input.companyId}:${input.planId}`,
      payer_email: input.payerEmail,
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months',
        transaction_amount: Number((input.priceCents / 100).toFixed(2)),
        currency_id: 'BRL',
      },
      back_url: input.backUrl,
      status: 'pending',
    }),
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`Erro ao criar assinatura no Mercado Pago: ${await res.text()}`);
  }

  const data = (await res.json()) as {
    id: string;
    init_point?: string;
    sandbox_init_point?: string;
  };

  return {
    provider: 'mercadopago',
    externalId: String(data.id),
    initPointUrl: data.init_point || data.sandbox_init_point || input.backUrl,
    status: 'pending',
  };
}

export async function fetchMercadoPagoPreapproval(preapprovalId: string): Promise<{
  id: string;
  status: string;
  externalReference: string;
} | null> {
  if (!isMercadoPagoConfigured()) return null;
  const res = await fetch(`https://api.mercadopago.com/preapproval/${encodeURIComponent(preapprovalId)}`, {
    headers: {
      Authorization: `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN!.trim()}`,
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { id: string; status: string; external_reference?: string };
  return {
    id: String(data.id),
    status: String(data.status),
    externalReference: String(data.external_reference ?? ''),
  };
}
