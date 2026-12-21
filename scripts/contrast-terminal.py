"""WCAG contrast for the terminal theme tokens (docs/design/TERMINAL_TOKENS.md). Run: python3 scripts/contrast-terminal.py"""
import sys

LEVELS = [('bg', '#0A0C0F'), ('bg-2', '#0D1014'), ('surface', '#101318'), ('surface-hover', '#151A21'), ('raised', '#1A1F27')]
TEXT = [('text', '#E6E9ED'), ('text-2', '#C3C9D1'), ('muted', '#8A93A0'), ('faint', sys.argv[1] if len(sys.argv) > 1 else '#808996'),
        ('up', '#2EBD85'), ('down', '#F6465D'), ('signal', '#D7FF3A'), ('warn', '#F0B429')]
BORDERS = [('line', '#1C2128'), ('line-strong', '#2A313B'), ('line-input', '#646E7C'), ('grid (chart)', '#151A20'), ('focus (signal)', '#D7FF3A')]

def lum(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

def ratio(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)

def mix(fg, bg, a):
    f = [int(fg[i:i + 2], 16) for i in (1, 3, 5)]
    b = [int(bg[i:i + 2], 16) for i in (1, 3, 5)]
    return '#' + ''.join(f'{round(b[i] + (f[i] - b[i]) * a):02X}' for i in range(3))

head = '| Token | Colour | ' + ' | '.join(f'{n} `{c}`' for n, c in LEVELS) + ' | Need |'
print(head); print('|' + '---|' * (len(LEVELS) + 3))
for n, c in TEXT:
    rs = [ratio(c, b) for _, b in LEVELS]
    print(f'| {n} | `{c}` | ' + ' | '.join(f"{r:.1f}{'' if r >= 4.5 else ' ✕'}" for r in rs) + ' | 4.5 text |')
for n, c in BORDERS:
    rs = [ratio(c, b) for _, b in LEVELS]
    print(f'| {n} | `{c}` | ' + ' | '.join(f"{r:.1f}{'' if r >= 3 else ' ·'}" for r in rs) + ' | 3.0 if it alone marks a control |')
print()
print('Flash tints (22% of up/down over the card / row), text drawn on top:')
for base_n, base in [('surface', '#101318'), ('bg-2', '#0D1014'), ('bg', '#0A0C0F')]:
    for tn, tc in [('up', '#2EBD85'), ('down', '#F6465D')]:
        m = mix(tc, base, 0.22)
        print(f'  {tn} tint on {base_n} = {m}: text {ratio("#E6E9ED", m):.1f}, text-2 {ratio("#C3C9D1", m):.1f}, muted {ratio("#8A93A0", m):.1f}, up {ratio("#2EBD85", m):.1f}, down {ratio("#F6465D", m):.1f}')
print('Tags (12% / 10% tint over surface), text in the same hue:')
for n, t, a in [('down', '#F6465D', .12), ('warn', '#F0B429', .12), ('up', '#2EBD85', .12), ('signal', '#D7FF3A', .10)]:
    m = mix(t, '#101318', a); print(f'  {n} tag {m}: {ratio(t, m):.1f}')
print('Flash tints in use: 22% behind plain-text values (text / text-2 only); 14% behind rows with coloured or muted text:')
for base_n, base in [('surface', '#101318'), ('bg-2', '#0D1014')]:
    for tn, tc in [('up', '#2EBD85'), ('down', '#F6465D')]:
        m = mix(tc, base, 0.14)
        print(f'  14% {tn} on {base_n} = {m}: muted {ratio("#8A93A0", m):.1f}, faint {ratio("#808996", m):.1f}, up {ratio("#2EBD85", m):.1f}, down {ratio("#F6465D", m):.1f}, warn {ratio("#F0B429", m):.1f}')
print('Primary button: bg-text on signal', f"{ratio('#0A0C0F', '#D7FF3A'):.1f}")
print('Selected-row tint (signal 8% on surface):', mix('#D7FF3A', '#101318', 0.08), f"text {ratio('#E6E9ED', mix('#D7FF3A', '#101318', 0.08)):.1f}")
