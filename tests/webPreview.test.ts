import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePreview, parseEmbedGone, parseViews, decodeEntities } from '../server/telegram/webPreview.ts';
import { addressesInPost } from '../server/telegram/extract.ts';

const MINT = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';
const post = (id: number, body: string, extra = '') => `<div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message" data-post="demochan/${id}">
<div class="tgme_widget_message_text js-message_text" dir="auto">${body}</div>${extra}
<span class="tgme_widget_message_views">1.2K</span><a class="tgme_widget_message_date" href="https://t.me/demochan/${id}"><time datetime="2026-12-18T06:00:0${id % 10}+00:00" class="time">06:00</time></a></div></div>`;

test('parsePreview reads id, time, views, text, links and buttons', () => {
  const html = `<html>${post(12, `New &#036;CAT<br/>CA: <code>${MINT}</code> <a href="https://pump.fun/coin/${MINT}">chart</a>`, `<a class="tgme_widget_message_inline_button url_button" href="https://dexscreener.com/solana/${MINT}">DS</a>`)}${post(11, 'gm &amp; <b>hi</b>')}</html>`;
  const ps = parsePreview(html, 'DemoChan');
  assert.deepEqual(ps.map((p) => p.id), [11, 12]);
  assert.equal(ps[0].parts.text, 'gm & hi');
  assert.equal(ps[1].parts.text.split('\n')[0], 'New $CAT');
  assert.equal(ps[1].views, 1200);
  assert.equal(ps[1].date, Date.parse('2026-12-18T06:00:02Z'));
  assert.deepEqual(ps[1].parts.linkUrls, [`https://pump.fun/coin/${MINT}`]);
  assert.deepEqual(ps[1].parts.buttonUrls, [`https://dexscreener.com/solana/${MINT}`]);
  assert.ok(addressesInPost(ps[1].parts).some((a) => a.address === MINT));
});

test('parsePreview ignores posts forwarded into the page from other channels', () => {
  assert.equal(parsePreview(post(5, 'x').replace('demochan/5', 'other/5'), 'demochan').length, 0);
});

test('embed page: deleted vs present vs unclear', () => {
  assert.equal(parseEmbedGone('<div class="tgme_widget_message_error" dir="auto">Post not found</div>'), true);
  assert.equal(parseEmbedGone(post(3, 'x')), false);
  assert.equal(parseEmbedGone('<html>rate limited</html>'), null);
});

test('views and entities', () => {
  assert.equal(parseViews('987'), 987);
  assert.equal(parseViews('3.4M'), 3_400_000);
  assert.equal(parseViews(undefined), null);
  assert.equal(decodeEntities('&lt;a&gt; &#x24;X &quot;'), '<a> $X "');
  assert.equal(decodeEntities('$&lrm;GEM'), '$GEM');
});
