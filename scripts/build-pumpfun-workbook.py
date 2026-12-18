"""Build the analyst workbook from data/analysis/pumpfun-coins.ndjson (scripts/export-pumpfun-sheet.ts).
Run with Windows Python (has openpyxl):  python scripts\\build-pumpfun-workbook.py
"""
import json, sys
from pathlib import Path
import openpyxl.workbook.workbook as wbmod
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
ARIAL = Font(name='Arial', size=10)
wbmod.DEFAULT_FONT = ARIAL
from openpyxl import Workbook
from openpyxl.cell import WriteOnlyCell
from openpyxl.utils import get_column_letter
from openpyxl.comments import Comment

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'data/analysis/pumpfun-coins.ndjson'
OUT = ROOT / 'data/analysis/HypedCoin-pumpfun-coins.xlsx'
rows = [json.loads(l) for l in SRC.read_text(encoding='utf-8').splitlines() if l.strip()]
N = len(rows); LAST = N + 1

# Raw export order (scripts/export-pumpfun-sheet.ts)
RAW = ['mint','name','symbol','day','created','hour','mayhem','creatorCoins','devBuy','solUsd','launchMc',
       'mc1','mc5','mc15','mc30','mc60','mc120','mc240','mc360','mc720','mc1440',
       'peak','peakMin','low','dbl','x5','x10','trade','grad','gradMin',
       'bp5','rs5','tx5','soc5','sg',
       'v0peak','v0min','v0entry','v0dbl','v0trade','v1tier','v1min','v1entry','v1dbl','v1trade']
