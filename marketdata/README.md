# Market data recorder

`recorder.py` saves real futures bars **with volume** (NQ, ES, MNQ, MES) from Yahoo Finance, which only keeps
1-minute bars for ~7 days and 5-minute bars for ~60 days. Running it regularly builds a long history we own.

- One pass: `python3 recorder.py`
- Keep running (every 6 h): `nohup python3 recorder.py --loop 21600 >> recorder.log 2>&1 &`
- Data: `store/<SYMBOL>_<1m|5m>.csv` (time_utc_ms, open, high, low, close, volume)

It must run at least once every ~6 days or 1-minute bars are lost (a laptop restart stops the loop; start it again).
Yahoo data is delayed ~10-15 min: fine for history, not for live signals. A prop-firm feed (Rithmic / Tradovate)
will later add true bid/ask volume (delta).
