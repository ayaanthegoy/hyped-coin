# Study III pre-registered analysis (forward test of pf-hype-1, C1 and C2)

Window: coins created 2026-12-18T06:00:00.000Z to 2026-12-25T06:00:00.000Z (7 days), each followed for 24 h. Coins created: 128148; complete: 113683 (88.7%); excluded because their 24 h overlaps a documented incident: 14459; without a 24 h checkpoint: 6.

Base rate (every complete coin at age 5 min, n = 113683): doubled 1.5% [1.4%-1.6%], +50% 2.2% [2.2%-2.3%].

**Success rule (95 tier, live score): better than chance, not shown better than pf-hype-0.** Lower bound above base upper bound: yes; significantly above pf-hype-0 at the same count: no.

## Primary: all 7 days

| Rule | Signals | Per day | Doubled in 24 h | 95% range | Above base? | +50% in 24 h | 95% range | pf-hype-0 at same count: doubled | 95% range | vs pf-hype-0 |
|---|---|---|---|---|---|---|---|---|---|---|
| pf-hype-1 95+ (live score) | 76 | 10.9 | 31.6% | 22.2%-42.7% | yes | 53.9% | 42.8%-64.7% | 30.5% (n 233) | 24.9%-36.7% | no significant difference |
| pf-hype-1 90+ (live score) | 158 | 22.6 | 29.7% | 23.2%-37.3% | yes | 46.2% | 38.6%-54.0% | 30.5% (n 233) | 24.9%-36.7% | no significant difference |
| pf-hype-1 80+ (live score) | 773 | 110.4 | 27.8% | 24.8%-31.1% | yes | 40.6% | 37.2%-44.1% | 25.2% (n 1242) | 22.9%-27.7% | no significant difference |
| C1 strict rule | 23 | 3.3 | 34.8% | 18.8%-55.1% | yes | 56.5% | 36.8%-74.4% | 30.5% (n 233) | 24.9%-36.7% | no significant difference |
| C2 operator rule (5 min: curve 60%+, 60+ SOL, 2+ socials, not mayhem) | 49 | 7.0 | 22.4% | 13.0%-35.9% | yes | 51.0% | 37.5%-64.4% | 30.5% (n 233) | 24.9%-36.7% | no significant difference |
| pf-hype-1 95+ (recomputed, parity check) | 150 | 21.4 | 29.3% | 22.6%-37.1% | yes | 48.7% | 40.8%-56.6% | 30.5% (n 233) | 24.9%-36.7% | no significant difference |
| pf-hype-1 90+ (recomputed, parity check) | 339 | 48.4 | 30.4% | 25.7%-35.5% | yes | 45.1% | 39.9%-50.5% | 26.1% (n 433) | 22.2%-30.4% | no significant difference |
| pf-hype-1 80+ (recomputed, parity check) | 1057 | 151.0 | 28.9% | 26.2%-31.7% | yes | 41.2% | 38.2%-44.1% | 25.2% (n 1242) | 22.9%-27.7% | no significant difference |

## Secondary (reported, not decisive)

### Signals per window day

| Rule | D1 | D2 | D3 | D4 | D5 | D6 | D7 |
|---|---|---|---|---|---|---|---|
| pf-hype-1 95+ (live score) | 2 | 11 | 20 | 9 | 17 | 10 | 7 |
| pf-hype-1 90+ (live score) | 4 | 24 | 35 | 26 | 31 | 24 | 14 |
| pf-hype-1 80+ (live score) | 24 | 128 | 139 | 145 | 126 | 139 | 72 |
| C1 strict rule | 0 | 3 | 6 | 9 | 3 | 2 | 0 |
| C2 operator rule (5 min: curve 60%+, 60+ SOL, 2+ socials, not mayhem) | 0 | 2 | 23 | 16 | 8 | 0 | 0 |
| pf-hype-1 95+ (recomputed, parity check) | 7 | 31 | 27 | 23 | 26 | 24 | 12 |
| pf-hype-1 90+ (recomputed, parity check) | 14 | 73 | 59 | 57 | 57 | 54 | 25 |
| pf-hype-1 80+ (recomputed, parity check) | 45 | 179 | 181 | 204 | 175 | 182 | 91 |