assert len(RAW) == len(rows[0]), (len(RAW), len(rows[0]))
SOL, PCT, USD, INT, DEC = '#,##0.00', '0.0%', '$#,##0', '0', '0.0'
INTV = [('15','mc15'),('30','mc30'),('60','mc60'),('120','mc120'),('240','mc240'),('360','mc360'),('720','mc720'),('1440','mc1440')]
LBL = {'15':'15 min','30':'30 min','60':'1 h','120':'2 h','240':'4 h','360':'6 h','720':'12 h','1440':'24 h'}
# (key, header, kind: raw key or formula template, number format, width, description)
COLS = [
 ('mint','Token address','raw',None,46,'Solana mint address of the token.'),
 ('name','Name','raw',None,22,'Token name at launch.'),
 ('symbol','Symbol','raw',None,10,'Ticker at launch.'),
 ('day','Study day','raw',INT,7,'Study day (1 = 9 Dec 2026 UTC). Days 1-4 tuning (rules learned here); days 5-8 held out.'),
 ('period','Period','=IF({day}<=4,"Tuning","Held-out")',None,10,'Tuning (days 1-4) or Held-out (days 5-8).'),
 ('created','Created (UTC)','raw',None,19,'Launch time, UTC.'),
 ('hour','Hour (UTC)','raw',INT,7,'Launch hour of day, UTC.'),
 ('mayhem','Mayhem mode (1=yes)','raw',INT,8,'1 if launched in pump.fun mayhem mode.'),
 ('creatorCoins','Creator coins','raw',INT,8,'Tokens this creator had launched while the recorder ran, including this one (1 = first seen).'),
 ('devBuy','Dev buy (SOL)','raw',SOL,9,"SOL the creator bought at launch."),
 ('solUsd','SOL price (USD)','raw','$#,##0.00',9,'SOL price in USD at the first snapshot (to convert SOL market caps to USD).'),
 ('launchMc','Launch mcap (SOL)','raw',SOL,11,'Market cap at launch, in SOL.'),
] + [(k, f'Mcap {lab} (SOL)','raw',SOL,11,f'Market cap {lab} after launch, in SOL (last recorded value at that moment).') for k,lab in
     [('mc1','1 min'),('mc5','5 min'),('mc15','15 min'),('mc30','30 min'),('mc60','1 h'),('mc120','2 h'),('mc240','4 h'),('mc360','6 h'),('mc720','12 h'),('mc1440','24 h')]] + [
 ('usd5','Mcap 5 min (USD)','={mc5}*{solUsd}',USD,11,'Market cap at 5 min in USD = SOL mcap x SOL price.'),
] + [(f'ch{m}', f'Change 5 min -> {LBL[m]}', f'=IF(AND(ISNUMBER({{mc5}}),{{mc5}}>0,ISNUMBER({{{k}}})),{{{k}}}/{{mc5}}-1,"")', PCT, 10,
      f'Percent change in market cap from the 5-minute mark (the study entry) to {LBL[m]} after launch.') for m,k in INTV] + [
 ('peak','Peak mcap within 24 h (SOL)','raw',SOL,12,'Highest market cap in the 24 h after the 5-minute mark.'),
 ('peakX','Peak multiple vs 5 min','=IF(AND(ISNUMBER({mc5}),{mc5}>0),{peak}/{mc5},"")','0.00"x"',9,'Peak / 5-minute market cap. 2.00x = doubled.'),
 ('peakMin','Minutes to peak','raw',DEC,8,'Minutes from launch to that peak.'),
 ('low','Low before peak (SOL)','raw',SOL,11,'Lowest market cap between the 5-minute mark and the peak.'),
 ('dip','Worst dip before peak','=IF(AND(ISNUMBER({mc5}),{mc5}>0),{low}/{mc5}-1,"")',PCT,9,'How far it fell below the 5-minute value before reaching its peak (0% = never below).'),
 ('dbl','Doubled in 24 h (1=yes)','raw',INT,8,'1 if market cap reached 2x the 5-minute value within 24 h.'),
 ('x5','5x in 24 h','raw',INT,7,'1 if it reached 5x the 5-minute value within 24 h.'),
 ('x10','10x in 24 h','raw',INT,7,'1 if it reached 10x the 5-minute value within 24 h.'),
 ('trade','Trade return (buy at 5 min)','raw',PCT,10,'Simple trade bought at 5 min: sell at 2x or at -50%, otherwise at 24 h; 2% cost each side.'),
 ('grad','Graduated (1=yes)','raw',INT,8,'1 if it filled its bonding curve and moved to a trading pool.'),
 ('gradMin','Minutes to graduate','raw',DEC,8,'Minutes from launch to graduation.'),
 ('bp5','Curve % full at 5 min','raw',DEC,8,'Bonding-curve progress (0-100) at 5 min.'),
 ('rs5','SOL in curve at 5 min','raw',SOL,9,'SOL in the bonding curve at 5 min.'),
 ('tx5','Trades/min at 5 min','raw',DEC,8,'Trades per minute at 5 min (blank = not measured yet).'),
 ('soc5','Social links','raw',INT,7,'Number of social links (website, Telegram, X) on the token page; blank = not read.'),
 ('sg','Safety grade','raw',None,8,'Safety check grade (green / yellow / red) from mint/freeze authority and holder concentration; blank = not checked.'),
 ('v0peak','Old score: highest','raw',INT,8,'Highest pf-hype-0 score the coin reached (0-100).'),
 ('v0min','Old score 70+: minute','raw',DEC,8,'Minutes from launch to the first pf-hype-0 score of 70 or more (the Study I signal).'),
 ('v0entry','Old score 70+: entry mcap (SOL)','raw',SOL,11,'Market cap 60 s after that signal (entry).'),
 ('v0dbl','Old score 70+: doubled','raw',INT,8,'1 if the coin reached 2x that entry within 24 h.'),
 ('v0trade','Old score 70+: trade return','raw',PCT,10,'Trade from that entry: sell at 2x or -50%, else 24 h; 2% cost each side.'),
 ('v1tier','New score: highest tier','raw',INT,8,'Highest pf-hype-1 tier reached (95/90/80/60; 0 = never).'),
 ('v1min','New score: minute','raw',DEC,8,'Minutes from launch to the first time it reached that highest tier.'),
 ('v1entry','New score: entry mcap (SOL)','raw',SOL,11,'Market cap 60 s after that signal (entry).'),
 ('v1dbl','New score: doubled','raw',INT,8,'1 if the coin reached 2x that entry within 24 h.'),
 ('v1trade','New score: trade return','raw',PCT,10,'Trade from that entry: sell at 2x or -50%, else 24 h; 2% cost each side.'),
 ('normal','Normal size (5-min mcap >= 1 SOL)','=IF(AND(ISNUMBER({mc5}),{mc5}>=1),1,0)',INT,9,'1 if worth at least 1 SOL at 5 min. About 9% of coins sit on unusual custom curves worth far less; their multiples are extreme and not realistically tradable.'),
]
LET = {c[0]: get_column_letter(i+1) for i,c in enumerate(COLS)}
RAWI = {k:i for i,k in enumerate(RAW)}
def rng(k): return f"Coins!${LET[k]}$2:${LET[k]}${LAST}"

