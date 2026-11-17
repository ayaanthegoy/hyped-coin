/**
 * Subscription plans: what each account (or anonymous visitor) may use.
 *   Free  → Pump.fun only, no alerts
 *   Pro   → every scan mode, no alerts
 *   Elite → every scan mode + Telegram / Discord alerts
 * Plans are set with `npm run set-plan` (POST /api/admin/plan).
 */
import type { Plan, PlanInfo, ScanMode, UserAccount } from '../shared/types.js';
import { PLAN_ALERTS, PLAN_MODES, PLAN_SAFETY } from '../shared/types.js';
import { config } from './config.js';

export const planOf = (user: UserAccount | null | undefined): Plan => user?.plan ?? config.plans.defaultPlan;
export const canOpen = (user: UserAccount | null | undefined, mode: ScanMode): boolean => PLAN_MODES[planOf(user)].includes(mode);
export const canAlert = (user: UserAccount | null | undefined): boolean => PLAN_ALERTS[planOf(user)];
export const canSeeSafety = (user: UserAccount | null | undefined): boolean => PLAN_SAFETY[planOf(user)];

export function planInfo(user: UserAccount | null): PlanInfo {
  const plan = planOf(user);
  return { plan, signedIn: Boolean(user), modes: [...PLAN_MODES[plan]], alerts: PLAN_ALERTS[plan], safety: PLAN_SAFETY[plan], upgradeUrl: config.plans.upgradeUrl };
}
