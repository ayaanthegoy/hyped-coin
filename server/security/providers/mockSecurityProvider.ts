/** Mock security provider: derives facts from the simulated token's risk profile. */
import type { SafetyFacts } from '../../../shared/types.js';
import { mockSafetyFacts, type MockUniverse } from '../../mock/universe.js';
import type { SafetyTarget, SecurityProvider } from './SecurityProvider.js';

export class MockSecurityProvider implements SecurityProvider {
  readonly mode = 'mock' as const;

  constructor(private readonly universe: MockUniverse) {}

  async getFacts(token: SafetyTarget): Promise<SafetyFacts> {
    return mockSafetyFacts(this.universe.get(token.address), token.address);
  }
}
