import { test } from 'node:test';
import assert from 'node:assert/strict';
import { channelCards, loadChannels, tgLabel } from '../server/telegram/listener.js';

test('tgLabel maps C1-C11 to TG1-TG11 and F1-F8 to TG12-TG19', () => {
  assert.equal(tgLabel('C1'), 'TG1');
  assert.equal(tgLabel('C11'), 'TG11');
  assert.equal(tgLabel('F1'), 'TG12');
  assert.equal(tgLabel('F8'), 'TG19');
  assert.equal(tgLabel('X'), 'TG?');
});

test('hidden names: every shipped channel gets a unique TG label and no @name or link', () => {
  const cards = channelCards(loadChannels(), false);
  assert.ok(cards.length > 0);
  for (const c of cards) {
    assert.match(c.channel, /^TG\d+$/);
    assert.equal(c.url, null);
  }
  assert.equal(new Set(cards.map((c) => c.channel)).size, cards.length);
});
