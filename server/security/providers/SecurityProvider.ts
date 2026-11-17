import type { SafetyFacts, Token } from '../../../shared/types.js';

/** The fields a safety lookup needs (a Token, or a launch once its contract address is known). */
export type SafetyTarget = Pick<Token, 'id' | 'chain' | 'address' | 'projectHandle'> & {
  /** Wallets to leave out of holder concentration (e.g. a pump.fun bonding curve). */
  excludeHolders?: string[];
};

/** Collects raw safety facts for a token; scoring happens separately in safetyScorer. */
export interface SecurityProvider {
  readonly mode: 'live' | 'mock';
  getFacts(token: SafetyTarget): Promise<SafetyFacts>;
}
