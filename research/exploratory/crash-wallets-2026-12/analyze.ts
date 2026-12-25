/**
 * EXPLORATORY crash-wallet analysis (rules: RULES.md). No fetching.
 *   --mode design : Part 1 (days 1-4 crash sellers) + Part 2 selection on days 1-4; writes choice.json (refuses if it exists)
 *   --mode test   : the committed choice, once, on days 5-8 (previously seen, not a clean test)
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCoins, balancesAt, sellerOf, CACHE, PT_CACHE, type Coin, type CTx } from './fetch.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CANDS = ['top1', 'top5', 'creator', 'firstMin'] as const;
type Cand = (typeof CANDS)[number];
const CUTS = [0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5];
const MODEL = 'old-TP100-SL60';
const mode = process.argv[process.argv.indexOf('--mode') + 1];

const readJ = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
const pct = (x: number | null) => (x === null ? '–' : `${(x * 100).toFixed(1)}%`);
const order = (x: { slot: number; ti: number }) => x.slot * 1e5 + x.ti;

function wilson(k: number, n: number): [number, number] {
  if (!n) return [0, 0];
  const z = 1.96, p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), w = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(c - w) / d, (c + w) / d];
}
function lchoose(n: number, k: number) {
  let s = 0;
  for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i);
  return s;
}
/** Hypergeometric: N coins, K early crashes, n flagged at random. */
function hyper(N: number, K: number, n: number) {
  const pmf: number[] = [];
  for (let k = 0; k <= n; k++) pmf.push(k > K || n - k > N - K ? 0 : Math.exp(lchoose(K, k) + lchoose(N - K, n - k) - lchoose(N, n)));
  const cdf = (x: number) => pmf.slice(0, x + 1).reduce((a, b) => a + b, 0);
  let lo = 0, hi = n;
  while (cdf(lo) < 0.025) lo++;
  while (hi > 0 && cdf(hi - 1) >= 0.975) hi--;
  return { expected: (n * K) / N, range: [lo, hi] as [number, number], pAtLeast: (k: number) => 1 - cdf(k - 1) };
}

interface Row {
  coin: Coin;
  outcome: 'early' | 'winner' | 'neither';
  supply: number;
  createT: number;
  vals: Record<Cand, number>;
  approx: string[];
  gap: number; // share of supply not found in curve, pool or holders at S
  holders: Map<string, { bal: number; accounts: string[] }>;
  corrected: number;
  top1CreatorSigned: boolean; // the largest holder (not the creator) got tokens in a transaction the creator signed
}

function accHistory(acc: string): { txs: CTx[]; capped: boolean; to: number } | null {
  const f = path.join(CACHE, 'acc', `${acc}.json`);
  return existsSync(f) ? readJ(f) : null;
}

