import { canAccessTestPlan, TEST_PLAN_ID } from './test-plan';

export function isMercadoPagoConfigured(): boolean {
  return Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN?.trim());
}

export async function createMercadoPagoCheckoutPreference(input: {
  subscriptionId: string;
  companyId: string;
  payerEmail: string;
  planId: string;
  planName: string;
  priceCents: number;
  baseUrl: string;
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
      initPointUrl: `${input.baseUrl}/app?sandbox=1&plan=${input.planId}`,
      status: 'active',
    };
  }

  const token = process.env.MERCADOPAGO_ACCESS_TOKEN!.trim();
  const isHttps = input.baseUrl.startsWith('https://');
  const bodyPayload: Record<string, unknown> = {
    items: [
      {
        id: `selonfs-${input.planId}`,
        title: `Selo NFS — Plano ${input.planName} (30 dias)`,
        description: `Assinatura mensal do emissor Selo NFS (${input.planName})`,
        quantity: 1,
        currency_id: 'BRL',
        unit_price: Number((input.priceCents / 100).toFixed(2)),
      },
    ],
    external_reference: `${input.subscriptionId}|${input.companyId}|${input.planId}`,
    back_urls: {
      success: `${input.baseUrl}/app?pagamento=aprovado`,
      pending: `${input.baseUrl}/app?pagamento=pendente`,
      failure: `${input.baseUrl}/planos?pagamento=recusado`,
    },
    statement_descriptor: 'SELONFS',
  };

  // Não pré-preenche payer.email no plano de teste nem para a conta vendedora,
  // evitando bloqueio de autopagamento do Mercado Pago em testes via aba anônima / Pix.
  if (input.planId !== TEST_PLAN_ID && !canAccessTestPlan(input.payerEmail)) {
    bodyPayload.payer = { email: input.payerEmail };
  }

  if (isHttps) {
    bodyPayload.auto_return = 'approved';
    // notification_url dedicada por pagamento — não conflita com outro projeto no mesmo App ID
    bodyPayload.notification_url = `${input.baseUrl}/api/billing/webhook`;
  }

  const res = await fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(bodyPayload),
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`Erro ao criar checkout no Mercado Pago: ${await res.text()}`);
  }

  const data = (await res.json()) as {
    id: string;
    init_point?: string;
    sandbox_init_point?: string;
  };

  return {
    provider: 'mercadopago',
    externalId: String(data.id),
    initPointUrl: data.init_point || data.sandbox_init_point || `${input.baseUrl}/app`,
    status: 'pending',
  };
}

export async function createMercadoPagoSubscription(input: {
  subscriptionId: string;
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
      reason: `Selo NFS — Plano ${input.planName}`,
      external_reference: `${input.subscriptionId}|${input.companyId}|${input.planId}`,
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

export async function fetchMercadoPagoPayment(paymentId: string): Promise<{
  id: string;
  status: string;
  externalReference: string;
  transactionAmount: number;
  paymentMethodId: string;
} | null> {
  if (!isMercadoPagoConfigured()) return null;
  const res = await fetch(
    `https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`,
    {
      headers: {
        Authorization: `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN!.trim()}`,
      },
      signal: AbortSignal.timeout(10000),
    }
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    id: number | string;
    status: string;
    external_reference?: string;
    transaction_amount?: number;
    payment_method_id?: string;
  };
  return {
    id: String(data.id),
    status: String(data.status),
    externalReference: String(data.external_reference ?? ''),
    transactionAmount: Number(data.transaction_amount ?? 0),
    paymentMethodId: String(data.payment_method_id ?? ''),
  };
}

export async function fetchMercadoPagoPreapproval(preapprovalId: string): Promise<{
  id: string;
  status: string;
  externalReference: string;
} | null> {
  if (!isMercadoPagoConfigured()) return null;
  const res = await fetch(
    `https://api.mercadopago.com/preapproval/${encodeURIComponent(preapprovalId)}`,
    {
      headers: {
        Authorization: `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN!.trim()}`,
      },
      signal: AbortSignal.timeout(10000),
    }
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    id: string;
    status: string;
    external_reference?: string;
  };
  return {
    id: String(data.id),
    status: String(data.status),
    externalReference: String(data.external_reference ?? ''),
  };
}

export async function createMercadoPagoPixPayment(input: {
  subscriptionId: string;
  companyId: string;
  payerEmail: string;
  payerName: string;
  payerDocument?: string | null;
  planId: string;
  planName: string;
  priceCents: number;
  baseUrl: string;
}): Promise<{
  provider: 'mercadopago' | 'sandbox';
  externalId: string;
  status: 'pending' | 'active';
  qrCode: string | null;
  qrCodeBase64: string | null;
  ticketUrl: string | null;
  expiresAt: string | null;
}> {
  if (!isMercadoPagoConfigured()) {
    return {
      provider: 'sandbox',
      externalId: `mp_pix_sandbox_${Date.now()}`,
      status: 'active',
      qrCode: null,
      qrCodeBase64: null,
      ticketUrl: null,
      expiresAt: null,
    };
  }

  const token = process.env.MERCADOPAGO_ACCESS_TOKEN!.trim();
  const isHttps = input.baseUrl.startsWith('https://');
  const expiresDate = new Date(Date.now() + 30 * 60 * 1000);
  const docDigits = (input.payerDocument ?? '').replace(/\D/g, '');
  const isSelfOrTest = input.planId === TEST_PLAN_ID || canAccessTestPlan(input.payerEmail);
  const safeEmail = isSelfOrTest ? 'pagador.pix@selonfs.com.br' : input.payerEmail;
  const firstName = (input.payerName || 'Cliente').trim().split(/\s+/)[0] || 'Cliente';

  const payerObj: Record<string, unknown> = {
    email: safeEmail,
    first_name: firstName,
  };
  if (docDigits.length === 14) {
    payerObj.identification = { type: 'CNPJ', number: docDigits };
  } else if (docDigits.length === 11) {
    payerObj.identification = { type: 'CPF', number: docDigits };
  }

  const bodyPayload: Record<string, unknown> = {
    transaction_amount: Number((input.priceCents / 100).toFixed(2)),
    description: `Selo NFS — Plano ${input.planName} (30 dias)`,
    payment_method_id: 'pix',
    external_reference: `${input.subscriptionId}|${input.companyId}|${input.planId}`,
    date_of_expiration: expiresDate.toISOString(),
    payer: payerObj,
  };
  if (isHttps) {
    bodyPayload.notification_url = `${input.baseUrl}/api/billing/webhook`;
  }

  const res = await fetch('https://api.mercadopago.com/v1/payments', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': input.subscriptionId,
    },
    body: JSON.stringify(bodyPayload),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    throw new Error(`Erro ao gerar Pix no Mercado Pago: ${await res.text()}`);
  }

  const data = (await res.json()) as {
    id: number | string;
    date_of_expiration?: string;
    point_of_interaction?: {
      transaction_data?: {
        qr_code?: string;
        qr_code_base64?: string;
        ticket_url?: string;
      };
    };
  };

  const txData = data.point_of_interaction?.transaction_data;
  if (!txData?.qr_code) {
    throw new Error('O Mercado Pago não retornou o código Pix para este pagamento.');
  }

  return {
    provider: 'mercadopago',
    externalId: String(data.id),
    status: 'pending',
    qrCode: txData.qr_code,
    qrCodeBase64: txData.qr_code_base64 ?? null,
    ticketUrl: txData.ticket_url ?? null,
    expiresAt: data.date_of_expiration ?? expiresDate.toISOString(),
  };
}
