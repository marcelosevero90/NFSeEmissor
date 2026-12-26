export const TEST_PLAN_ID = 'teste_1_real';

const DEFAULT_TEST_PLAN_EMAILS = [
  'marcelo.antonio.severo@gmail.com',
  'caic.cinema.app@gmail.com',
];

export function getTestPlanAllowedEmails(): string[] {
  const envEmails = (process.env.TEST_PLAN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_TEST_PLAN_EMAILS, ...envEmails]));
}

export function canAccessTestPlan(email: string | null | undefined): boolean {
  if (!email) return false;
  return getTestPlanAllowedEmails().includes(email.trim().toLowerCase());
}
