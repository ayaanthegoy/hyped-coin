/**
 * Live security provider.
 *
 *   EVM (Ethereum, Base) → GoPlus Security token_security API
 *   Solana               → RugCheck token report API
 *   Project X account    → X API v2 user lookup (only if a bearer token is set)
 *
 * Third-party APIs change; every field is read defensively and anything we
 * can't verify is reported as `unknown` (the scorer penalises unknowns
 * rather than trusting them).
 */
import type { ContractTraps, LpStatus, MintAuthorityStatus, SafetyFacts } from '../../../shared/types.js';
import { fetchJson, RateLimiter } from '../../lib/http.js';
import { createLogger } from '../../lib/logger.js';
import type { XApiClient } from '../../ingestion/xApiClient.js';
import type { SafetyTarget, SecurityProvider } from './SecurityProvider.js';

const log = createLogger('security');

const EVM_CHAIN_IDS = { ethereum: '1', base: '8453' } as const;
const BURN_ADDRESSES = new Set(['0x0000000000000000000000000000000000000000', '0x000000000000000000000000000000000000dead']);

// ── GoPlus (EVM) ─────────────────────────────────────────────

interface GoPlusHolder {
  address: string;
  percent: string; // fraction, e.g. "0.0421" = 4.21%
  is_locked?: number;
  is_contract?: number;
}

interface GoPlusResult {
  buy_tax?: string;
  sell_tax?: string;
  is_honeypot?: string;
  cannot_sell_all?: string;
  hidden_owner?: string;
  can_take_back_ownership?: string;
  transfer_pausable?: string;
  is_blacklisted?: string;
  slippage_modifiable?: string;
  owner_change_balance?: string;
  selfdestruct?: string;
  is_mintable?: string;
  owner_address?: string;
  holders?: GoPlusHolder[];
  lp_holders?: GoPlusHolder[];
  dex?: { pair?: string }[];
}

// ── RugCheck (Solana) ────────────────────────────────────────

interface RugCheckReport {
  mintAuthority?: string | null;
  freezeAuthority?: string | null;
  topHolders?: { address: string; owner?: string; pct: number }[];
  markets?: { pubkey?: string; lp?: { lpLockedPct?: number } }[];
  knownAccounts?: Record<string, { type?: string }>;
  risks?: { name?: string; level?: string; description?: string }[];
}

const flag = (v: string | undefined): boolean | null => (v === undefined || v === '' ? null : v === '1');
const pct = (v: string | undefined): number | null => (v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Math.round(Number(v) * 1000) / 10);

/** GoPlus contract switches that only matter while someone still owns the contract. */
function goplusTraps(r: GoPlusResult, ownerRenounced: boolean): ContractTraps {
  const powers: [string | undefined, string][] = [
    [r.transfer_pausable, 'pause all trading'],
    [r.is_blacklisted, 'block (blacklist) wallets from selling'],
    [r.slippage_modifiable, 'change the buy/sell tax at any time'],
    [r.owner_change_balance, 'change holder balances'],
  ];
  const dangers: string[] = [];
  if (flag(r.hidden_owner)) dangers.push('has a hidden owner');
  if (flag(r.can_take_back_ownership)) dangers.push('ownership can be taken back after "renouncing"');
  if (flag(r.selfdestruct)) dangers.push('contract can self-destruct');
  return {
    honeypot: flag(r.is_honeypot),
    cannotSellAll: flag(r.cannot_sell_all),
    buyTax: pct(r.buy_tax),
    sellTax: pct(r.sell_tax),
    ownerPowers: ownerRenounced && !flag(r.can_take_back_ownership) ? [] : powers.filter(([v]) => flag(v)).map(([, t]) => t),
    dangers,
  };
}

/** RugCheck "danger" risks not already covered by the LP / mint / holder factors. */
function rugcheckTraps(r: RugCheckReport): ContractTraps {
  const covered = /mint|freeze|holder|ownership|liquidity|lp /i;
  return {
    honeypot: null,
    cannotSellAll: null,
    buyTax: null,
    sellTax: null,
    ownerPowers: [],
    dangers: (r.risks ?? []).filter((x) => x.level === 'danger' && x.name && !covered.test(x.name)).map((x) => x.name!.toLowerCase()),
  };
}

const authority = (value: string | null | undefined): MintAuthorityStatus =>
  value === undefined ? 'unknown' : value === null || value === '' ? 'renounced' : 'active';

export class LiveSecurityProvider implements SecurityProvider {
  readonly mode = 'live' as const;
  private readonly goplusLimiter = new RateLimiter(2_100); // free tier ≈ 30 req/min
  private readonly rugcheckLimiter = new RateLimiter(1_000);

  constructor(
    private readonly xClient: XApiClient | null,
    private readonly goplusApiKey: string,
  ) {}

  async getFacts(token: SafetyTarget): Promise<SafetyFacts> {
    const [onChain, projectAccount] = await Promise.all([
      (token.chain === 'solana' ? this.solanaFacts(token.address, token.excludeHolders) : this.evmFacts(token.chain, token.address)).catch((err) => {
        log.warn(`on-chain lookup failed for ${token.id}: ${(err as Error).message}`);
        return null;
      }),
      this.projectAccountFacts(token.projectHandle),
    ]);

    return {
      lp: onChain?.lp ?? { status: 'unknown', lockedPct: null },
      mintAuthority: onChain?.mintAuthority ?? 'unknown',
      freezeAuthority: onChain?.freezeAuthority,
      top10HolderPct: onChain?.top10HolderPct ?? null,
      projectAccount,
      traps: onChain?.traps,
      evidence: {
        onChain: onChain
          ? token.chain === 'solana'
            ? { label: 'RugCheck report', url: `https://rugcheck.xyz/tokens/${token.address}` }
            : { label: 'GoPlus security report', url: `https://gopluslabs.io/token-security/${EVM_CHAIN_IDS[token.chain as 'ethereum' | 'base']}/${token.address}` }
          : undefined,
        projectAccount: projectAccount.handle ? { label: `@${projectAccount.handle} on X`, url: `https://x.com/${projectAccount.handle}` } : undefined,
      },
    };
  }