function buildRow(c: Coin): Row {
  const pre = readJ(path.join(CACHE, `${c.mint}.pre.json`));
  const txs: CTx[] = pre.txs;
  const create = txs.find((t) => t.create);
  if (!create) throw new Error(`no create tx for ${c.mint}`);
  const supply = create.ch.reduce((s, x) => s + x[3], 0);
  const approx: string[] = [];
  if (pre.capped) approx.push('creation-to-signal history capped at 10,000 transactions');
  const { acc, owners } = balancesAt(txs, c.S, [c.curve, c.pool]);
  // transfer check: top-5 holders' own token-account histories win where they differ
  let corrected = 0;
  for (const [owner, o] of [...owners].sort((a, b) => b[1].bal - a[1].bal).slice(0, 5)) {
    let bal = 0;
    for (const a of o.accounts) {
      const h = accHistory(a);
      if (!h) {
        approx.push(`no account history for a top-5 holder`);
        bal += acc.get(a)!.bal;
        continue;
      }
      if (h.capped) approx.push('a top-5 holder account history was capped');
      let b = acc.get(a)!.bal;
      for (const x of h.txs) if (x.bt <= c.S) for (const ch of x.ch) if (ch[1] === a) b = ch[3];
      bal += b;
    }
    if (bal !== o.bal) corrected++, (o.bal = bal);
    owners.set(owner, o);
  }
  const curveBal = [...acc.values()].filter((v) => v.owner === c.curve || v.owner === c.pool).reduce((s, v) => s + v.bal, 0);
  const held = [...owners.values()].reduce((s, o) => s + o.bal, 0);
  const sorted = [...owners.values()].map((o) => o.bal).sort((a, b) => b - a);
  const firstMin = txs.filter((t) => t.bt <= create.bt + 60).reduce((s, t) => s + t.ev.filter((e) => e[3] === 1).reduce((a, e) => a + e[1], 0), 0);
  const top1 = [...owners].sort((a, b) => b[1].bal - a[1].bal)[0]?.[0];
  const top1CreatorSigned = !!top1 && top1 !== c.creator && txs.some((t) => t.bt <= c.S && t.signer === c.creator && t.ch.some((x) => x[0] === top1 && x[3] > x[2]));
  const o = readJ(path.join(PT_CACHE, `${c.mint}.json`));
  const p = o.positions.find((p: any) => p.model === MODEL && p.speed === 2 && p.variant === 'filter');
  const why = p?.fills?.[0]?.why;
  return {
    coin: c,
    outcome: why === 'stop' ? 'early' : why === 'take-profit' ? 'winner' : 'neither',
    supply,
    createT: create.bt,
    vals: { top1: (sorted[0] ?? 0) / supply, top5: sorted.slice(0, 5).reduce((a, b) => a + b, 0) / supply, creator: (owners.get(c.creator!)?.bal ?? 0) / supply, firstMin: firstMin / supply },
    approx: [...new Set(approx)],
    gap: (supply - curveBal - held) / supply,
    holders: owners,
    corrected,
    top1CreatorSigned,
  };
}

function judge(rows: Row[], cand: Cand, cut: number) {
  const f = rows.filter((r) => r.vals[cand] >= cut);
  const u = rows.filter((r) => r.vals[cand] < cut);
  const early = (xs: Row[]) => xs.filter((r) => r.outcome === 'early').length;
  const win = (xs: Row[]) => xs.filter((r) => r.outcome === 'winner').length;
  const K = early(rows), N = rows.length, n = f.length, k = early(f);
  const h = hyper(N, K, n);
  return {
    rule: `${cand} >= ${cut * 100}%`, cand, cut, flagged: n, flaggedShare: n / N,
    flaggedRate: n ? k / n : null, flaggedCI: wilson(k, n), unflaggedRate: u.length ? early(u) / u.length : null, unflaggedCI: wilson(early(u), u.length),
    allRate: K / N, allCI: wilson(K, N), earlyCaught: k, earlyTotal: K, winnersFlagged: win(f), winnersTotal: win(rows),
    neitherFlagged: f.filter((r) => r.outcome === 'neither').length, neitherTotal: rows.filter((r) => r.outcome === 'neither').length,
    random: { expected: h.expected, range: h.range, pAtLeastAsMany: h.pAtLeast(k) },
  };
}
type Judged = ReturnType<typeof judge>;

function ruleTable(js: Judged[]) {
  const L = ['| Rule | Flagged | Early-crash rate, flagged (95% range) | Unflagged | All | Early crashes caught | Winners wrongly flagged | Random flagging: expected caught (95% range) | Chance random catches as many |', '|---|---|---|---|---|---|---|---|---|'];
  for (const j of js)
    L.push(`| ${j.rule} | ${j.flagged} (${pct(j.flaggedShare)}) | ${pct(j.flaggedRate)} (${pct(j.flaggedCI[0])}–${pct(j.flaggedCI[1])}) | ${pct(j.unflaggedRate)} (${pct(j.unflaggedCI[0])}–${pct(j.unflaggedCI[1])}) | ${pct(j.allRate)} (${pct(j.allCI[0])}–${pct(j.allCI[1])}) | ${j.earlyCaught} of ${j.earlyTotal} | ${j.winnersFlagged} of ${j.winnersTotal} | ${j.random.expected.toFixed(1)} (${j.random.range[0]}–${j.random.range[1]}) | ${j.random.pAtLeastAsMany.toFixed(3)} |`);
  return L;
}