### Simple trade (sell at 2x or -50%, else at 24 h; 2% cost each side)

| Rule | Trades | Win rate | Mean | Median |
|---|---|---|---|---|
| pf-hype-1 95+ (live score) | 76 | 25.0% | -32.2% | -84.0% |
| pf-hype-1 90+ (live score) | 158 | 26.6% | -24.2% | -65.9% |
| pf-hype-1 80+ (live score) | 773 | 24.8% | -20.4% | -58.0% |
| C1 strict rule | 23 | 26.1% | -30.0% | -78.0% |
| C2 operator rule (5 min: curve 60%+, 60+ SOL, 2+ socials, not mayhem) | 49 | 14.3% | -51.1% | -80.6% |
| pf-hype-1 95+ (recomputed, parity check) | 150 | 24.7% | -27.6% | -72.1% |
| pf-hype-1 90+ (recomputed, parity check) | 339 | 26.8% | -16.6% | -60.5% |
| pf-hype-1 80+ (recomputed, parity check) | 1057 | 25.9% | -14.7% | -56.9% |
| Base (every coin at 5 min) | 113683 | 1.8% | 1677.6% | -4.0% |

### Falls before doubling (coins that doubled)

| Rule | Doublers | Never below entry first | Fell 10%+ first | Fell 25%+ first | Fell 50%+ first |
|---|---|---|---|---|---|
| pf-hype-1 95+ (live score) | 24 | 25.0% | 29.2% | 25.0% | 20.8% |
| pf-hype-1 90+ (live score) | 47 | 25.5% | 29.8% | 21.3% | 12.8% |
| pf-hype-1 80+ (live score) | 215 | 32.1% | 43.3% | 25.1% | 11.6% |
| C1 strict rule | 8 | 37.5% | 25.0% | 25.0% | 25.0% |
| C2 operator rule (5 min: curve 60%+, 60+ SOL, 2+ socials, not mayhem) | 11 | 18.2% | 45.5% | 45.5% | 36.4% |
| pf-hype-1 95+ (recomputed, parity check) | 44 | 27.3% | 25.0% | 18.2% | 15.9% |
| pf-hype-1 90+ (recomputed, parity check) | 103 | 32.0% | 30.1% | 20.4% | 12.6% |
| pf-hype-1 80+ (recomputed, parity check) | 305 | 36.4% | 40.3% | 25.9% | 11.5% |

### Standard vs mayhem coins, and days 1-4 vs 5-7 (doubled in 24 h)

| Rule | Standard | n | Mayhem | n | Days 1-4 | n | Days 5-7 | n |
|---|---|---|---|---|---|---|---|---|
| pf-hype-1 95+ (live score) | 32.0% | 75 | 0.0% | 1 | 26.2% | 42 | 38.2% | 34 |
| pf-hype-1 90+ (live score) | 29.9% | 157 | 0.0% | 1 | 20.2% | 89 | 42.0% | 69 |
| pf-hype-1 80+ (live score) | 27.9% | 771 | 0.0% | 2 | 25.5% | 436 | 30.9% | 337 |
| C1 strict rule | 34.8% | 23 | n/a | 0 | 33.3% | 18 | 40.0% | 5 |
| C2 operator rule (5 min: curve 60%+, 60+ SOL, 2+ socials, not mayhem) | 22.4% | 49 | n/a | 0 | 22.0% | 41 | 25.0% | 8 |
| pf-hype-1 95+ (recomputed, parity check) | 29.5% | 149 | 0.0% | 1 | 25.0% | 88 | 35.5% | 62 |
| pf-hype-1 90+ (recomputed, parity check) | 30.5% | 338 | 0.0% | 1 | 26.6% | 203 | 36.0% | 136 |
| pf-hype-1 80+ (recomputed, parity check) | 28.9% | 1055 | 0.0% | 2 | 28.1% | 609 | 29.9% | 448 |

### Parity: live score vs score recomputed from the same rows

| Tier | Live signals | Recomputed signals | Same coin | Same first row |
|---|---|---|---|---|
| 95+ | 76 | 150 | 76 | 74 |
| 90+ | 158 | 339 | 158 | 146 |
| 80+ | 773 | 1057 | 773 | 518 |
