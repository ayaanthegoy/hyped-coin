def lum(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    c=[x/12.92 if x<=0.03928 else ((x+0.055)/1.055)**2.4 for x in c]
    return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]
def cr(a,b):
    la,lb=sorted([lum(a),lum(b)],reverse=True); return (la+0.05)/(lb+0.05)
cur={'bg ink-950':'#0b0c0f','surface ink-900':'#111317','ink-800':'#1a1d23'}
curtext={'ink-100 text':'#e9ebee','ink-300':'#b4b9c2','ink-400 muted':'#8b909a','slate-500 hint':'#6b707a','blue-500 accent':'#4c7cf0','rose-300':'#fda4af','amber-300':'#fcd34d','emerald-400':'#32d583'}
print('CURRENT')
for tn,t in curtext.items(): print(f'  {tn:<16}'+'  '.join(f'{bn}: {cr(t,b):.2f}' for bn,b in cur.items()))
print('  input border ink-600 #333842 vs ink-900:', round(cr('#333842','#111317'),2), '| white on blue-500 button:', round(cr('#ffffff','#4c7cf0'),2))
import json
T={
 'dark':{'bg':'#0e1014','surface':'#15181d','surface-2':'#1c2027','text':'#e8eaed','text-muted':'#b0b6bf','text-subtle':'#959ca7','accent-text':'#7aa7ff','accent':'#3567d6','on-accent':'#ffffff','danger':'#ff8a80','warning':'#f0b94a','success':'#5fd38a','border':'#2a2f37','border-strong':'#6b7380','focus':'#8ab4ff'},
 'light':{'bg':'#f6f7f9','surface':'#ffffff','surface-2':'#eef0f3','text':'#14171c','text-muted':'#454c56','text-subtle':'#5b636e','accent-text':'#1f4fb8','accent':'#2456c4','on-accent':'#ffffff','danger':'#b42318','warning':'#8a5300','success':'#18794e','border':'#dfe3e8','border-strong':'#7d8590','focus':'#1f4fb8'},
}
json.dump(T,open('/dev/null','w'),indent=1)
for th,c in T.items():
    print('PROPOSED',th)
    for t in ['text','text-muted','text-subtle','accent-text','danger','warning','success']:
        print(f'  {t:<12}'+'  '.join(f"{b}: {cr(c[t],c[b]):.2f}" for b in ['bg','surface','surface-2']))
    print(f"  on-accent/accent {cr(c['on-accent'],c['accent']):.2f} | border-strong vs surface {cr(c['border-strong'],c['surface']):.2f} vs bg {cr(c['border-strong'],c['bg']):.2f} | focus vs bg {cr(c['focus'],c['bg']):.2f} vs surface {cr(c['focus'],c['surface']):.2f} | border(decor) vs surface {cr(c['border'],c['surface']):.2f}")