function dataLines(rows: Row[]) {
  const ap = rows.filter((r) => r.approx.length);
  const gaps = rows.map((r) => Math.abs(r.gap)).sort((a, b) => a - b);
  return [
    `- ${rows.length} coins; outcomes: ${rows.filter((r) => r.outcome === 'early').length} early crash, ${rows.filter((r) => r.outcome === 'winner').length} reached +100% first, ${rows.filter((r) => r.outcome === 'neither').length} neither.`,
    `- Supply check (curve + pool + holders vs supply at the signal): median gap ${pct(gaps[Math.floor(gaps.length / 2)])}, largest ${pct(gaps[gaps.length - 1])}; ${rows.filter((r) => Math.abs(r.gap) > 0.001).length} coins with a gap over 0.1%.`,
    `- Top-5 balances changed by the token-account check: ${rows.reduce((s, r) => s + r.corrected, 0)} holder balances in ${rows.filter((r) => r.corrected).length} coins.`,
    `- Largest holder at the signal got its tokens in a transaction signed by the creator (a link shown on-chain): ${rows.filter((r) => r.top1CreatorSigned).length} of ${rows.length} coins; largest holder is the creator: ${rows.filter((r) => [...r.holders].sort((a, b) => b[1].bal - a[1].bal)[0]?.[0] === r.coin.creator).length}.`,
    `- Approximate coins: ${ap.length}${ap.length ? ` (${[...new Set(ap.flatMap((r) => r.approx))].join('; ')})` : ''}.`,
  ];
}

