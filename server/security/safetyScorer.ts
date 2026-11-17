/**
 * Safety Scoring System: converts raw SafetyFacts into a 0–100 Safety Score
 * with a human-readable reasoning fragment for every factor.
 *
 *   Factor                        Max   Full points when…
 *   Liquidity pool status          30   ≥90% of LP burned or locked
 *   Mint (and freeze) authority    25   mint renounced (and freeze, on Solana)
 *   Top-10 holder concentration    25   top 10 wallets hold ≤20% of supply
 *   Project X account              20   account ≥30 days old (+verified bonus)
 *   Contract traps                 20   no honeypot, taxes ≤5%, no owner kill-switches
 *
 * The total is rescaled to 0–100.
 * Unverifiable data never earns full points: "unknown" is treated as a risk.
 * Badge: green ≥ 80, yellow 50–79, red < 50.
 */
import type { SafetyFactor, SafetyFacts, SafetyGrade, SafetyReport } from '../../shared/types.js';

export function gradeFor(score: number): SafetyGrade {
  return score >= 80 ? 'green' : score >= 50 ? 'yellow' : 'red';
}

function liquidityFactor(lp: SafetyFacts['lp']): SafetyFactor {
  const base = { key: 'liquidity', label: 'Liquidity Pool', maxPoints: 30 } as const;
  const pct = lp.lockedPct;

  if (lp.status === 'unknown') {
    return { ...base, status: 'unknown', points: 8, reasoning: 'CAUTION: LP lock status could not be verified. Treat liquidity as removable until proven otherwise.' };
  }
  if (lp.status === 'unlocked') {
    return {
      ...base,
      status: 'fail',
      points: 0,
      reasoning: `WARNING: Liquidity is NOT locked${pct ? ` (only ${pct}% secured)` : ''}. The deployer can pull the pool at any time, which is the classic rug pull.`,
    };
  }
  const verb = lp.status === 'burned' ? 'burned' : 'locked';
  if (pct === null || pct >= 90) {
    return { ...base, status: 'pass', points: 30, reasoning: `OK: ${pct ?? 'All'}${pct !== null ? '%' : ''} of LP tokens are ${verb}. Liquidity cannot be pulled by the team.` };
  }
  return {
    ...base,
    status: 'warn',
    points: Math.round(30 * (pct / 100) * 0.7),
    reasoning: `CAUTION: Only ${pct}% of LP tokens are ${verb}. The remaining ${100 - pct}% can still be withdrawn, which would crash the price.`,
  };
}

function mintFactor(mint: SafetyFacts['mintAuthority'], freeze: SafetyFacts['freezeAuthority']): SafetyFactor {
  const base = { key: 'mintAuthority', label: 'Mint Authority', maxPoints: 25 } as const;
  const freezeActive = freeze === 'active';
  const freezeNote = freezeActive ? ' Freeze authority is also ACTIVE: the dev can freeze holder wallets so they cannot sell (honeypot risk).' : '';

  if (mint === 'active') {
    return {
      ...base,
      status: 'fail',
      points: 0,
      reasoning: `WARNING: Mint authority is not renounced. The developer can mint unlimited new supply and dump it on holders.${freezeNote}`,
    };
  }
  if (mint === 'unknown') {
    return { ...base, status: 'unknown', points: freezeActive ? 0 : 8, reasoning: `CAUTION: Mint authority could not be verified.${freezeNote}` };
  }
  if (freezeActive) {
    return { ...base, status: 'warn', points: 12, reasoning: `CAUTION: Mint authority is renounced, but${freezeNote.replace(' Freeze', ' freeze')}` };
  }
  return { ...base, status: 'pass', points: 25, reasoning: 'OK: Mint authority is renounced. Supply is fixed and cannot be inflated.' };
}

function holdersFactor(top10: number | null): SafetyFactor {
  const base = { key: 'holders', label: 'Top Holders', maxPoints: 25 } as const;
  if (top10 === null) {
    return { ...base, status: 'unknown', points: 8, reasoning: 'CAUTION: Holder distribution unavailable. Concentration risk cannot be ruled out.' };
  }
  if (top10 <= 20) {
    return { ...base, status: 'pass', points: 25, reasoning: `OK: Top 10 wallets hold ${top10}% of supply (≤20%). Distribution looks healthy.` };
  }
  if (top10 <= 35) {
    return {
      ...base,
      status: 'warn',
      points: 12,
      reasoning: `CAUTION: Top 10 wallets hold ${top10}% of supply (>20%). A few coordinated sellers could move the price sharply.`,
    };
  }
  return {
    ...base,
    status: 'fail',
    points: 0,
    reasoning: `WARNING: Top 10 wallets control ${top10}% of supply. That is extreme concentration and a strong sign of insider/dev bags ready to dump.`,
  };
}

