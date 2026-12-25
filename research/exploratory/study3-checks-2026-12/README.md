# Study III exploratory checks A and B (code written 26 Dec 2026, before any Study III result was seen)

These implement steps 3A and 3B of `../crash-wallets-2026-12/README.md` ("Tomorrow (26 Dec), only after 19:00 NZ").
They run once each, after the pre-registered Study III analysis (`scripts/study3-analyze.ts`) has been run and reported.
Both are **exploratory**. Neither changes the pre-registered analysis.

- `extract.ts`: the Study III tier-95 signals, selected exactly as in the pre-registered analysis (complete coins in the
  window, first row whose **live** `hype1` is at least 95), saved in the per-trade test's signal format.
- **Check A**: the per-trade test's committed rules and engine, unchanged (`../per-trade-2026-12/test/RULES.md`), run
  with `run.ts --coins study3` and `evaluate.ts --mode study3`. Only the locked winner `old-TP100-SL60` is reported.
  The Study I behaviour of those scripts is unchanged; Study III is selected only through `PT_SIGNALS`, its own
  `PT_CACHE` and `PT_META_DAYS=18-26`. The credit estimate (`estimate.ts`, `PT_LABEL=study3`) keeps the Study I pilot's
  per-coin figures.
- **Check B**: `check-b.ts`, the repeat-wallet check against the frozen list (SHA-256 checked before use), with the
  definitions in the crash-wallets README: present at the signal, share of supply, crashed by a listed wallet (present,
  or not present: counted separately), and the comparison of coins with and without a listed wallet (one-transaction
  crash rate and early-crash rate, Wilson 95% ranges). "Possibly shared" wallets are reported on their own line.
  Code check before any Study III data (Study I days 5-8 caches, no new findings read): 74 one-transaction crashes, 23
  crash sales by listed wallets (the frozen list's own count for days 5-8), early crashes 50 of 103, all as reported.

Credits: a count pass and an estimate x1.05 before each check's fetch; the shared ledger stops at 900,000. If a check
does not fit, it is skipped and reported.
