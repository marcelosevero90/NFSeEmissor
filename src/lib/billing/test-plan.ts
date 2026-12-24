export const TEST_PLAN_ID = 'teste_1_real';

export function getTestPlanAllowedEmails(): string[] {
  const raw = process.env.TEST_PLAN_EMAILS?.trim() || 'marcelo.antonio.severo@gmail.com';
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function canAccessTestPlan(email: string | null | undefined): boolean {
  if (!email) return false;
  return getTestPlanAllowedEmails().includes(email.trim().toLowerCase());
}