// ── Part 1 ─────────────────────────────────────────────────────────────────
function part1(rows: Row[], all: Row[]) {
  const creators = new Map(all.map((r) => [r.coin.creator!, r.coin.mint]));
  const out: any[] = [];
  for (const r of rows) {
    const c = r.coin;
    const cf = path.join(CACHE, `${c.mint}.crash.json`);
    const cr = existsSync(cf) ? readJ(cf).crash : null;
    if (!cr) continue;
    const ex = [c.curve, c.pool];
    const seller = sellerOf(cr.tx, ex);
    if (!seller) {
      out.push({ mint: c.mint, seller: null, note: 'no wallet balance fell in the crash transaction' });
      continue;
    }
    const sold = -cr.tx.ch.filter((x: any) => x[0] === seller).reduce((s: number, x: any) => s + x[3] - x[2], 0);
    const accounts = [...new Set(cr.tx.ch.filter((x: any) => x[0] === seller).map((x: any) => x[1] as string))];
    const src: Record<string, number> = { 'first-minute buy': 0, 'later buy': 0, transfer: 0 };
    const senders = new Map<string, number>();
    let balS = 0, firstIn: number | null = null, boughtAfterS = 0, approx = false, creatorSigned = 0;
    for (const a of accounts) {
      const h = accHistory(a as string);
      if (!h) {
        approx = true;
        continue;
      }
      if (h.capped) approx = true;
      let b = 0, bS = 0;
      for (const x of h.txs) {
        if (order(x) >= order(cr.tx)) break;
        const mine = x.ch.filter((ch) => ch[1] === a);
        if (!mine.length) continue;
        const delta = mine.reduce((s, ch) => s + ch[3] - ch[2], 0);
        b = mine[mine.length - 1][3];
        if (x.bt <= c.S) bS = b;
        if (delta <= 0) continue;
        firstIn ??= x.bt;
        if (x.signer === c.creator && seller !== c.creator) creatorSigned += delta;
        const others = x.ch.filter((ch) => ch[0] !== seller && !ex.includes(ch[0]) && ch[3] < ch[2]);
        const fromCurve = x.ch.some((ch) => ex.includes(ch[0]) && ch[3] < ch[2]) || x.ev.some((e) => e[3] === 1);
        if (fromCurve && !others.length) {
          src[x.bt <= r.createT + 60 ? 'first-minute buy' : 'later buy'] += delta;
          if (x.bt > c.S) boughtAfterS += delta;
        } else if (others.length) {
          src.transfer += delta;
          const from = others.sort((p, q) => p[3] - p[2] - (q[3] - q[2]))[0][0];
          senders.set(from, (senders.get(from) ?? 0) + delta);
        }
      }
      balS += bS;
    }
    const how = seller === c.creator ? 'creator' : Object.entries(src).sort((a, b) => b[1] - a[1])[0][1] > 0 ? Object.entries(src).sort((a, b) => b[1] - a[1])[0][0] : 'unknown';
    const rankS = [...r.holders].sort((a, b) => b[1].bal - a[1].bal).findIndex(([o]) => o === seller);
    const topSender = [...senders].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    out.push({
      mint: c.mint, day: c.day, seller, how, sold: sold / r.supply, shareAtS: balS / r.supply, rankAtS: rankS >= 0 ? rankS + 1 : null,
      heldAtS: balS > 0, top5AtS: rankS >= 0 && rankS < 5, largestAtS: rankS === 0, soldCoveredByBalAtS: sold ? Math.min(1, balS / sold) : null,
      boughtAfterS: boughtAfterS / r.supply, firstInSecondsAfterCreate: firstIn === null ? null : firstIn - r.createT, sources: Object.fromEntries(Object.entries(src).map(([k, v]) => [k, v / r.supply])),
      sender: topSender, senderIsCreator: topSender === c.creator, senderCreatedCoin: topSender ? creators.get(topSender) ?? null : null,
      sellerCreatedAnotherCoin: creators.has(seller) && creators.get(seller) !== c.mint ? creators.get(seller) : null,
      creatorSignedShare: creatorSigned / r.supply, pool: cr.pool, drop: cr.drop, minutesAfterEntry: (cr.bt - cr.entryT) / 60, approx,
    });
  }
  const sellers = new Map<string, string[]>();
  for (const x of out) if (x.seller) sellers.set(x.seller, [...(sellers.get(x.seller) ?? []), x.mint]);
  const senderSellers = out.filter((x) => x.sender && sellers.has(x.sender));
  return { rows: out, repeat: [...sellers].filter(([, m]) => m.length > 1).map(([s, m]) => ({ seller: s, coins: m })), senderIsAnotherSeller: senderSellers.map((x) => ({ mint: x.mint, sender: x.sender })) };
}

