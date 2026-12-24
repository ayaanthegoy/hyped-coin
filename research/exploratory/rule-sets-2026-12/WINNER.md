# EXPLORATORY: locked winner (chosen on Study I days 1–4 only)

**old-TP100-SL50**: market buy 60 s after the tier-95 signal; sell everything at +100% (limit) or at the first
recorded price at or below −50%, else at 24 h.

- Rule (fixed before any run): highest average trade at high cost (5% each way), tier 95, models with at least 30
  trades, Study I days 1–4; tie → smaller worst drawdown.
- Design-day result: 98 trades, average +15.7% at high cost (bootstrap 95% range +0.4% to +30.9%).
- 14 of the 28 models had at least 30 tier-95 trades on design days; the new-entry models did not (see
  results-days1-4.md), so they could not be chosen.
- Committed before any unseen-day (days 5–8) signal was extracted. evaluate.ts refuses to run on unseen days unless
  this winner.json is committed and unchanged.