function socialFactor(acct: SafetyFacts['projectAccount']): SafetyFactor {
  const base = { key: 'socialAccount', label: 'Project X Account', maxPoints: 20 } as const;
  if (!acct.handle) {
    return { ...base, status: 'fail', points: 0, reasoning: 'WARNING: No project X account is linked. Anonymous launches with no socials are rug-prone.' };
  }
  if (acct.ageDays === null) {
    return { ...base, status: 'unknown', points: 5, reasoning: `CAUTION: Could not verify the age of @${acct.handle}.` };
  }
  const verifiedBonus = acct.verified ? 3 : 0;
  const verifiedNote = acct.verified ? ' Account is verified.' : '';
  const days = acct.ageDays === 1 ? '1 day' : `${acct.ageDays} days`;

  if (acct.ageDays < 7) {
    return {
      ...base,
      status: 'fail',
      points: 2 + verifiedBonus,
      reasoning: `WARNING: Project account @${acct.handle} is only ${days} old. Brand-new accounts are typical of pump-and-dump launches.${verifiedNote}`,
    };
  }
  if (acct.ageDays < 30) {
    return { ...base, status: 'warn', points: 10 + verifiedBonus, reasoning: `CAUTION: @${acct.handle} is ${days} old. Too young to have much track record.${verifiedNote}` };
  }
  return { ...base, status: 'pass', points: Math.min(20, 17 + verifiedBonus), reasoning: `OK: @${acct.handle} has been active for ${days}.${verifiedNote}` };
}

function trapsFactor(traps: SafetyFacts['traps']): SafetyFactor {
  const base = { key: 'traps', label: 'Contract traps', maxPoints: 20 } as const;
  if (!traps) return { ...base, status: 'unknown', points: 6, reasoning: 'CAUTION: Sell restrictions and taxes could not be checked.' };

  if (traps.honeypot || traps.cannotSellAll) {
    return {
      ...base,
      status: 'fail',
      points: 0,
      reasoning: traps.honeypot
        ? 'WARNING: HONEYPOT. You can buy this token but the contract blocks selling.'
        : "WARNING: Holders can't sell their whole balance. The contract traps part of every position.",
    };
  }
  const maxTax = Math.max(traps.buyTax ?? 0, traps.sellTax ?? 0);
  const taxText = traps.buyTax !== null || traps.sellTax !== null ? `Buy tax ${traps.buyTax ?? '?'}%, sell tax ${traps.sellTax ?? '?'}%.` : '';
  if (maxTax > 10) return { ...base, status: 'fail', points: 0, reasoning: `WARNING: ${taxText} Taxes this high eat most of any profit.` };

  const issues = [...traps.ownerPowers.map((p) => `the owner can ${p}`), ...traps.dangers];
  if (issues.length || maxTax > 5) {
    return {
      ...base,
      status: 'warn',
      points: issues.length ? 6 : 12,
      reasoning: `CAUTION: ${[maxTax > 5 ? taxText : '', issues.length ? `Contract risks: ${issues.join('; ')}.` : ''].filter(Boolean).join(' ')}`,
    };
  }
  return { ...base, status: 'pass', points: 20, reasoning: `OK: No honeypot or sell blocks found.${taxText ? ` ${taxText}` : ''}` };
}

/** Score ceiling when the contract blocks or heavily taxes selling. */
export const TRAP_CAP = 20;

export const isTrapped = (factors: { key: string; status: string }[]) => factors.some((f) => f.key === 'traps' && f.status === 'fail');

export function scoreSafety(facts: SafetyFacts, source: 'live' | 'mock'): SafetyReport {
  const onChainSrc = facts.evidence?.onChain;
  const withSource = (f: SafetyFactor, src: SafetyFactor['source']): SafetyFactor => (src && f.status !== 'unknown' ? { ...f, source: src } : f);
  const factors = [
    withSource(liquidityFactor(facts.lp), onChainSrc),
    withSource(mintFactor(facts.mintAuthority, facts.freezeAuthority), onChainSrc),
    withSource(holdersFactor(facts.top10HolderPct), onChainSrc),
    withSource(socialFactor(facts.projectAccount), facts.evidence?.projectAccount),
    withSource(trapsFactor(facts.traps), onChainSrc),
  ];

  const max = factors.reduce((sum, f) => sum + f.maxPoints, 0);
  const raw = Math.max(0, Math.min(100, Math.round((100 * factors.reduce((sum, f) => sum + f.points, 0)) / max)));
  // A token you can't sell (or that taxes most of a sale) is high risk whatever else looks fine.
  const score = isTrapped(factors) ? Math.min(raw, TRAP_CAP) : raw;
  const grade = gradeFor(score);
  const fails = factors.filter((f) => f.status === 'fail').length;
  const unknownCount = factors.filter((f) => f.status === 'unknown').length;

  const headline = isTrapped(factors)
    ? 'HIGH RISK: the contract blocks or heavily taxes selling. Do not buy.'
    : grade === 'green'
      ? 'LOWER RISK: core contract safeguards are in place.'
      : grade === 'yellow'
        ? `MODERATE RISK: ${fails ? `${fails} critical flag${fails > 1 ? 's' : ''}` : 'some safeguards missing'}. Size positions carefully.`
        : `HIGH RISK: ${fails} critical flag${fails === 1 ? '' : 's'}. Strong rug-pull indicators.`;

  return { score, grade, headline, factors, facts, unknownCount, source, checkedAt: new Date().toISOString() };
}