  private async evmFacts(chain: 'ethereum' | 'base', address: string): Promise<Omit<SafetyFacts, 'projectAccount'>> {
    const url = `https://api.gopluslabs.io/api/v1/token_security/${EVM_CHAIN_IDS[chain]}?contract_addresses=${address}`;
    const res = await fetchJson<{ result?: Record<string, GoPlusResult> }>(url, {
      limiter: this.goplusLimiter,
      headers: this.goplusApiKey ? { authorization: this.goplusApiKey } : undefined,
    });
    const r = res.result?.[address.toLowerCase()];
    if (!r) throw new Error('token not indexed by GoPlus yet');

    // Mint: a mint function only matters if someone still owns the contract.
    const ownerRenounced = !r.owner_address || BURN_ADDRESSES.has(r.owner_address.toLowerCase());
    const mintAuthority: MintAuthorityStatus =
      r.is_mintable === undefined ? 'unknown' : r.is_mintable === '0' || ownerRenounced ? 'renounced' : 'active';

    // LP: share of LP tokens that are locked or sent to a burn address.
    let lp: SafetyFacts['lp'] = { status: 'unknown', lockedPct: null };
    if (r.lp_holders?.length) {
      let burned = 0;
      let locked = 0;
      for (const h of r.lp_holders) {
        const pct = Number(h.percent) * 100;
        if (BURN_ADDRESSES.has(h.address.toLowerCase())) burned += pct;
        else if (h.is_locked === 1) locked += pct;
      }
      const total = Math.min(100, burned + locked);
      const status: LpStatus = total < 50 ? 'unlocked' : burned >= locked ? 'burned' : 'locked';
      lp = { status, lockedPct: Math.round(total) };
    }

    // Holders: exclude the LP pair, burn addresses and locked (vesting) wallets.
    const pairs = new Set((r.dex ?? []).map((d) => d.pair?.toLowerCase()).filter(Boolean));
    const top10HolderPct = r.holders?.length
      ? Math.round(
          r.holders
            .filter((h) => !pairs.has(h.address.toLowerCase()) && !BURN_ADDRESSES.has(h.address.toLowerCase()) && h.is_locked !== 1)
            .map((h) => Number(h.percent) * 100)
            .sort((a, b) => b - a)
            .slice(0, 10)
            .reduce((a, b) => a + b, 0),
        )
      : null;

    return { lp, mintAuthority, top10HolderPct, traps: goplusTraps(r, ownerRenounced) };
  }

  private async solanaFacts(mint: string, excludeHolders: string[] = []): Promise<Omit<SafetyFacts, 'projectAccount'>> {
    const r = await fetchJson<RugCheckReport>(`https://api.rugcheck.xyz/v1/tokens/${mint}/report`, {
      limiter: this.rugcheckLimiter,
    });

    const lockedPcts = (r.markets ?? []).map((m) => m.lp?.lpLockedPct).filter((n): n is number => typeof n === 'number');
    const lockedPct = lockedPcts.length ? Math.max(...lockedPcts) : null;
    const lp: SafetyFacts['lp'] =
      lockedPct === null ? { status: 'unknown', lockedPct: null } : { status: lockedPct >= 50 ? 'locked' : 'unlocked', lockedPct: Math.round(lockedPct) };

    // Exclude AMM pool vaults from holder concentration.
    const amm = new Set(
      Object.entries(r.knownAccounts ?? {})
        .filter(([, v]) => v.type === 'AMM')
        .map(([k]) => k),
    );
    const marketKeys = new Set([...(r.markets ?? []).map((m) => m.pubkey).filter(Boolean), ...excludeHolders]);
    const holders = (r.topHolders ?? []).filter(
      (h) => !amm.has(h.address) && !amm.has(h.owner ?? '') && !marketKeys.has(h.owner) && !marketKeys.has(h.address),
    );
    const top10HolderPct = r.topHolders ? Math.round(holders.slice(0, 10).reduce((sum, h) => sum + h.pct, 0)) : null;

    return {
      lp,
      mintAuthority: authority(r.mintAuthority),
      freezeAuthority: authority(r.freezeAuthority),
      top10HolderPct,
      traps: rugcheckTraps(r),
    };
  }

  private async projectAccountFacts(handle: string | null): Promise<SafetyFacts['projectAccount']> {
    const empty = { handle, ageDays: null, verified: false, followers: null };
    if (!handle || !this.xClient) return empty;
    try {
      const user = await this.xClient.getUser(handle);
      if (!user) return empty;
      return {
        handle,
        ageDays: user.createdAt ? Math.floor((Date.now() - Date.parse(user.createdAt)) / 86_400_000) : null,
        verified: user.verified,
        followers: user.followers,
      };
    } catch (err) {
      log.warn(`X lookup for @${handle} failed: ${(err as Error).message}`);
      return empty;
    }
  }
}