function part1Md(p: ReturnType<typeof part1>, label = 'days 1–4', total = 98) {
  const r = p.rows.filter((x) => x.seller);
  const n = r.length;
  const cnt = (f: (x: any) => boolean) => r.filter(f).length;
  const med = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null);
  const L = [
    `## Part 1: who made the crash sell (${label})`, '',
    `${p.rows.length} of ${total} coins had a single transaction that cut the price by at least half the entry price; ${n} have an identified seller.`, '',
    '| | Coins |', '|---|---|',
    ...['creator', 'first-minute buy', 'later buy', 'transfer', 'unknown'].map((k) => `| Seller got its tokens mainly by: ${k === 'transfer' ? 'sent from another wallet' : k} | ${cnt((x) => x.how === k)} |`),
    `| Seller held tokens at the signal | ${cnt((x) => x.heldAtS)} |`,
    `| … was a top-5 holder at the signal | ${cnt((x) => x.top5AtS)} |`,
    `| … was the largest holder at the signal | ${cnt((x) => x.largestAtS)} |`,
    `| Seller held at the signal at least the amount it sold | ${cnt((x) => x.soldCoveredByBalAtS !== null && x.soldCoveredByBalAtS >= 0.999)} |`,
    `| Seller bought tokens after the signal | ${cnt((x) => x.boughtAfterS > 0)} |`,
    `| Crash sale in the pool (after graduation) | ${cnt((x) => x.pool)} |`,
    `| Seller balance approximate | ${cnt((x) => x.approx)} |`, '',
    `- Median share of supply sold in the crash transaction: ${pct(med(r.map((x) => x.sold)))}; median share the seller held at the signal: ${pct(med(r.map((x) => x.shareAtS)))}.`,
    `- Median time from the entry to the crash sale: ${med(r.map((x) => x.minutesAfterEntry))?.toFixed(1)} min.`,
    `- Same wallet as crash seller in more than one coin: ${p.repeat.length ? p.repeat.map((x) => `${x.seller.slice(0, 6)}… (${x.coins.length} coins)`).join(', ') : 'none'}.`,
    `- Seller (not the creator) got tokens in a transaction signed by the creator: ${cnt((x) => x.creatorSignedShare > 0)} coins.`,
    `- Repeat sellers' share of supply at the signal: ${p.repeat.map((x) => `${x.seller.slice(0, 6)}… ${r.filter((y) => y.seller === x.seller).map((y) => pct(y.shareAtS)).join(', ')}`).join('; ') || 'none'}.`,
    `- Sender of the seller's tokens was the coin's creator: ${cnt((x) => x.senderIsCreator)}; was another coin's crash seller: ${p.senderIsAnotherSeller.length}; seller created another tier-95 coin: ${cnt((x) => x.sellerCreatedAnotherCoin)}.`,
    '',
  ];
  return L;
}