wb = Workbook(write_only=True)
HDR_FONT = Font(name='Arial', size=10, bold=True, color='FFFFFF')
HDR_FILL = PatternFill('solid', fgColor='1F3864')
WRAP = Alignment(wrap_text=True, vertical='top')

# ---------- Coins ----------
ws = wb.create_sheet('Coins')
for i,c in enumerate(COLS): ws.column_dimensions[get_column_letter(i+1)].width = c[4]
ws.freeze_panes = 'D2'
ws.auto_filter.ref = f"A1:{get_column_letter(len(COLS))}{LAST}"
hdr = []
for c in COLS:
    cell = WriteOnlyCell(ws, value=c[1]); cell.font = HDR_FONT; cell.fill = HDR_FILL; cell.alignment = Alignment(wrap_text=True, vertical='center')
    hdr.append(cell)
ws.append(hdr)
fmt_cache = {}
for r_i, raw in enumerate(rows, start=2):
    out = []
    for key, _, kind, nf, _, _ in COLS:
        if kind == 'raw': v = raw[RAWI[key]]
        else: v = kind.format(**{k: f"{LET[k]}{r_i}" for k in LET})
        if nf is None and not (isinstance(v,str) and v.startswith('=')): out.append(v); continue
        cell = WriteOnlyCell(ws, value=v); cell.font = ARIAL
        if nf: cell.number_format = nf
        out.append(cell)
    ws.append(out)

# ---------- Summary ----------
sm = wb.create_sheet('Summary', 0)
for col,w in zip('ABCDEFGH',[44,11,11,11,11,11,13,60]): sm.column_dimensions[col].width = w
BOLD = Font(name='Arial', size=10, bold=True); TITLE = Font(name='Arial', size=14, bold=True); SUB = Font(name='Arial', size=11, bold=True, color='1F3864')
INFILL = PatternFill('solid', fgColor='FFFF00'); BLUE = Font(name='Arial', size=10, color='0000FF')
def C(v, font=ARIAL, nf=None, fill=None, al=None):
    c = WriteOnlyCell(sm, value=v); c.font = font
    if nf: c.number_format = nf
    if fill: c.fill = fill
    if al: c.alignment = al
    return c
r = 0
def add(cells): 
    global r; sm.append(cells); r += 1
def head(title, note=''):
    add([]); add([C(title, SUB)])
    if note: add([C(note, ARIAL, al=Alignment(wrap_text=False))])
    add([C(h, HDR_FONT, fill=HDR_FILL, al=Alignment(wrap_text=True)) for h in ['Group','Coins','Doubled','Doubled %','5x %','10x %','Trade win %','How the group is defined']])
def line(label, crit, dbl='dbl', trade='trade', x5=True, note=''):
    """crit: list of (key, criterion-formula-string). Counts coins with a measured outcome."""
    cs = ''.join(f",{rng(k)},{v}" for k,v in crit)
    n = f'=COUNTIFS({rng(dbl)},"<>"{cs})'
    rr = r + 1
    d = f'=COUNTIFS({rng(dbl)},1{cs})'
    add([C(label), C(n, nf='#,##0'), C(d, nf='#,##0'), C(f'=IF(B{rr}=0,"n/a",C{rr}/B{rr})', nf=PCT),
         C(f'=IF(B{rr}=0,"n/a",COUNTIFS({rng("x5")},1{cs})/B{rr})', nf=PCT) if x5 else C('-'),
         C(f'=IF(B{rr}=0,"n/a",COUNTIFS({rng("x10")},1{cs})/B{rr})', nf=PCT) if x5 else C('-'),
         C(f'=IF(B{rr}=0,"n/a",COUNTIFS({rng(trade)},">0"{cs})/B{rr})', nf=PCT), C(note)])

add([C('HypedCoin: pump.fun coins, Study I (9-17 Dec 2026)', TITLE)])
add([C(f'{N:,} coins followed for a full 24 hours. One row per coin on the Coins tab; every number below is a live formula over that tab.')])
add([C('"Doubled" = reached 2x the entry price within 24 h. Unless a row says otherwise, entry is the 5-minute mark after launch.')])
add([C('Trade win % = share of simple trades (sell at 2x or -50%, else after 24 h; 2% cost each side) that made money.')])

