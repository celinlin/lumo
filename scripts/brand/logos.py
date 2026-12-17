"""Lumo logo research — three directions as outlined SVG paths (no live font).
Run: python3 scripts/brand/logos.py   → brand/logo/**.svg
A: Swiss wordmark from Inter Display SemiBold outlines (SIL OFL), tracked tight.
B: Custom geometric lettering, monoline, 'u' and 'm' share one stem (connection).
C: Motion identity, the full stop is a disc as large as the 'o': empty circle = possibility, full disc = match.
"""
import os, math
import pathops
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.recordingPen import DecomposingRecordingPen

V, N, OW, W = '#F34225', '#141414', '#F5F4EE', '#FFFFFF'
OUT = 'brand/logo'

# ---------- geometry helpers (y down; baseline y=100, x-height y=0) ----------
def P(): return pathops.Path()
def rect(x0, y0, x1, y1):
    p = P(); p.moveTo(x0, y0); p.lineTo(x1, y0); p.lineTo(x1, y1); p.lineTo(x0, y1); p.close(); return p
def disc(cx, cy, r, seg=96):
    p = P()
    # 4 cubic arcs
    k = 0.5522847498 * r
    p.moveTo(cx + r, cy)
    p.cubicTo(cx + r, cy + k, cx + k, cy + r, cx, cy + r)
    p.cubicTo(cx - k, cy + r, cx - r, cy + k, cx - r, cy)
    p.cubicTo(cx - r, cy - k, cx - k, cy - r, cx, cy - r)
    p.cubicTo(cx + k, cy - r, cx + r, cy - k, cx + r, cy)
    p.close(); return p
def union(*ps):
    out = P()
    for p in ps: out = pathops.op(out, p, pathops.PathOp.UNION)
    return out
def diff(a, b): return pathops.op(a, b, pathops.PathOp.DIFFERENCE)
def ring(cx, cy, ro, ri): return diff(disc(cx, cy, ro), disc(cx, cy, ri))
def half_ring(cx, cy, ro, ri, top=True):
    r = ring(cx, cy, ro, ri)
    clip = rect(cx - ro - 1, cy - ro - 1, cx + ro + 1, cy) if top else rect(cx - ro - 1, cy, cx + ro + 1, cy + ro + 1)
    return pathops.op(r, clip, pathops.PathOp.INTERSECTION)
def d(p):
    s = []
    f = lambda q: f"{q[0]:.2f} {q[1]:.2f}"
    for verb, pts in p:
        v = verb.name
        if v == 'MOVE': s.append('M' + f(pts[0]))
        elif v == 'LINE': s.append('L' + f(pts[0]))
        elif v == 'CUBIC': s.append('C' + ' '.join(f(q) for q in pts))
        elif v == 'QUAD': s.append('Q' + ' '.join(f(q) for q in pts))
        elif v == 'CONIC': s.append('L' + f(pts[-1]))
        elif v == 'CLOSE': s.append('Z')
    return ''.join(s)
def bounds(p): return p.bounds  # (xMin, yMin, xMax, yMax)

S = 22  # stroke
def letter_l(x): return rect(x, -52, x + S, 100)
def letter_u(x, spur=True):
    ro = 52; cx = x + ro
    shapes = [rect(x, 0, x + S, 48), rect(x + 2 * ro - S, 0 if spur else 0, x + 2 * ro, 100 if spur else 48),
              half_ring(cx, 48, ro, ro - S, top=False)]
    return union(*shapes), x + 2 * ro
def letter_m(x, first_stem=True):
    ro = 42
    a1 = half_ring(x + ro, 42, ro, ro - S, top=True)
    a2 = half_ring(x + 2 * ro - S + ro, 42, ro, ro - S, top=True)
    parts = [a1, a2, rect(x + 2 * ro - S, 42, x + 2 * ro, 100), rect(x + 4 * ro - 2 * S, 42, x + 4 * ro - S, 100)]
    if first_stem: parts.append(rect(x, 0, x + S, 100))  # flat top-left spur, like a geometric m
    return union(*parts), x + 4 * ro - S
def letter_o(x):
    ro = 51; return ring(x + ro, 50, ro, ro - S - 1), x + 2 * ro

def direction_b():
    g = 18
    l = letter_l(0)
    u, ux = letter_u(S + g)               # u right stem x [ux-S, ux], full height: shared stem
    m, mx = letter_m(ux - S, first_stem=True)  # m starts ON the u's right stem → ligature
    o, ox = letter_o(mx + g)
    word = union(l, u, m, o)
    dot = disc(ox + g + 13, 100 - 13, 13)
    return word, dot
def direction_c():
    g = 18
    l = letter_l(0)
    u, ux = letter_u(S + g)
    m, mx = letter_m(ux + g)
    o, ox = letter_o(mx + g)
    word = union(l, u, m, o)
    dot = disc(ox + S + 51, 50, 51)
    return word, dot, (mx + g + 51, 50)  # also o centre for animation

# ---------- Direction A: Inter Display SemiBold outlines ----------
def direction_a():
    f = TTFont('/usr/share/fonts/opentype/inter/InterDisplay-SemiBold.otf')
    gs = f.getGlyphSet(); cmap = f.getBestCmap(); upm = f['head'].unitsPerEm
    xh = f['OS/2'].sxHeight; sc = 100 / xh  # normalise x-height to 100 like B/C
    track = -0.035 * upm  # tight Swiss tracking
    x = 0; word = P(); dot = None
    for ch in 'lumo.':
        gname = cmap[ord(ch)]; rec = DecomposingRecordingPen(gs); gs[gname].draw(rec)
        pp = pathops.Path(); pen = pp.getPen()
        tp = TransformPen(pen, (sc, 0, 0, -sc, x * sc, 100))
        rec.replay(tp)
        pp.simplify()
        if ch == '.': dot = pp
        else: word = union(word, pp)
        x += gs[gname].width + track
    return word, dot