// ── main ───────────────────────────────────────────────────────────────────
(async () => {
  const coins = await loadCoins();
  const rows = coins.map(buildRow);
  const d14 = rows.filter((r) => r.coin.half === '1-4');
  const d58 = rows.filter((r) => r.coin.half === '5-8');
  const choiceF = path.join(HERE, 'choice.json');
  if (mode === 'sellers') {
    // 25 Dec: days 5-8 crash sellers (same method) and the fixed list of repeat crash wallets (README.md, today 1-3)
    const listF = path.join(HERE, 'repeat-wallets.json');
    if (existsSync(listF)) throw new Error('repeat-wallets.json exists: the list is fixed');
    const p14 = part1(d14, rows), p58 = part1(d58, rows);
    const s14 = new Map<string, string[]>();
    for (const x of p14.rows) if (x.seller) s14.set(x.seller, [...(s14.get(x.seller) ?? []), x.mint]);
    const again = p58.rows.filter((x) => x.seller && s14.has(x.seller));
    const all = [...p14.rows.map((x) => ({ ...x, half: '1-4' })), ...p58.rows.map((x) => ({ ...x, half: '5-8' }))].filter((x) => x.seller);
    const by = new Map<string, any[]>();
    for (const x of all) by.set(x.seller, [...(by.get(x.seller) ?? []), x]);
    const list = [...by]
      .filter(([, xs]) => xs.length >= 2)
      .map(([w, xs]) => ({ wallet: w, crashSells: xs.length, coins: xs.map((x) => ({ mint: x.mint, half: x.half, day: x.day, shareAtSignal: +x.shareAtS.toFixed(6), soldInCrash: +x.sold.toFixed(6), how: x.how })) }))
      .sort((a, b) => b.crashSells - a.crashSells || (a.wallet < b.wallet ? -1 : 1));
    const body = JSON.stringify({ definition: 'wallets that made the crash sell (RULES.md Part 1) in 2 or more Study I tier-95 coins, days 1-8; fixed on 25 Dec 2026, never added to', created: '2026-12-25', wallets: list }, null, 1) + '\n';
    writeFileSync(listF, body);
    const sha = createHash('sha256').update(body).digest('hex');
    writeFileSync(path.join(HERE, 'repeat-wallets.sha256'), `${sha}  repeat-wallets.json\n`);
    writeFileSync(path.join(HERE, 'results-sellers-days5-8.json'), JSON.stringify({ part1: p58, sellersAlsoOnDays1to4: again.map((x) => ({ mint: x.mint, seller: x.seller, days1to4Coins: s14.get(x.seller)!.length })) }, null, 1));
    const wl = new Set(again.map((x) => x.seller));
    const L = [
      '# EXPLORATORY crash sellers, days 5–8 (same method as days 1–4), and the fixed repeat-wallet list', '', `Generated ${new Date().toISOString()}. Rules: RULES.md Part 1; plan: README.md.`, '',
      ...part1Md(p58, 'days 5–8', d58.length),
      '## Days 5–8 sellers who had already made a crash sell on days 1–4', '',
      `${again.length} of ${p58.rows.filter((x) => x.seller).length} days 5–8 crash sales were made by ${wl.size} wallet(s) that had already made a crash sell on days 1–4.`, '',
      ...(again.length ? ['| Wallet | Days 5–8 crash sells | Days 1–4 crash sells |', '|---|---|---|', ...[...wl].map((w) => `| ${w} | ${again.filter((x) => x.seller === w).length} | ${s14.get(w)!.length} |`), ''] : []),
      '## Fixed list of repeat crash wallets (2 or more Study I tier-95 coins)', '',
      `${list.length} wallets, ${list.reduce((s, x) => s + x.crashSells, 0)} crash sells. SHA-256 of repeat-wallets.json: \`${sha}\`.`, '',
      '| Wallet | Crash sells | Days 1–4 | Days 5–8 | Median share held at the signal |', '|---|---|---|---|---|',
      ...list.map((x) => { const sh = x.coins.map((c) => c.shareAtSignal).sort((a, b) => a - b); return `| ${x.wallet} | ${x.crashSells} | ${x.coins.filter((c) => c.half === '1-4').length} | ${x.coins.filter((c) => c.half === '5-8').length} | ${pct(sh[Math.floor(sh.length / 2)])} |`; }),
      '',
    ];
    writeFileSync(path.join(HERE, 'results-sellers-days5-8.md'), L.join('\n') + '\n');
    console.log(`list: ${list.length} wallets; sha256 ${sha}`);
    return;
  }
  if (mode === 'check') {
    // data quality only: no outcomes, no rules
    console.log(dataLines(rows).slice(1).join('\n'));
    const p1 = part1(d14, rows).rows;
    console.log(`part 1: ${p1.length} crash coins; no seller ${p1.filter((x) => !x.seller).length}; approximate ${p1.filter((x) => x.approx).length}; how unknown ${p1.filter((x) => x.how === 'unknown').length}`);
    for (const r of rows.filter((r) => Math.abs(r.gap) > 0.001 || r.approx.length)) console.log(`  ${r.coin.half} ${r.coin.mint.slice(0, 6)} gap=${pct(r.gap)} ${r.approx.join('; ')}`);
    return;
  }
  if (mode === 'design') {
    if (existsSync(choiceF)) throw new Error('choice.json exists: the choice is locked');
    const js = CANDS.flatMap((c) => CUTS.map((x) => judge(d14, c, x)));
    const eligible = js.filter((j) => j.flagged >= Math.ceil(0.2 * d14.length) && j.flagged <= Math.floor(0.6 * d14.length));
    eligible.sort((a, b) => b.flaggedRate! - a.flaggedRate! || a.winnersFlagged - b.winnersFlagged || CANDS.indexOf(a.cand) - CANDS.indexOf(b.cand) || a.cut - b.cut);
    const best = eligible[0];
    const beats = !!best && best.flaggedRate! > best.allRate;
    const p1 = part1(d14, rows);
    const choice = beats ? { rule: best.rule, cand: best.cand, cut: best.cut, chosenOn: 'days 1-4', rulesTried: js.length, eligible: eligible.length, design: best } : { rule: null, reason: 'no eligible rule beat the all-coins early-crash rate', rulesTried: js.length, eligible: eligible.length };
    writeFileSync(choiceF, JSON.stringify(choice, null, 1));
    writeFileSync(path.join(HERE, 'results-design.json'), JSON.stringify({ rules: js, eligible: eligible.map((j) => j.rule), choice, part1: p1, coins: d14.map((r) => ({ mint: r.coin.mint, outcome: r.outcome, ...r.vals, gap: r.gap, approx: r.approx })) }, null, 1));
    const L = [
      '# EXPLORATORY crash-wallet analysis: days 1–4 (Part 1, and the warning chosen on these days)', '', `Generated ${new Date().toISOString()}. Rules: RULES.md.`, '',
      ...part1Md(p1),
      '## Part 2: was there a warning at the signal? (days 1–4, selection)', '', ...dataLines(d14), '',
      `${js.length} rules tried; ${eligible.length} flagged 20–60% of signals. ${beats ? `Chosen: **${best.rule}**.` : '**No eligible rule beat the all-coins early-crash rate. Stop here.**'}`, '',
      '### All 28 rules (eligible ones marked *)', '',
      ...ruleTable(js).map((l, i) => (i > 1 && eligible.some((e) => e.rule === js[i - 2].rule) ? l.replace(/^\| /, '| * ') : l)),
      '',
    ];
    writeFileSync(path.join(HERE, 'results-design.md'), L.join('\n') + '\n');
    console.log(beats ? `chosen ${best.rule}` : 'no rule beats the base rate');
    return;
  }
  if (mode === 'test') {
    if (!existsSync(choiceF)) throw new Error('no choice.json');
    const dirty = execSync(`git status --porcelain -- "${choiceF}"`, { cwd: HERE }).toString().trim();
    const committed = execSync(`git log --oneline -1 -- "${choiceF}"`, { cwd: HERE }).toString().trim();
    if (dirty || !committed) throw new Error('choice.json must be committed and unchanged before the test');
    const ch = readJ(choiceF);
    if (!ch.rule) throw new Error('no rule was chosen; nothing to test');
    const t = judge(d58, ch.cand, ch.cut);
    const dsg = judge(d14, ch.cand, ch.cut);
    writeFileSync(path.join(HERE, 'results-test.json'), JSON.stringify({ label: 'days 5-8 (previously seen, not a clean test)', choice: ch.rule, design: dsg, test: t, coins: d58.map((r) => ({ mint: r.coin.mint, outcome: r.outcome, ...r.vals, gap: r.gap, approx: r.approx })) }, null, 1));
    const exApprox = (xs: Row[]) => judge(xs.filter((r) => !r.approx.length), ch.cand, ch.cut);
    const L = [
      `# EXPLORATORY crash-wallet warning: ${ch.rule}, days 1–4 and days 5–8 (previously seen, not a clean test)`, '', `Generated ${new Date().toISOString()}. Chosen on days 1–4 and committed before this test. Rules: RULES.md.`, '',
      ...ruleTable([dsg, t]).map((l, i) => (i === 2 ? l.replace(/^\| [^|]+/, `| Days 1–4 (chosen on): ${ch.rule}`) : i === 3 ? l.replace(/^\| [^|]+/, `| Days 5–8 (previously seen, not a clean test)`) : l)),
      '', '### Without approximate coins', '', ...ruleTable([exApprox(d14), exApprox(d58)]), '', '### Days 5–8 data', '', ...dataLines(d58), '',
    ];
    writeFileSync(path.join(HERE, 'results-test.md'), L.join('\n') + '\n');
    console.log(`test written: ${ch.rule}`);
    return;
  }
  throw new Error('--mode design|test');
})().catch((e) => (console.error(e), process.exit(1)));