head('1. All coins')
line('All coins', [], note='Every coin bought at 5 minutes: the base rate any signal must beat.')
line('Tuning days 1-4', [('period','"Tuning"')], note='Days the new score was learned on.')
line('Held-out days 5-8', [('period','"Held-out"')], note='Days used for the backtest.')
line('Normal size only (5-min mcap >= 1 SOL)', [('normal','1')], note='Excludes unusual custom-curve coins.')

head('2. New score (pf-hype-1): highest tier reached', 'Entry 60 s after the coin first reached its highest tier. Rules are on the "Score rules" tab.')
for t in (95,90,80,60):
    line(f'Highest tier {t}', [('v1tier',str(t))], dbl='v1dbl', trade='v1trade', x5=False, note='Doubled / trade measured from the signal entry.')
    line(f'   held-out days only', [('v1tier',str(t)),('period','"Held-out"')], dbl='v1dbl', trade='v1trade', x5=False)
line('Never reached a tier (bought at 5 min)', [('v1tier','0')], note='For comparison.')

head('3. Old score (pf-hype-0)', 'Entry 60 s after the first score of 70 or more (the Study I signal).')
line('Old score reached 70+', [('v0peak','">=70"')], dbl='v0dbl', trade='v0trade', x5=False)
line('   held-out days only', [('v0peak','">=70"'),('period','"Held-out"')], dbl='v0dbl', trade='v0trade', x5=False)

head('4. Traits at 5 minutes (bought at 5 min)')
for lab,crit,note in [
  ('Bonding curve 40%+ full', [('bp5','">=40"')], ''),
  ('Bonding curve 10%+ full', [('bp5','">=10"')], ''),
  ('Curve under 1% full (almost no buying)', [('bp5','"<1"')], ''),
  ('15+ SOL in the curve', [('rs5','">=15"')], ''),
  ('Price up 50%+ since launch', [('mc5','">0"'),('launchMc','">0"')], 'Use the filter on the Coins tab for exact multiples; see row note.'),
  ('Mayhem mode', [('mayhem','1')], ''),
  ('Standard (not mayhem)', [('mayhem','0')], ''),
  ('Has at least one social link', [('soc5','">=1"')], ''),
  ("Creator's first coin", [('creatorCoins','1')], ''),
  ('Creator with 23+ coins (serial launcher)', [('creatorCoins','">=23"')], ''),
  ('Safety grade green', [('sg','"green"')], ''),
  ('Safety grade yellow', [('sg','"yellow"')], ''),
  ('Safety grade red', [('sg','"red"')], ''),
]:
    if lab.startswith('Price up'): continue
    line(lab, crit, note=note)

head('5. By study day')
for d in range(1,9): line(f'Day {d}', [('day',str(d))])
head('6. By launch hour (UTC)')
for h in range(24): line(f'{h:02d}:00-{h:02d}:59', [('hour',str(h))])

add([]); add([C('7. Try your own rule (edit the yellow cells)', SUB)])
add([C('Coins bought at 5 minutes that meet every condition. Leave a minimum at 0 or a maximum at 9999 to switch it off.')])
inputs = [('Minimum curve % full at 5 min', 40, 'bp5', '">="'), ('Minimum SOL in curve at 5 min', 0, 'rs5', '">="'),
          ('Maximum creator coins', 9999, 'creatorCoins', '"<="'), ('Exclude mayhem coins (1 = yes, 0 = no)', 1, None, None),
          ('Minimum social links', 0, 'soc5', '">="')]
first = r + 1
for lab,v,_,_ in inputs: add([C(lab), C(v, BLUE, fill=INFILL)])
crit = (f",{rng('bp5')},\">=\"&B{first},{rng('rs5')},\">=\"&B{first+1},{rng('creatorCoins')},\"<=\"&B{first+2},"
        f"{rng('mayhem')},\"<=\"&(1-B{first+3})")
