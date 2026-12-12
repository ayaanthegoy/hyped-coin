import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withDeadline } from '../server/research/pumpfunCohort.js';

test('withDeadline rejects a job that never settles', async () => {
  const never = new Promise<void>(() => {});
  await assert.rejects(withDeadline(never, 50), /deadline/);
});

test('withDeadline passes through a job that finishes in time', async () => {
  assert.equal(await withDeadline(Promise.resolve(7), 1_000), 7);
});
