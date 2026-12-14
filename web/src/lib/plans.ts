// What each plan includes, for the pricing page and Settings. The API enforces
// the real limits (api/app/plans.py); keep these numbers in step with it.

// Upgrade buttons show only when payments are switched on (Vercel env var).
export const BILLING_ENABLED = process.env.NEXT_PUBLIC_BILLING_ENABLED === 'true';

export const PRO_PRICE = { month: '$4.99', year: '$39.99' } as const;
export const YEARLY_SAVING = '33%'; // 39.99 vs 12 x 4.99 = 59.88

export const FREE_FEATURES = [
  'Focus timer and site blocking',
  'Focus history for the last 7 days',
  '1 daily summary of your focus',
  'Focus Coach: 5 questions a day',
];

export const PRO_FEATURES = [
  'Everything in Free',
  'Focus history: 30 days, 90 days or a full year, with streaks',
  'Focus Coach: 30 questions a day',
  'Up to 10 daily summaries, refresh any time',
  'Supports an independent developer',
];

export interface PlanInfo {
  plan: 'free' | 'pro';
  status: string | null;
  interval: 'month' | 'year' | null;
  renewsAt: string | null;
  cancelAtPeriodEnd: boolean;
  canManage: boolean;
  checkoutEnabled: boolean;
  usage: {
    coachLimit: number;
    coachRemainingToday: number;
    coachMonthlyLimit: number | null;
    summaryLimit: number;
    summariesUsedToday: number;
  };
}
