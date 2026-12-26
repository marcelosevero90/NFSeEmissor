import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { companies, companyMembers, subscriptions } from '@/db/schema';
import { onlyDigits } from '@/lib/validators';

export type TrialEligibilityResult =
  | { eligible: true }
  | { eligible: false; reason: 'cnpj_already_used' | 'account_already_used'; message: string };

export async function checkTrialEligibility(input: {
  userId?: string | null;
  cnpj?: string | null;
}): Promise<TrialEligibilityResult> {
  const db = await getDb();
  const cnpjDigits = onlyDigits(input.cnpj ?? '');

  if (cnpjDigits.length === 14) {
    const [existingByCnpj] = await db
      .select({ id: subscriptions.id })
      .from(subscriptions)
      .innerJoin(companies, eq(subscriptions.companyId, companies.id))
      .where(eq(companies.cnpj, cnpjDigits))
      .limit(1);

    if (existingByCnpj) {
      return {
        eligible: false,
        reason: 'cnpj_already_used',
        message:
          'Este CNPJ já utilizou o período de 7 dias grátis. Escolha um plano mensal para liberar a emissão.',
      };
    }
  }

  if (input.userId) {
    const [existingByUser] = await db
      .select({ id: subscriptions.id })
      .from(subscriptions)
      .innerJoin(companyMembers, eq(subscriptions.companyId, companyMembers.companyId))
      .where(eq(companyMembers.userId, input.userId))
      .limit(1);

    if (existingByUser) {
      return {
        eligible: false,
        reason: 'account_already_used',
        message:
          'Sua conta já utilizou o período de 7 dias grátis. Escolha um plano mensal para ativar esta empresa.',
      };
    }
  }

  return { eligible: true };
}
