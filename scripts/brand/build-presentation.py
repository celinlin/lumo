"""Builds brand/presentation/index.html (Sprint 1 review) with the real logo SVGs inlined. Run: python3 scripts/brand/build-presentation.py"""
import re, json
def svg(p, cls=''):
    s = open(p).read().strip()
    s = re.sub(r'<title>.*?</title>', '', s)
    return s.replace('<svg ', f'<svg class="{cls}" aria-hidden="true" ', 1)
def raw_paths(p):  # (word d, dot d, viewBox)
    s = open(p).read(); ds = re.findall(r' d="([^"]+)"', s); vb = re.search(r'viewBox="([^"]+)"', s).group(1)
    return {'w': ds[0], 'p': ds[1], 'vb': vb}
L = 'brand/logo'
dirs = {k: raw_paths(f'{L}/{k}/lumo-{k}-noir.svg') for k in 'abc'}
icons = {'a': svg(f'{L}/icons/icon-a-wordmark.svg'), 'b': svg(f'{L}/icons/icon-b-l-point.svg'), 'c': svg(f'{L}/icons/icon-c-o-point.svg')}
anim = open(f'{L}/c/lumo-c-anime.svg').read()
anim = re.sub(r'<title>.*?</title>', '', anim).replace('<rect', '<rect fill-opacity="0"', 1).replace('<svg ', '<svg class="heroLogo" aria-label="lumo." ', 1)
fav = {'a': icons['a'], 'b': icons['b'], 'c': svg(f'{L}/icons/icon-c-point.svg')}
html = open('scripts/brand/presentation.template.html').read()
html = html.replace('/*DIRS*/', json.dumps(dirs)).replace('<!--ANIM-->', anim)
html = html.replace('/*ICONS*/', json.dumps(icons)).replace('/*FAV*/', json.dumps(fav))
open('brand/presentation/index.html', 'w').write(html)
print('ok', len(html))