soc_n = f'IF(B{first+4}>0,COUNTIFS({rng("dbl")},"<>"{crit},{rng("soc5")},">="&B{first+4}),COUNTIFS({rng("dbl")},"<>"{crit}))'
soc_d = f'IF(B{first+4}>0,COUNTIFS({rng("dbl")},1{crit},{rng("soc5")},">="&B{first+4}),COUNTIFS({rng("dbl")},1{crit}))'
add([C('Coins matching', BOLD), C('='+soc_n, BOLD, '#,##0')]); rn = r
add([C('Of those, doubled', BOLD), C('='+soc_d, BOLD, '#,##0')]); rd = r
add([C('Doubled %', BOLD), C(f'=IF(B{rn}=0,"n/a",B{rd}/B{rn})', BOLD, PCT)])
add([C('Base rate (all coins)', BOLD), C(f'=COUNTIFS({rng("dbl")},1)/COUNTIFS({rng("dbl")},"<>")', BOLD, PCT)])
sm.freeze_panes = 'A2'

# ---------- Score rules ----------
sr = wb.create_sheet('Score rules')
sr.column_dimensions['A'].width = 10; sr.column_dimensions['B'].width = 110
def S(v, f=ARIAL): c = WriteOnlyCell(sr, value=v); c.font = f; c.alignment = Alignment(wrap_text=True, vertical='top'); return c
for row in [
  [S('pf-hype-1 rules (frozen 18 Dec 2026, commit 16cfe13). Learned on days 1-4 only. The score is the highest tier whose rule holds at that moment.', BOLD)],
  [], [S('Tier', HDR_FONT), S('All conditions must hold at the same moment', HDR_FONT)],
  [S(95), S('At least 70.4 SOL in the curve; price up at least 2.33x in the last minute and 6.23x in the last 5 minutes; creator has launched no more than 22 tokens')],
  [S(90), S('Price up at least 6.23x in the last 5 minutes; at least 51.4 SOL bought in the last 5 minutes and 15.7 SOL in the last minute; creator has launched no more than 22 tokens')],
  [S(80), S("At least 34.9 SOL in the curve; price up at least 2.12x in the last 5 minutes and 1.18x in the last minute; creator's launch buy no more than 10.3 SOL")],
  [S(60), S('Bonding curve at least 59% full; price not down more than 14% over the last 5 minutes; not collapsed from its peak')],
  [], [S('Backtest on held-out days 5-8 (entry at first time the score reached at least the tier):', BOLD)],
  [S('95+'), S('103 signals (34/day): 43.7% doubled [34.5-53.3%]; old score at the same count 30.7%; base 1.9%')],
  [S('90+'), S('243 signals (81/day): 34.2% doubled; old score 27.9%')],
  [S('80+'), S('604 signals (201/day): 29.8% doubled; old score 28.1%')],
  [S('60+'), S('1,441 signals (480/day): 24.4% doubled; old score 19.8%')],
  [], [S('Note: the Summary tab groups coins by the HIGHEST tier they reached, entering when they first reached it, so its "tier 90" row excludes coins that went on to 95. The backtest rows above use "this tier or higher", so the figures differ slightly. Source: data/analysis/pfhype1-days5-8.md.')],
]: sr.append(row)

# ---------- Guide ----------
gd = wb.create_sheet('Column guide')
gd.column_dimensions['A'].width = 8; gd.column_dimensions['B'].width = 34; gd.column_dimensions['C'].width = 110
def G(v, f=ARIAL): c = WriteOnlyCell(gd, value=v); c.font = f; c.alignment = Alignment(wrap_text=True, vertical='top'); return c
gd.append([G('Column', HDR_FONT), G('Header', HDR_FONT), G('Meaning', HDR_FONT)])
for c in COLS: gd.append([G(LET[c[0]]), G(c[1]), G(c[5] + (' (formula)' if c[2] != 'raw' else ''))])
gd.append([]); 
for t in ['Data notes:',
  'Source: HypedCoin recorder (pump.fun live feed + on-chain reads), Study I, 9-17 Dec 2026 UTC. Only coins with a complete 24 h follow-up that does not overlap a recording incident are included.',
  'Market caps are in SOL (multiply by SOL price for USD). A blank means no value was recorded at that moment.',
  'Values are snapshots taken every minute for the first hour, then every 5 minutes, so very short spikes between snapshots are not seen.',
  'Entry 60 s after a signal is a realistic delay; real fills on thin curves will be worse than these figures.',
  'Nothing here guarantees future results; pump.fun conditions change week to week.']:
    gd.append([G(''), G(t, BOLD if t.endswith(':') else ARIAL)])

wb.save(OUT)
print(OUT, N)
