/**
 * EXPLORATORY check B (crash-wallets-2026-12/README.md, "Tomorrow" step 3B), run once on the Study III tier-95 coins:
 * were wallets on the frozen repeat-crash list (crash-wallets-2026-12/repeat-wallets.json, SHA-256 checked first)
 * holding tokens at the signal, and did they make the crash sale?
 *   --count     signatures-only count of each coin's mint transactions (creation - 120 s .. signal) -> estimate-b.json
 *   --pre       every mint transaction in that span (full; cap 10,000 per coin, as RULES.md)
 *   --crash     the crash transaction of each coin that has one (RULES.md Part 1), to name the seller
 *   --accounts  own token-account histories of listed wallets found in a coin's mint history (to the signal)
 *   --analyze   results-check-b.{json,md}
 * Inputs (env): PT_SIGNALS (Study III signals), PT_CACHE (check A per-trade cache), CW3_CACHE (this check's cache),
 * RESEARCH_DIR (recorder files, for each coin's creator). Credits: the shared append-only ledger; chain.ts stops at
 * the 900,000 cap, and --pre/--crash/--accounts refuse to start unless estimate-b.json says the estimate fits.
 */
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gtfa, openLedger, totalCredits, creditsLeft } from '../per-trade-2026-12/test/chain.js';
import { compact, balancesAt, sellerOf, findCrash, type CTx } from '../crash-wallets-2026-12/fetch.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CW = path.join(HERE, '../crash-wallets-2026-12');
const PTDIR = path.join(HERE, '../per-trade-2026-12/test');
const need = (k: string) => process.env[k] ?? (() => { throw new Error(`${k} not set`); })();
const PT_CACHE = need('PT_CACHE');
const CACHE = need('CW3_CACHE');
const REC = process.env.RESEARCH_DIR ?? '/mnt/c/Users/ayaan/hypedcoin-scanner/data/research-server';
const PRE_CAP = 10_000;
const ACC_CAP = 2_000;
const MODEL = 'old-TP100-SL60';
const readJ = (f: string) => JSON.parse(readFileSync(f, 'utf8'));

// ---- the frozen list, checked before use ----
const listRaw = readFileSync(path.join(CW, 'repeat-wallets.json'));
const want = readFileSync(path.join(CW, 'repeat-wallets.sha256'), 'utf8').split(/\s+/)[0];
const got = createHash('sha256').update(listRaw).digest('hex');
if (got !== want) throw new Error(`repeat-wallets.json SHA-256 ${got} does not match the frozen ${want}`);
const LIST: string[] = JSON.parse(listRaw.toString()).wallets.map((w: any) => w.wallet);
const SHARED = new Set<string>(readJ(path.join(CW, 'shared-check.json')).wallets.filter((w: any) => String(w.verdict).startsWith('possibly shared')).map((w: any) => w.wallet));

interface Coin { mint: string; day: number; S: number; created: number; curve: string; pool: string | null; creator: string | null }
async function loadCoins(): Promise<Coin[]> {
  const sig = new Map<string, any>(readJ(need('PT_SIGNALS')).signals.filter((s: any) => s.tier === 95).map((s: any) => [s.mint, s]));
  const run = readJ(process.env.PT_RUN ?? path.join(PTDIR, 'run-study3.json')).coins as { mint: string }[];
  const out: Coin[] = run.map((c) => {
    const o = readJ(path.join(PT_CACHE, `${c.mint}.json`));
    const s = sig.get(c.mint);
    if (!s) throw new Error(`no Study III signal for ${c.mint}`);
    return { mint: c.mint, day: s.day, S: o.S, created: s.created / 1000, curve: o.curve, pool: o.pool, creator: null };
  });
  const by = new Map(out.map((c) => [c.mint, c]));
  const [d0, d1] = (process.env.CW3_DAYS ?? '18-26').split('-').map(Number);
  for (let d = d0; d <= d1; d++) {
    const f = path.join(REC, `pumpfun-2026-12-${String(d).padStart(2, '0')}.ndjson`);
    if (!existsSync(f)) continue;
    for await (const line of createInterface({ input: createReadStream(f) })) {
      if (!line.includes('"ev":"create"')) continue;
      const c = by.get(/"mint":"(\w+)"/.exec(line)?.[1] ?? '');
      if (c) c.creator = /"creator":"(\w+)"/.exec(line)?.[1] ?? null;
    }
  }
  return out;
}

