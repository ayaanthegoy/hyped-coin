# NQ Meta-Model A: signal app

This app gives BUY / SELL signals for Nasdaq futures (NQ / MNQ). It shows signals only and never places orders.

## What it does

On every 5-minute close between 09:30 and 16:00 New York time, a model checks what **7 strategies that were
not built on Nasdaq** are doing:

- v1 Ribbon 1m
- ST Ribbon V3.3
- Math Matrix ES
- Math Matrix Auto
- Mean Reversion
- AI Forecast 1h
- AI Forecast 4h

For each one it reads:

- its position
- whether it has a fresh signal
- how long ago it entered
- its last result
- its hit rate over its last 10 trades

It also reads the market context: time of day, ATR, trend and RSI. When its confidence is in its own top 1%, it signals:

| | |
|---|---|
| Entry | next 5-min open (market) |
| Stop | 1 × ATR(14) of the 5-min chart |
| Target | 2 × ATR |
| Time exit | 60 minutes after entry |

It averages about 80 signals a year, roughly 1–2 a week.

## How it tested (1 NQ, $15 round trip, walk-forward: trained only on earlier years)

| | Trades | Win rate | PF | $/yr per NQ | Max drawdown |
|---|---|---|---|---|---|
| Research 2019 – Sep 2025 | 555 | 40% | 1.26 | +$5.3k | $8.2k |
| Locked last 12 months | 94 | 47% | 2.01 | +$31k | $3.3k |

**Read this before using it:**

- **The exam year was probably lucky.** It's a small sample. Expect roughly the research figure.
- **It failed the cross-market check.** The same recipe trained on S&P lost money on NQ (exam PF 0.96). The edge may be specific to NQ's history.
- **Speed is everything. A late signal loses most of the edge:**

  | Signal arrives | Research PF | $/yr |
  |---|---|---|
  | on time | 1.26 | +$5.3k |
  | 5 min late | 1.03 | +$0.7k |
  | 10 min late | 1.06 | +$1.0k |
  | 15 min late | 1.06 | +$1.1k |

  **The free Yahoo data this app uses is delayed about 10 minutes.** With Yahoo, treat it as a paper or forward test
  only. To trade it for real it needs a real-time futures feed (broker / prop-firm API). The app prints how old the
  data is on every check.
- **It's not the funded-account goal.** That goal needs yearly profit of about 6× the max drawdown, and this model makes about 0.65×.
- **Start small.** Forward-test on 1 MNQ first.

## Run it (Windows)

```
python -m pip install numpy
cd C:\Users\ayaan\hypedcoin-scanner\nq_meta_signal
python signal_app.py              # one check now
python signal_app.py --loop       # checks ~45 s after every 5-minute close; Ctrl+C to stop
python signal_app.py --history 5  # signals it would have given in the last 5 days (max ~6)
```

Each check prints:

- the last bar used and how old the data is
- the model's long / short confidence and the threshold it needs
- what each of the 7 strategies is doing now

A **NEW BUY / SELL SIGNAL** box appears (with a beep) when it fires, giving the stop and target. The signal is also
added to `signals.csv`. While a trade is running, every check shows it as STILL OPEN with the minutes left before the time exit.

Each check downloads fresh data:

- Yahoo NQ=F: 7 days of 1-min, 60 days of 5-min, 2 years of hourly bars
- Binance BTCUSDT hourly bars, used by the two AI Forecast inputs

A check takes about 1–2 minutes on this laptop.

## Files

- `signal_app.py`: data download, evaluation, signal display / log.
- `engine/strats.py`, `engine/st5m_backtest.py`, `engine/features.py`, `engine/common.py`: the exact ports of the 7 strategies used in testing.
- `engine/meta.py`: the model's 44 inputs and the tree evaluator (numpy only).
- `models/meta_A.json`: the two decision models, trained on all NQ data up to 2026-09-24, threshold 0.3713.
- `models/crypto_1h.json`, `models/crypto_4h.json`: the AI Forecast models.

**Verified:** fed the same limited history the app gets live, at 31 points in the last year, it rebuilt all 44 inputs
exactly and gave the same signal every time (31/31) as the tested model.
