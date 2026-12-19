/**
 * Study III guard (until the 26 Dec 2026 analysis): the Telegram research rows keep the exact fields
 * they had when the study started. A new field here changes the research data format.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../server/telegram/listener.ts', import.meta.url), 'utf8');
const keysOf = (ev: string) => {
  const m = new RegExp(`record\\?\\.\\(\\{ ev: '${ev}', ([^\\n]*?) \\}\\);`).exec(src);
  assert.ok(m, `no ${ev} row writer found`);
  return m![1].split(/,\s*(?![^(]*\))/).map((p) => p.split(':')[0].trim());
};

test('telegram call rows keep the Study III fields', () => {
  assert.deepEqual(keysOf('call'), ['t', 'ch', 'postId', 'address', 'mint', 'risk', 'sig', 'info', 'views', 'text']);
});
test('telegram repost and deleted rows keep the Study III fields', () => {
  assert.deepEqual(keysOf('repost'), ['t', 'ch', 'postId', 'mint', 'firstPostId', 'views']);
  assert.deepEqual(keysOf('deleted'), ['t', 'ch', 'postId', 'mint', 'postedAt']);
});
