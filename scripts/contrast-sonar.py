"""WCAG contrast of the Sonar tokens (web/src/index.css). Text needs 4.5:1; controls, focus and radar marks 3:1.
Run: python3 scripts/contrast-sonar.py"""

def lum(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    c = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

def cr(a, b):
    la, lb = sorted([lum(a), lum(b)], reverse=True); return (la + 0.05) / (lb + 0.05)

T = {
    'dark': {
        'bg': '#04080a', 'surface': '#060d0b', 'surface-2': '#0a1712', 'radar': '#06110b', 'signal-soft': '#071a10',
        'text': '#dcefe6', 'muted': '#9cc2b0', 'subtle': '#7fa894', 'signal': '#4dffa6', 'on-signal': '#03140b',
        'warn-text': '#ffd27a', 'danger-text': '#ff8a93', 'warn': '#ffc24d', 'danger': '#ff5d6a', 'neutral-blip': '#4f8a6e',
        'line': '#12261c', 'ring': '#1f4a33', 'control': '#3f7a5e', 'focus': '#4dffa6',
    },
    'light': {
        'bg': '#f3f7f5', 'surface': '#ffffff', 'surface-2': '#e8f0ec', 'radar': '#e6f1eb', 'signal-soft': '#e3f5ec',
        'text': '#0b1a13', 'muted': '#34503f', 'subtle': '#4a6658', 'signal': '#07663b', 'on-signal': '#ffffff', 'signal-fill': '#0a7a45',
        'warn-text': '#8a5300', 'danger-text': '#b42318', 'warn': '#a86b00', 'danger': '#d12c3a', 'neutral-blip': '#5f7f70',
        'line': '#d5e2db', 'ring': '#a9c7b7', 'control': '#6f8c7e', 'focus': '#0a6b3d',
    },
}

ok = True
for th, c in T.items():
    print(f'\n{th.upper()}')
    print('  Text (needs 4.5)')
    for t in ['text', 'muted', 'subtle', 'signal', 'warn-text', 'danger-text']:
        vals = {b: cr(c[t], c[b]) for b in ['bg', 'surface', 'surface-2', 'radar', 'signal-soft']}
        bad = [b for b, v in vals.items() if v < 4.5]
        ok &= not bad
        print(f'    {t:<12}' + '  '.join(f'{b} {v:5.2f}' for b, v in vals.items()) + ('   FAIL ' + ','.join(bad) if bad else ''))
    pairs = [
        ('on-signal on signal (button)', c['on-signal'], c.get('signal-fill', c['signal']), 4.5),
        ('control border vs surface', c['control'], c['surface'], 3), ('control border vs bg', c['control'], c['bg'], 3),
        ('focus vs bg', c['focus'], c['bg'], 3), ('focus vs surface', c['focus'], c['surface'], 3),
        ('signal blip vs radar', c.get('signal-fill', c['signal']), c['radar'], 3), ('danger blip vs radar', c['danger'], c['radar'], 3),
        ('warn blip vs radar', c['warn'], c['radar'], 3), ('neutral blip vs radar', c['neutral-blip'], c['radar'], 3),
        ('danger border vs surface', c['danger'], c['surface'], 3), ('signal border vs surface', c['signal'], c['surface'], 3),
        ('ring (decorative) vs radar', c['ring'], c['radar'], 0), ('line (decorative) vs surface', c['line'], c['surface'], 0),
    ]
    print('  Non-text (needs 3; decorative 0)')
    for name, a, b, need in pairs:
        v = cr(a, b); ok &= v >= need
        print(f'    {name:<30} {v:5.2f}' + ('   FAIL' if v < need else ''))
print('\nALL PASS' if ok else '\nSOME FAIL')
