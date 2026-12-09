import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressesInPost, addressesInUrl } from '../server/telegram/extract.js';

const MINT = 'FP8QdvSoPCZcS5a4qgdhWdKjy9icWoEV2HtpFNjmpump';
const PAIR = 'AKQyQgEifBBhQmANuKzrRuRGoKSkKBv8NVdccc87FrR8';

test('bare address in text', () => {
  assert.deepEqual(addressesInPost({ text: `🚀 NEW CALL\nCA: ${MINT}\nape now` }), [{ address: MINT, via: 'text' }]);
});
test('pump.fun and dexscreener links in text', () => {
  const r = addressesInPost({ text: `chart https://dexscreener.com/solana/${PAIR.toLowerCase()} buy https://pump.fun/coin/${MINT}` });
  assert.deepEqual(r, [{ address: MINT, via: 'link' }]); // lower-cased pair is not a valid key shape
});
test('dexscreener pair link (case kept) and hidden link entity', () => {
  const r = addressesInPost({ text: 'Chart here', linkUrls: [`https://dexscreener.com/solana/${PAIR}`] });
  assert.deepEqual(r, [{ address: PAIR, via: 'link' }]);
});
test('trading-bot button with prefixed start parameter', () => {
  const r = addressesInPost({ text: 'Buy with one click', buttonUrls: [`https://t.me/some_trading_bot?start=r-ref123_${MINT}`] });
  assert.deepEqual(r, [{ address: MINT, via: 'button' }]);
});
test('same address in text and button counted once, as text', () => {
  const r = addressesInPost({ text: MINT, buttonUrls: [`https://photon-sol.tinyastro.io/en/lp/${MINT}`] });
  assert.deepEqual(r, [{ address: MINT, via: 'text' }]);
});
test('ignores SOL, USDC, programs, words and transaction signatures', () => {
  const sig = '5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLcp4dqvdQAAgwdCqhKZLgzYTt8NQ9tc6XqKZFx3Sb9j';
  const r = addressesInPost({ text: `So11111111111111111111111111111111111111112 EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v tx ${sig} supercalifragilisticexpialidociousword` });
  assert.deepEqual(r, []);
});
test('url-encoded addresses are decoded', () => {
  assert.deepEqual(addressesInUrl(`https://x.example/?q=${encodeURIComponent(`ca:${MINT}`)}`), [MINT]);
});

test('isPubkey accepts real keys and rejects address-shaped text', async () => {
  const { isPubkey } = await import('../server/telegram/extract.js');
  assert.equal(isPubkey('9aqmJjCnnMQv42TXLk921ceUkN35nea2QP969n1caqjj'), true);
  assert.equal(isPubkey('So11111111111111111111111111111111111111112'), true);
  assert.equal(isPubkey('11111111111111111111111111111111'), true);
  assert.equal(isPubkey('zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'), false);
  assert.equal(isPubkey('9aqmJjCnnMQv42TXLk921ceUkN35nea2QP969n1caq'), false);
});
