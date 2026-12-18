import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveProgress } from '../server/research/pumpfunCohort.ts';

const V0 = 1_073_000_000_000_000;
test('live curve progress from the latest trade', () => {
  // Half the 793.1M curve tokens sold → 50%.
  const c = { vTok0: V0, mayhem: false };
  assert.equal(Math.round(liveProgress(c, { t: 2, vTokRaw: V0 - 396_550_000_000_000 })!), 50);
  // On-chain read newer than the trade wins.
  assert.equal(liveProgress({ ...c, progressAt: 5 }, { t: 2, vTokRaw: V0 - 1 }), null);
  // Custom curve before its on-chain read: unknown, not guessed.
  assert.equal(liveProgress({ vTok0: 900_000_000_000_000, mayhem: false }, { t: 2, vTokRaw: 800_000_000_000_000 }), null);
  // Mayhem coins with standard starting reserves work before the read; odd ones wait for their own offset.
  assert.equal(Math.round(liveProgress({ vTok0: V0, mayhem: true }, { t: 2, vTokRaw: V0 - 396_550_000_000_000 })!), 50);
  assert.equal(liveProgress({ vTok0: 2e15, mayhem: true }, { t: 2, vTokRaw: 1.5e15 }), null);
  assert.equal(liveProgress({ vTok0: 2e15, tokOffset: 1e15, mayhem: true }, { t: 2, vTokRaw: 1.5e15 }), 50);
});

import { liveMcSol } from '../server/research/pumpfunCohort.ts';
test('live market cap scales by the real supply (mayhem coins)', () => {
  assert.equal(liveMcSol({}, { mcSol: 30 }), 30);
  assert.equal(liveMcSol({}, null), null);
  assert.equal(liveMcSol({ supplyRaw: 2e15 }, { mcSol: 30 }), 60);
});
