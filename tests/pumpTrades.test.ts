import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeTradeEvent, tradesInLogs, base58, CoinWallets, BotTracker, type TradeEvent } from '../server/research/pumpTrades.js';

// A real pump.fun TradeEvent captured from the public websocket on 18 Dec 2026.
const SAMPLE =
  'vdt/007mYe7WQjRpIz1AmPcL4TlfJUajpw3jjRYQa7OjKVNQCxAOMZBaVgAAAAAAvSUqmO4ZAAABootf0mq0eaapzGy/awsj62GIWjceASCsqRO+7z0TinhVpyRrAAAAAMUWFQ4AAAAAD91XJ9nFAwDWqqgCAAAAAA9FRdtHxwIA6JMUH7GOnxV02BDheOGeMGBOMXWqLkoy38hgByfRBwkAAAAAAAAAAAAAAAAAAAAAABVMMK3jRXPxa1A6Fn5DhysmRzUMRFZBAsT47PHwNdYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAGJ1eQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJBaVgAAAAAAxRYVDgAAAADWqqgCAAAAAAAAAAAAAAAAAAAAAAAAAAC2yjYAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';

test('decodes a real TradeEvent', () => {
  const ev = decodeTradeEvent(SAMPLE)!;
  assert.equal(ev.mint, 'FRNoMEj2LzGutqHwRci1mnPN412TQreuXM19J3qjjS7a');
  assert.equal(ev.user, 'BwWK17cbHxwWBKZkUYvzxLcNQ1YVyaFezduWbtm2de6s');
  assert.equal(ev.isBuy, true);
  assert.equal(ev.sol, 0.00565928);
  assert.equal(ev.ts, 1797564245);
  // The trade's average price agrees with the curve's post-trade price (within 20%: the price moves during the trade).
  const tradePrice = ev.sol / ev.tokens;
  const curvePrice = ev.vSol / ev.vTok;
  assert.ok(Math.abs(tradePrice / curvePrice - 1) < 0.2);
});

test('ignores other program data and plain logs', () => {
  assert.equal(decodeTradeEvent(Buffer.from('not an event at all, not at all').toString('base64')), null);
  assert.deepEqual(tradesInLogs(['Program log: Instruction: Buy', `Program data: ${SAMPLE}`, 'Program data: AAAA']).length, 1);
});

test('base58 keeps leading zero bytes as 1s', () => {
  assert.equal(base58(new Uint8Array([0, 0, 1])), '112');
});

const ev = (user: string, sol: number, isBuy = true): TradeEvent => ({ mint: 'M', sol, tokens: 1, isBuy, user, ts: 0, vSol: 30, vTok: 1e9, rSol: 0 });

test('wallet summary: buyers, top-3 share, snipers, creator selling', () => {
  const w = new CoinWallets('DEV');
  w.add(ev('DEV', 1), 100); // creator's launch buy, not a sniper
  w.add(ev('A', 4), 101); // sniper (within 2 slots)
  w.add(ev('B', 2), 102); // sniper
  w.add(ev('C', 1), 110);
  w.add(ev('D', 1), 111);
  w.add(ev('A', 1), 112);
  w.add(ev('DEV', 0.5, false), 120);
  const s = w.summary(() => false, new Set(['C']));
  assert.equal(s.ub, 5);
  assert.equal(s.us, 1);
  assert.equal(s.bSol, 10);
  assert.equal(s.top3, 0.8); // A 5 + B 2 + DEV 1 (tie with C/D) = 8 of 10
  assert.equal(s.snipe, 2);
  assert.equal(s.snipeSol, 6);
  assert.equal(s.devSold, 0.5);
  assert.equal(s.smart, 1);
});

test('bot tracker flags wallets buying many coins within the hour and forgets old buys', () => {
  const b = new BotTracker(3, 1000);
  for (const m of ['a', 'b', 'c']) b.buy('W', m, 0);
  assert.equal(b.isBot('W'), true);
  b.sweep(2000);
  assert.equal(b.isBot('W'), false);
  assert.equal(b.size(), 0);
});

import { servedPrunable } from '../server/research/store.js';

test('retention deletes only old day files that were downloaded in full at their current size', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');
  const files = [
    { name: 'pumpfun-2026-12-16.ndjson', size: 100 }, // old, served at this size -> delete
    { name: 'trades-2026-12-16.ndjson', size: 200 }, // old, served smaller (still growing then) -> keep
    { name: 'x-2026-12-15.ndjson', size: 50 }, // old, never served -> keep
    { name: 'pumpfun-2026-12-19.ndjson', size: 70 }, // too recent -> keep
    { name: 'status.json', size: 10 }, // not a day file -> keep
  ];
  const served = { 'pumpfun-2026-12-16.ndjson': 100, 'trades-2026-12-16.ndjson': 150, 'pumpfun-2026-12-19.ndjson': 70, 'status.json': 10 };
  assert.deepEqual(servedPrunable(files, served, 2, now), ['pumpfun-2026-12-16.ndjson']);
  assert.deepEqual(servedPrunable(files, served, 0, now), []);
});

test('board trade buffer is off by default: nothing stored, window() is null; on keeps the last 5 minutes', () => {
  CoinWallets.keepRecent = false;
  const off = new CoinWallets('DEV');
  off.add(ev('A', 1), 100, 1_000);
  assert.equal(off.window(1_000), null);
  CoinWallets.keepRecent = true;
  try {
    const on = new CoinWallets('DEV');
    on.add(ev('A', 2), 100, 0);
    on.add(ev('B', 1), 101, 6 * 60_000);
    assert.deepEqual(on.window(6 * 60_000), { volSol: 1, buys: 1, sells: 0 });
  } finally {
    CoinWallets.keepRecent = false;
  }
});