async function pageAll(addr: string, a: number, b: number, cap: number, details: 'full' | 'signatures') {
  const txs: any[] = [];
  let token: string | null = null;
  do {
    const r = await gtfa(addr, { transactionDetails: details, sortOrder: 'asc', limit: Math.min(1000, cap - txs.length), filters: { blockTime: { gte: Math.floor(a), lte: Math.floor(b) }, status: 'succeeded' }, ...(token ? { paginationToken: token } : {}) });
    txs.push(...r.data);
    token = r.data.length ? r.token : null;
  } while (token && txs.length < cap);
  return { txs, capped: !!token && txs.length >= cap };
}
const fullCost = (n: number) => 100 * Math.floor(n / 1000) + (n % 1000 ? Math.max(10, 10 * Math.ceil((n % 1000) / 100)) : n ? 0 : 10);

function requireFit() {
  const f = path.join(HERE, 'estimate-b.json');
  if (!existsSync(f)) throw new Error('run --count first');
  const e = readJ(f);
  if (!e.fits) throw new Error(`estimate ${e.totalWith5pct} does not fit the ${e.creditsLeftAtEstimate} credits left: check B skipped`);
}

function wilson(k: number, n: number): [number, number] {
  if (!n) return [0, 0];
  const z = 1.96, p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), w = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(c - w) / d, (c + w) / d];
}
const pct = (x: number | null) => (x === null || !Number.isFinite(x) ? '–' : `${(x * 100).toFixed(1)}%`);
const rate = (k: number, n: number) => `${pct(n ? k / n : null)} (${k} of ${n}; 95% range ${pct(wilson(k, n)[0])}–${pct(wilson(k, n)[1])})`;

async function main() {
  const mode = process.argv[2];
  mkdirSync(path.join(CACHE, 'acc'), { recursive: true });
  const coins = await loadCoins();
  const miss = coins.filter((c) => !c.creator);
  if (miss.length) throw new Error(`no creator for ${miss.map((c) => c.mint.slice(0, 6)).join(',')}`);
  if (mode !== '--analyze') openLedger(`study3-b-${mode.replace('--', '')}`);

  if (mode === '--count') {
    const t0 = totalCredits();
    const cf = path.join(CACHE, 'counts.json');
    const counts: Record<string, number> = existsSync(cf) ? readJ(cf) : {};
    for (const c of coins) {
      if (counts[c.mint] !== undefined) continue;
      const r = await pageAll(c.mint, c.created - 120, c.S, PRE_CAP, 'signatures');
      counts[c.mint] = r.capped ? PRE_CAP : r.txs.length;
      writeFileSync(cf, JSON.stringify(counts));
    }
    const pre = coins.reduce((s, c) => s + fullCost(counts[c.mint]), 0);
    const crashCoins = coins.filter((c) => findCrash(c.mint, PT_CACHE)).length; // from check A's trades, no credits
    const crash = crashCoins * 20;
    const accounts = coins.length * 2 * 20; // assumption before --pre: up to 2 listed-wallet token accounts per coin
    const total = pre + crash + accounts;
    const est = { at: new Date().toISOString(), coins: coins.length, preTxs: Object.values(counts).reduce((a, b) => a + b, 0), capped: Object.values(counts).filter((n) => n >= PRE_CAP).length, crashCoins, credits: { countPass: totalCredits() - t0, pre, crash, accounts }, totalWith5pct: Math.round(total * 1.05), creditsLeftAtEstimate: creditsLeft(), fits: Math.round(total * 1.05) <= creditsLeft() };
    writeFileSync(path.join(HERE, 'estimate-b.json'), JSON.stringify(est, null, 1));
    console.log(JSON.stringify(est, null, 1));
    return;
  }
  if (mode === '--pre') {
    requireFit();
    for (const c of coins) {
      const f = path.join(CACHE, `${c.mint}.pre.json`);
      if (existsSync(f)) continue;
      const r = await pageAll(c.mint, c.created - 120, c.S, PRE_CAP, 'full');
      const txs = r.txs.map((tx) => compact(tx, c.mint)).filter((t) => t.ch.length || t.ev.length || t.create);
      writeFileSync(f, JSON.stringify({ ...c, capped: r.capped, fetched: r.txs.length, txs }));
      console.log(`pre ${c.mint.slice(0, 6)} txs=${r.txs.length}${r.capped ? ' CAPPED' : ''} total=${totalCredits()}`);
    }
    return;
  }
  if (mode === '--crash') {
    requireFit();
    for (const c of coins) {
      const f = path.join(CACHE, `${c.mint}.crash.json`);
      if (existsSync(f)) continue;
      const x = findCrash(c.mint, PT_CACHE);
      if (!x) {
        writeFileSync(f, JSON.stringify({ mint: c.mint, crash: null }));
        continue;
      }
      const r = await pageAll(x.pool ? c.pool! : c.curve, x.bt, x.bt, 3000, 'full');
      const tx = r.txs.find((t) => t.slot === x.slot && (t.transactionIndex ?? 0) === x.ti);
      if (!tx) throw new Error(`crash tx not found for ${c.mint} (slot ${x.slot}, index ${x.ti})`);
      writeFileSync(f, JSON.stringify({ mint: c.mint, crash: { ...x, tx: compact(tx, c.mint) } }));
      console.log(`crash ${c.mint.slice(0, 6)} drop=${x.drop.toFixed(2)}x total=${totalCredits()}`);
    }
    return;
  }
  if (mode === '--accounts') {
    requireFit();
    for (const c of coins) {
      const pre = readJ(path.join(CACHE, `${c.mint}.pre.json`));
      const { owners } = balancesAt(pre.txs, c.S, [c.curve, c.pool]);
      for (const w of LIST) {
        const o = owners.get(w);
        if (!o) continue;
        for (const acc of o.accounts) {
          const f = path.join(CACHE, 'acc', `${acc}.json`);
          if (existsSync(f)) continue;
          const r = await pageAll(acc, c.created - 120, c.S, ACC_CAP, 'full');
          writeFileSync(f, JSON.stringify({ account: acc, mint: c.mint, to: c.S, capped: r.capped, fetched: r.txs.length, txs: r.txs.map((t) => compact(t, c.mint)) }));
          console.log(`account ${acc.slice(0, 6)} (listed ${w.slice(0, 6)}, coin ${c.mint.slice(0, 6)}) total=${totalCredits()}`);
        }
      }
    }
    return;
  }
  if (mode === '--analyze') return analyze(coins);
  throw new Error(`unknown mode ${mode}`);
}

