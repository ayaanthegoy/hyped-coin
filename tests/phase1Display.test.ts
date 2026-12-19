/** Phase 1 display fixes: each test reproduces a bug seen on the live site on 19 Dec 2026. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pumpfunSubtitle } from '../web/src/lib/display';

test('1. graduated coins do not say "Trading on the bonding curve"', () => {
  assert.equal(pumpfunSubtitle('graduated'), 'Trading on PumpSwap');
  assert.equal(pumpfunSubtitle('graduating'), 'About to list on PumpSwap');
  assert.equal(pumpfunSubtitle('live'), 'Trading on the bonding curve');
});

import { expectedStandardMcSol, mcMatchesCurve } from '../shared/curve';

test('2. curve maths: launch about 28 SOL, completion about 411 SOL', () => {
  assert.ok(Math.abs(expectedStandardMcSol(0) - 27.96) < 0.1);
  assert.ok(Math.abs(expectedStandardMcSol(100) - 410.9) < 1);
});
test('2. impossible market caps are caught (real rows, 18 Dec)', () => {
  assert.equal(mcMatchesCurve(0.1277, 77.3), false); // mayhem coin: $7 at 77% curve
  assert.equal(mcMatchesCurve(1208.9, 0), false); // other launchpad: $70k at 0%
  assert.equal(mcMatchesCurve(expectedStandardMcSol(50) * 1.4, 50), true); // ordinary coin
  assert.equal(mcMatchesCurve(null, 50), true); // unknown is not "inconsistent"
});
