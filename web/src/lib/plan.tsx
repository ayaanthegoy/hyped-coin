/**
 * The visitor's plan (Free / Pro / Elite): which tabs open, whether Safety
 * Scores and alerts are included, and where Upgrade buttons go. Re-fetched
 * whenever the signed-in account changes.
 */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import type { Plan, PlanInfo, ScanMode } from '../../../shared/types';
import { PLAN_ALERTS, PLAN_MODES, PLAN_SAFETY } from '../../../shared/types';
import { useAuth } from './auth';

interface PlanState {
  info: PlanInfo | null;
  canOpen: (mode: ScanMode) => boolean;
  /** Checkout page for a plan, e.g. upgradeLink('pro'). */
  upgradeLink: (plan: Exclude<Plan, 'free'>) => string;
}

const FALLBACK: PlanInfo = {
  plan: 'free',
  signedIn: false,
  modes: [...PLAN_MODES.free],
  alerts: PLAN_ALERTS.free,
  safety: PLAN_SAFETY.free,
  upgradeUrl: 'http://localhost:8766/checkout.html',
};

const PlanContext = createContext<PlanState>({ info: null, canOpen: () => false, upgradeLink: () => '#' });

export function PlanProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const [info, setInfo] = useState<PlanInfo | null>(null);

  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    fetch('/api/plan', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((p: PlanInfo) => !cancelled && setInfo(p))
      .catch(() => !cancelled && setInfo(FALLBACK));
    return () => {
      cancelled = true;
    };
    // user.plan is included so an upgrade shows up after the next login / refresh.
  }, [user?.id, user?.plan, loading]);

  const canOpen = useCallback((mode: ScanMode) => Boolean(info?.modes.includes(mode)), [info]);
  const upgradeLink = useCallback(
    (plan: Exclude<Plan, 'free'>) => {
      const base = info?.upgradeUrl ?? FALLBACK.upgradeUrl;
      return `${base}${base.includes('?') ? '&' : '?'}plan=${plan}`;
    },
    [info],
  );

  return <PlanContext.Provider value={{ info, canOpen, upgradeLink }}>{children}</PlanContext.Provider>;
}

export const usePlan = () => useContext(PlanContext);