function analyze(coins: Coin[]) {
  const rows = coins.map((c) => {
    const pre = readJ(path.join(CACHE, `${c.mint}.pre.json`));
    const txs: CTx[] = pre.txs;
    const create = txs.find((t) => t.create);
    const supply = create ? create.ch.reduce((s, x) => s + x[3], 0) : null;
    const approx: string[] = [];
    if (pre.capped) approx.push('mint history capped at 10,000 transactions');
    if (!create) approx.push('no create transaction found');
    const { acc, owners } = balancesAt(txs, c.S, [c.curve, c.pool]);
    const present: { wallet: string; share: number | null; shared: boolean }[] = [];
    for (const w of LIST) {
      const o = owners.get(w);
      if (!o) continue;
      let bal = 0;
      for (const a of o.accounts) {
        const f = path.join(CACHE, 'acc', `${a}.json`);
        let b = acc.get(a)!.bal;
        if (existsSync(f)) {
          const h = readJ(f);
          if (h.capped) approx.push('a listed wallet account history was capped');
          for (const x of h.txs as CTx[]) if (x.bt <= c.S) for (const ch of x.ch) if (ch[1] === a) b = ch[3];
        } else approx.push('no account history for a listed wallet account');
        bal += b;
      }
      if (bal > 0) present.push({ wallet: w, share: supply ? bal / supply : null, shared: SHARED.has(w) });
    }
    const cr = readJ(path.join(CACHE, `${c.mint}.crash.json`)).crash;
    const seller = cr ? sellerOf(cr.tx, [c.curve, c.pool]) : null;
    const p = readJ(path.join(PT_CACHE, `${c.mint}.json`)).positions.find((p: any) => p.model === MODEL && p.speed === 2 && p.variant === 'filter');
    const why = p?.fills?.[0]?.why;
    return {
      mint: c.mint, day: c.day, present, oneTxCrash: !!cr, seller, sellerListed: !!seller && LIST.includes(seller),
      sellerPresent: !!seller && present.some((x) => x.wallet === seller), outcome: why === 'stop' ? 'early' : why === 'take-profit' ? 'winner' : why ? 'neither' : 'no trade',
      approx: [...new Set(approx)],
    };
  });
  const traded = rows.filter((r) => r.outcome !== 'no trade');
  const grp = (f: (r: (typeof rows)[number]) => boolean) => {
    const g = rows.filter(f);
    const t = g.filter((r) => r.outcome !== 'no trade');
    return { n: g.length, oneTx: g.filter((r) => r.oneTxCrash).length, traded: t.length, early: t.filter((r) => r.outcome === 'early').length };
  };
  const anyP = grp((r) => r.present.length > 0);
  const noneP = grp((r) => r.present.length === 0);
  const singleP = grp((r) => r.present.some((x) => !x.shared));
  const sharedOnlyP = grp((r) => r.present.length > 0 && r.present.every((x) => x.shared));
  const shares = rows.flatMap((r) => r.present.map((x) => x.share)).filter((x): x is number => x !== null).sort((a, b) => a - b);
  const med = shares.length ? shares[Math.floor((shares.length - 1) / 2)] / 2 + shares[Math.ceil((shares.length - 1) / 2)] / 2 : null;
  const res = {
    at: new Date().toISOString(), listSha256: got, coins: rows.length, tradedCoins: traded.length,
    present: { coins: anyP.n, share: anyP.n / rows.length, medianShareAtSignal: med },
    crashedByListedPresent: rows.filter((r) => r.sellerPresent).length,
    crashedByListedNotPresent: rows.filter((r) => r.sellerListed && !r.sellerPresent).length,
    groups: { anyListedPresent: anyP, noneListedPresent: noneP, singleListedPresent: singleP, onlyPossiblySharedPresent: sharedOnlyP },
    perWallet: LIST.map((w) => ({ wallet: w, possiblyShared: SHARED.has(w), presentIn: rows.filter((r) => r.present.some((x) => x.wallet === w)).length, crashSells: rows.filter((r) => r.seller === w).length, crashSellsWhilePresent: rows.filter((r) => r.seller === w && r.sellerPresent).length })),
    rows,
  };
  const OUTDIR = process.env.CW3_OUT ?? HERE;
  writeFileSync(path.join(OUTDIR, 'results-check-b.json'), JSON.stringify(res, null, 1));
  const g = (x: typeof anyP) => `| ${rate(x.oneTx, x.n)} | ${rate(x.early, x.traded)} |`;
  const L = [
    '# EXPLORATORY check B: repeat crash wallets on Study III tier-95 coins (run once)',
    '',
    `Frozen list: 15 wallets, SHA-256 ${got.slice(0, 16)}… (matches the committed checksum). ${rows.length} coins (check A's coins); ${traded.length} had an old-TP100-SL60 trade.`,
    '',
    `- A listed wallet held tokens at the signal in **${anyP.n} of ${rows.length}** coins (${pct(anyP.n / rows.length)}); median share of supply held: ${pct(med)}.`,
    `- A listed wallet that was present made the crash sale in ${res.crashedByListedPresent} coins; a listed wallet that was NOT present at the signal made it in ${res.crashedByListedNotPresent} coins (counted separately).`,
    '',
    '| Coins | One-transaction crash (any wallet) | Early crash (−60% stop before +100%) |',
    '|---|---|---|',
    `| A listed wallet present ${g(anyP)}`,
    `| No listed wallet present ${g(noneP)}`,
    `| A single-person listed wallet present (not "possibly shared") ${g(singleP)}`,
    `| Only "possibly shared" listed wallets present (reported on their own; not one person) ${g(sharedOnlyP)}`,
    '',
    '| Wallet | Possibly shared | Present at signal (coins) | Made the crash sale (coins) | of which while present |',
    '|---|---|---|---|---|',
    ...res.perWallet.map((w) => `| ${w.wallet.slice(0, 6)}… | ${w.possiblyShared ? 'yes' : 'no'} | ${w.presentIn} | ${w.crashSells} | ${w.crashSellsWhilePresent} |`),
    '',
    `Approximate balances: ${rows.filter((r) => r.approx.length).length} coins (${[...new Set(rows.flatMap((r) => r.approx))].join('; ') || 'none'}).`,
    '',
    '| Coin | Day | Listed wallets present (share of supply) | One-tx crash | Seller listed? | Outcome |',
    '|---|---|---|---|---|---|',
    ...rows.filter((r) => r.present.length || r.sellerListed).map((r) => `| ${r.mint.slice(0, 6)}… | ${r.day} | ${r.present.map((x) => `${x.wallet.slice(0, 6)}${x.shared ? '*' : ''} ${pct(x.share)}`).join(', ') || '–'} | ${r.oneTxCrash ? 'yes' : 'no'} | ${r.sellerListed ? (r.sellerPresent ? 'yes, present' : 'yes, not present') : 'no'} | ${r.outcome} |`),
    '',
    '\\* possibly shared (other accounts paid for transactions it signed): not treated as one person.',
  ];
  writeFileSync(path.join(OUTDIR, 'results-check-b.md'), L.join('\n') + '\n');
  if (!process.env.CW3_QUIET) console.log(L.join('\n'));
}

main().catch((e) => (console.error(String(e.message ?? e)), process.exit(1)));
