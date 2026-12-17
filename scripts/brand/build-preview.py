"""Builds brand/preview/index.html (platform preview) with logo C inlined. Run: python3 scripts/brand/build-preview.py"""
import re, os
s = open('brand/logo/c/lumo-c-noir.svg').read(); w, p = re.findall(r' d="([^"]+)"', s)[:2]
h = open('scripts/brand/preview.template.html').read().replace('/*W*/', w).replace('/*P*/', p)
os.makedirs('brand/preview', exist_ok=True); open('brand/preview/index.html', 'w').write(h); print('ok', len(h))
