/** Phase 1 display fixes: each test reproduces a bug seen on the live site on 19 Dec 2026. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pumpfunSubtitle } from '../web/src/lib/display';

test('1. graduated coins do not say "Trading on the bonding curve"', () => {
  assert.equal(pumpfunSubtitle('graduated'), 'Trading on PumpSwap');
  assert.equal(pumpfunSubtitle('graduating'), 'About to list on PumpSwap');
  assert.equal(pumpfunSubtitle('live'), 'Trading on the bonding curve');
});
