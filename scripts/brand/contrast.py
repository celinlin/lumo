"""WCAG 2.1 contrast for the Lumo palette. Run: python3 scripts/brand/contrast.py  (writes brand/tokens/contrast.json)"""
import json, itertools, os
def lum(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    c = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
def ratio(a, b):
    la, lb = sorted([lum(a), lum(b)], reverse=True); return round((la + 0.05) / (lb + 0.05), 2)
def verdict(r):
    return 'AAA' if r >= 7 else 'AA' if r >= 4.5 else 'AA-large/UI' if r >= 3 else 'FAIL'
BRAND = {'vermillon': '#F34225', 'noir': '#141414', 'blanc-casse': '#F5F4EE', 'blanc': '#FFFFFF'}
GREY = {'gris-900': '#141414', 'gris-800': '#262624', 'gris-700': '#3A3A37', 'gris-600': '#55544F', 'gris-500': '#6F6E68',
        'gris-400': '#97968F', 'gris-300': '#C2C1BA', 'gris-200': '#DCDBD4', 'gris-100': '#E9E8E1', 'gris-50': '#F5F4EE'}
SEM = {'succes': '#1E6B45', 'erreur': '#B0182F', 'avertissement': '#8A5300', 'information': '#2356A8',
       'succes-dark': '#5CC28C', 'erreur-dark': '#FF7A8A', 'avertissement-dark': '#F2B53C', 'information-dark': '#8DB4FF',
       'vermillon-ink': '#C3301A'}
ALL = {**BRAND, **GREY, **SEM}
out = []
grounds = ['blanc-casse', 'blanc', 'noir', 'vermillon', 'gris-800', 'gris-100']
for fg, bg in itertools.product(ALL, grounds):
    if ALL[fg].upper() == ALL[bg].upper(): continue
    r = ratio(ALL[fg], ALL[bg]); out.append({'fg': fg, 'fgHex': ALL[fg], 'bg': bg, 'bgHex': ALL[bg], 'ratio': r, 'verdict': verdict(r)})
os.makedirs('brand/tokens', exist_ok=True)
json.dump(out, open('brand/tokens/contrast.json', 'w'), indent=1, ensure_ascii=False)
for row in out:
    if row['bg'] in ('blanc-casse', 'noir', 'vermillon', 'blanc'):
        print(f"{row['fg']:20} on {row['bg']:12} {row['ratio']:5}  {row['verdict']}")