# ---------- SVG writers ----------
def svg(paths, box, bg=None, extra='', title='lumo.'):
    x0, y0, x1, y1 = box; w, h = x1 - x0, y1 - y0
    body = (f'<rect x="{x0}" y="{y0}" width="{w}" height="{h}" fill="{bg}"/>' if bg else '') + ''.join(
        f'<path d="{dd}" fill="{c}"/>' for dd, c in paths) + extra
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:.1f} {y0:.1f} {w:.1f} {h:.1f}" role="img" aria-label="{title}">'
            f'<title>{title}</title>{body}</svg>\n')
def box_of(*ps, pad=0):
    bs = [bounds(p) for p in ps]
    return (min(b[0] for b in bs) - pad, min(b[1] for b in bs) - pad, max(b[2] for b in bs) + pad, max(b[3] for b in bs) + pad)

COLORWAYS = {  # name: (word, dot, background or None)
    'noir':           (N, V, None),
    'blanc':          (W, V, None),
    'mono-noir':      (N, N, None),
    'mono-blanc':     (W, W, None),
    'vermillon':      (V, V, None),
    'sur-vermillon':  (N, N, V),
}
def write(name, word, dot):
    os.makedirs(f'{OUT}/{name}', exist_ok=True)
    wd, dd = d(word), d(dot)
    tight = box_of(word, dot)
    for cw, (cword, cdot, bg) in COLORWAYS.items():
        pad = 40 if bg else 0
        b = (tight[0] - pad, tight[1] - pad, tight[2] + pad, tight[3] + pad)
        open(f'{OUT}/{name}/lumo-{name}-{cw}.svg', 'w').write(svg([(wd, cword), (dd, cdot)], b, bg))
    return wd, dd, tight

if __name__ == '__main__':
    res = {}
    wa, da = direction_a(); res['a'] = write('a', wa, da)
    wb, db = direction_b(); res['b'] = write('b', wb, db)
    wc, dc, oc = direction_c(); res['c'] = write('c', wc, dc)

    # Protection zone + construction sheet for each: zone = height of the x-height (100 units) — see docs.
    # App icons (1024) — square, noir ground. A: 'l.'  B: 'um' ligature  C: 'o●'
    os.makedirs(f'{OUT}/icons', exist_ok=True)
    def icon(name, paths, b, bg=N):
        x0, y0, x1, y1 = b; w, h = x1 - x0, y1 - y0; side = max(w, h) / 0.56
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        box = (cx - side / 2, cy - side / 2, cx + side / 2, cy + side / 2)
        open(f'{OUT}/icons/{name}.svg', 'w').write(svg(paths, box, bg, title='lumo'))
    # A: the 'l.' monogram from Inter outlines
    # C monogram: ring + disc
    o_ring = ring(oc[0], oc[1], 51, 28); disc_c = disc(oc[0] + 2 * 51 + S, 50, 51)
    icon('icon-c-o-point', [(d(o_ring), OW), (d(disc_c), V)], box_of(o_ring, disc_c))
    icon('icon-c-point', [(d(disc(0, 0, 51)), V)], (-51, -51, 51, 51))
    lb = letter_l(0); dot_b = disc(S + 18 + 13, 87, 13)
    icon('icon-b-l-point', [(d(lb), OW), (d(dot_b), V)], box_of(lb, dot_b))
    icon('icon-a-wordmark', [(res['a'][0], OW), (res['a'][1], V)], res['a'][2])

    # Animated C (CSS, reduced-motion safe): the disc is born inside the o and rolls out to its place.
    wd, dd, tb = res['c']
    ocx = oc[0]; dcx = ocx + 2 * 51 + S; shift = ocx - dcx
    css = (f'<style>.dot{{transform-box:fill-box;transform-origin:center;animation:out 1.4s cubic-bezier(.2,.8,.2,1) .3s both}}'
           f'.w{{animation:in .6s cubic-bezier(.2,.8,.2,1) both}}'
           f'@keyframes in{{from{{opacity:0}}to{{opacity:1}}}}'
           f'@keyframes out{{0%{{transform:translateX({shift:.1f}px) scale(.0)}}35%{{transform:translateX({shift:.1f}px) scale(.55)}}'
           f'70%{{transform:translateX(6px) scale(1.04,.96)}}100%{{transform:none}}}}'
           f'@media (prefers-reduced-motion:reduce){{.dot,.w{{animation:none}}}}</style>')
    pad = 40; b = (tb[0] - pad, tb[1] - pad, tb[2] + pad, tb[3] + pad)
    open(f'{OUT}/c/lumo-c-anime.svg', 'w').write(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{b[0]:.1f} {b[1]:.1f} {b[2]-b[0]:.1f} {b[3]-b[1]:.1f}" role="img" aria-label="lumo.">'
        f'<title>lumo.</title>{css}<rect x="{b[0]}" y="{b[1]}" width="{b[2]-b[0]}" height="{b[3]-b[1]}" fill="{N}"/>'
        f'<path class="w" d="{wd}" fill="{OW}"/><path class="dot" d="{dd}" fill="{V}"/></svg>\n')
    for k, v in res.items(): print(k, [round(x, 1) for x in v[2]])
