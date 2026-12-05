"""jobs_mage_arch.py — 마법사 · 궁수 계열 14직업 스프라이트 시트 (128×128 × 4프레임 × 4동작)

공용 코어(palette · pxr · rig)는 고치지 않는다. 이 파일은
 · rig.frame 를 본뜬 자체 frame()으로 몸·옷은 rig 함수를 그대로 쓰고,
 · rig에 없는 장비(지팡이 머리 종류 · 모자 · 왕관 · 후광 · 룬 · 코트 · 고글 · 활/석궁 · 화살 연출)를 여기서 그린다.
 · 지팡이 직업은 자체 동작표(caster_anims)를 써서 지팡이가 얼굴을 가로지르지 않게 한다.

실행:  python jobs_mage_arch.py            → 14장 + 미리보기
       python jobs_mage_arch.py pyro arch  → 고른 직업만 (+ out/에 3배 확인용)
"""
import math
import os
import sys

import palette
import rig
from pxr import Canvas, Circle, Ellipse, Capsule, Box, Poly, Union, Cut, sheet, preview
from rig import dirv, walk, D, pose

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT_UNITS = os.path.join(ROOT, 'art', 'px', 'units')
OUT_CHK = os.path.join(HERE, 'out')

# ---------------------------------------------------------------- 이 파일 전용 재질 (런타임 추가)
R = palette.RAMPS
for _n, _v in {
    'cloth_ice':   (200, 0.40, 0.10),     # 얼음빛 로브
    'cloth_deep':  (272, 0.44, -0.18),    # 대마법사 짙은 보라
    'cloth_lime':  (96, 0.40, 0.02),      # 연사수 연두
    'cloth_storm': (200, 0.46, -0.10),    # 폭풍 청록-파랑
    'fur':         (34, 0.14, 0.20),      # 털 (서리군주 깃 · 단)
    'wood_dark':   (290, 0.22, -0.14),    # 그림자 활
    'feather':     (30, 0.30, 0.14),      # 매 깃털
}.items():
    R[_n] = palette.ramp(*_v)


def P(pt):
    return (pt[0], pt[1])


def add(a, b, k=1.0):
    return (a[0] + b[0] * k, a[1] + b[1] * k)


# ---------------------------------------------------------------- 동작표
def caster_anims():
    """지팡이 직업: sa = 지팡이 절대 각도(0=아래 · 180=위 · +앞), sz = 지팡이 층(뒤로 뺄 때 13)"""
    idle = [pose(sa=160), pose(bob=1, nsh=8, fsh=-6, sa=161), pose(bob=1, nsh=8, fsh=-6, sa=161), pose(sa=160)]
    walk_ = [pose(nhip=26, nkn=-6, fhip=-22, fkn=-28, nsh=6, fsh=14, bob=0, sa=157),
             pose(nhip=6, nkn=-30, fhip=2, fkn=-2, nsh=10, fsh=0, bob=-2, sa=160),
             pose(nhip=-22, nkn=-28, fhip=26, fkn=-6, nsh=14, fsh=-16, bob=0, sa=163),
             pose(nhip=2, nkn=-2, fhip=6, fkn=-30, nsh=10, fsh=0, bob=-2, sa=160)]
    atk = [pose(lean=-5, nsh=-40, nel=-20, fsh=30, fel=-60, nhip=10, fhip=-10, glow=1, sa=200, sz=13),
           pose(lean=4, nsh=60, nel=-20, fsh=44, fel=-56, nhip=12, fhip=-12, glow=2, sa=142),
           pose(lean=8, nsh=78, nel=-6, fsh=60, fel=-60, nhip=16, fhip=-16, dx=2, glow=3, sa=150),
           pose(lean=2, nsh=36, nel=-30, fsh=20, fel=-40, nhip=8, fhip=-8, glow=1, sa=152)]
    skl = [pose(lean=-6, nsh=-10, nel=-80, fsh=-40, fel=-80, nhip=12, nkn=-14, fhip=-12, fkn=-14, bob=3, glow=1, sa=157),
           pose(lean=-6, nsh=105, nel=-15, fsh=150, fel=-10, bob=-3, glow=2, sa=166),
           pose(lean=4, nsh=108, nel=-15, fsh=140, fel=-6, bob=-4, glow=3, sa=163),
           pose(lean=0, nsh=20, nel=-30, fsh=-10, fel=-30, glow=1, sa=156)]
    return {'idle': idle, 'walk': walk_, 'attack': atk, 'skill': skl}


def bow_anims(style):
    A = rig.anims(style)
    if style == 'xbow':
        # 석궁: 뒷손은 개머리를 받침 (활시위 당기는 자세 대신)
        for f in A['attack'] + A['skill']:
            if f['nsh'] > 70:
                f['fsh'] = f['nsh'] - 18; f['fel'] = -10
        A['attack'][0].update(draw=1); A['attack'][3].update(draw=1)
        A['skill'][3].update(draw=1)
    return A


# ---------------------------------------------------------------- 작은 도형 도우미
def flame(cv, x, y, h, w, mat, z, part, sway=0.0, core=None, emit=True):
    """위로 솟는 불꽃 (밑 x,y · 높이 h · 반폭 w)"""
    pts = [(x - w, y - h * 0.15), (x - w * 0.75, y - h * 0.55), (x + sway - w * 0.15, y - h), (x + w * 0.55, y - h * 0.6),
           (x + w, y - h * 0.2), (x + w * 0.5, y + w * 0.35), (x - w * 0.5, y + w * 0.35)]
    cv.add(Poly(pts, mat, z=z, part=part, emit=emit, th=max(1.5, w * 0.8)))
    if core and h > 6:
        h2, w2 = h * 0.5, w * 0.45
        pts = [(x - w2, y - h2 * 0.1), (x + sway * 0.5, y - h2), (x + w2, y - h2 * 0.1), (x, y + w2 * 0.4)]
        cv.add(Poly(pts, core, z=z + 0.05, part=part + 'c', emit=True, th=1.5, noline=True))


def shard(cv, c, ang, ln, w, mat, z, part, emit=False, gloss=True):
    """얼음 결정 (마름모, 방향 ang 쪽으로 길게)"""
    d = dirv(ang); n = dirv(ang + 90)
    pts = [add(c, d, -ln * 0.3), add(add(c, d, ln * 0.25), n, w), add(c, d, ln), add(add(c, d, ln * 0.25), n, -w)]
    cv.add(Poly(pts, mat, z=z, part=part, emit=emit, gloss=gloss, th=max(1.5, w)))


def ring(cv, c, r0, r1, mat, z, part, emit=False, tone=0):
    cv.add(Cut(Circle(c[0], c[1], r1, mat), Circle(c[0], c[1], r0, mat), mat, z=z, part=part, emit=emit, th=max(1.0, (r1 - r0) / 2), tone=tone))


def arrow(cv, tail, ang, ln, z, part, shaft='wood', head='steel', fl='cloth_white', emit=None):
    d = dirv(ang); n = dirv(ang + 90)
    tip = add(tail, d, ln)
    sm = emit or shaft
    cv.add(Capsule(*tail, *tip, 0.8, 0.8, sm, z=z, part=part, noline=True, emit=bool(emit)))
    cv.add(Poly([add(tip, n, 2.2), add(tip, d, 5), add(tip, n, -2.2)], emit or head, z=z + 0.1, part=part + 'h', emit=bool(emit), gloss=not emit))
    for k in (1, -1):
        cv.add(Poly([add(tail, d, 4.5), add(add(tail, d, 0.5), n, 2.2 * k), add(add(tail, d, -1), n, 1.2 * k), tail], emit or fl, z=z + 0.05, part=part + 'f%d' % k, emit=bool(emit), th=1.2))
    return tip


def streak(cv, start, ang, ln, mat, gap=3):
    """속도선 (화살 뒤 흰 점선)"""
    d = dirv(ang)
    for i in range(int(ln)):
        if i % gap == gap - 1:
            continue
        x, y = add(start, d, -i)
        cv.dot(x, y, (mat, 4 if i < ln * 0.5 else 3))


# ---------------------------------------------------------------- 지팡이
def staff(cv, J, p, it, fi):
    ha = J['nha']
    a = p.get('sa', 160)
    z = p.get('sz', 62)
    t = 0 if z > 40 else -1
    L = it.get('len', 40)                     # 손 → 구슬 가운데 거리
    d = dirv(a); n = dirv(a + 90)
    b0 = add(ha, d, -it.get('back', 15))
    oc = add(ha, d, L)                         # 구슬 가운데
    neck = add(oc, d, -(it.get('orb_r', 4.6) + 2))
    haft = it.get('haft', 'wood')
    cv.add(Capsule(*b0, *neck, 2.0, 1.8, haft, z=z - 0.5, tone=t, part='haft'))
    if it.get('foot'):
        cv.add(Circle(*add(b0, d, 1), 2.2, it['foot'], z=z - 0.4, tone=t, part='foot'))
    if it.get('band'):
        cv.add(Capsule(*add(ha, d, 5), *add(ha, d, 8), 2.3, 2.3, it['band'], z=z - 0.3, tone=t, part='band'))
    top = it.get('top', 'knob'); tr = it.get('trim', 'gold'); orb = it.get('orb', 'gem_blue'); orr = it.get('orb_r', 4.6)
    g = p.get('glow', 0)
    if top == 'knob':        # 나무 갈고리 (1차 마법사): 구슬을 감싸는 굽은 나무
        cv.add(Union([Capsule(*neck, *add(add(oc, n, -6), d, 3), 1.8, 1.5, haft), Capsule(*add(add(oc, n, -6), d, 3), *add(add(oc, n, -3), d, 8.5), 1.5, 1.2, haft)], haft, smooth=1.5, z=z + 0.9, tone=t, part='knob'))
        cv.add(Capsule(*neck, *add(add(oc, n, 4.5), d, 1), 1.6, 1.2, haft, z=z + 0.9, tone=t, part='knob2'))
    elif top == 'claw':
        for k in (-1, 1):
            cv.add(Capsule(*add(neck, n, 2 * k), *add(add(oc, n, (orr + 1.5) * k), d, orr * 0.9), 1.6, 1.0, tr, z=z + 0.9, tone=t, part='claw%d' % k))
        cv.add(Capsule(*add(neck, n, 3), *add(neck, n, -3), 1.5, 1.5, tr, z=z + 0.85, tone=t, part='collar'))
    elif top == 'ring':
        rc = add(oc, d, 1)
        ring(cv, rc, orr + 2.2, orr + 4.6, tr, z + 0.6, 'ring', tone=t)
        cv.add(Capsule(*add(neck, n, 3), *add(neck, n, -3), 1.6, 1.6, tr, z=z + 0.85, tone=t, part='collar'))
        for k in (-1, 1):   # 고리 양옆 날개 장식
            w0 = add(rc, n, (orr + 4.2) * k)
            cv.add(Poly([w0, add(add(w0, n, 4 * k), d, -4), add(add(w0, n, 1.5 * k), d, -1)], tr, z=z + 0.65, tone=t, part='wing%d' % k, th=1.5))
    elif top == 'crystal':
        sz = it.get('cr', 1.0)
        cv.add(Capsule(*add(neck, n, 3), *add(neck, n, -3), 1.6, 1.6, tr, z=z + 0.85, tone=t, part='collar'))
        for k in (-1, 1):
            shard(cv, add(add(neck, n, 3 * k), d, 1), a + 32 * k, 9 * sz, 2.2 * sz, 'ice', z + 0.7, 'sh%d' % k)
        shard(cv, add(neck, d, -1), a, 18 * sz, 4.2 * sz, 'ice', z + 0.9, 'crys', emit=False)
        oc = add(neck, d, 7 * sz)
    elif top == 'flame':
        for k in (-1, 1):
            cv.add(Capsule(*add(neck, n, 2 * k), *add(add(oc, n, (orr + 1.6) * k), d, orr * 0.5), 1.7, 1.1, tr, z=z + 0.9, tone=t, part='claw%d' % k))
        cv.add(Capsule(*add(neck, n, 3.4), *add(neck, n, -3.4), 1.7, 1.7, tr, z=z + 0.85, tone=t, part='collar'))
        sw = (-1.5, 0.5, 1.5, -0.5)[fi % 4]
        fh = it.get('fh', 9) + g * 1.5
        flame(cv, oc[0] + sw * 0.3, oc[1] - orr * 0.4, orr + fh, orr * 0.95, 'fire', z + 0.75, 'fl', sway=sw, core='holy')
    elif top == 'hourglass':
        hc = oc
        w, h = orr + 1.2, orr + 3.5
        for k in (-1, 1):   # 위 · 아래 금 받침
            cv.add(Capsule(*add(add(hc, d, h * k), n, w + 2), *add(add(hc, d, h * k), n, -w - 2), 1.6, 1.6, tr, z=z + 0.9, tone=t, part='cap%d' % k))
            cv.add(Capsule(*add(add(hc, n, (w + 1.5) * k), d, -h), *add(add(hc, n, (w + 1.5) * k), d, h), 1.0, 1.0, tr, z=z + 0.85, tone=t, part='post%d' % k))
        # 유리 (위 · 아래 삼각) + 모래
        cv.add(Poly([add(add(hc, d, h - 1), n, w), add(add(hc, d, h - 1), n, -w), add(hc, d, 0.5), add(hc, d, -0.5)], 'cloth_white', z=z + 0.6, tone=t, part='glass1', th=2))
        cv.add(Poly([add(add(hc, d, -h + 1), n, w), add(add(hc, d, -h + 1), n, -w), add(hc, d, -0.5), add(hc, d, 0.5)], 'cloth_white', z=z + 0.6, tone=t, part='glass2', th=2))
        sand = (fi % 4) / 4.0
        cv.add(Poly([add(add(hc, d, (h - 1) * (0.35 + 0.3 * sand)), n, w * (0.35 + 0.3 * sand)), add(add(hc, d, (h - 1) * (0.35 + 0.3 * sand)), n, -w * (0.35 + 0.3 * sand)), add(hc, d, 1)], 'time', z=z + 0.7, emit=True, part='sand1', th=1.5))
        cv.add(Poly([add(add(hc, d, -h + 1.5), n, w * 0.8), add(add(hc, d, -h + 1.5), n, -w * 0.8), add(hc, d, -h + 3 + 2 * sand)], 'time', z=z + 0.7, emit=True, part='sand2', th=1.5))
        cv.add(Capsule(*add(hc, d, 1), *add(hc, d, -h + 2), 0.4, 0.4, 'time', z=z + 0.72, emit=True, noline=True, part='stream'))
        J['ntip'] = add(hc, d, h + 3)
        return
    if top != 'crystal':
        cv.add(Circle(*oc, orr, orb, z=z + 0.8, part='orb', emit=True, tone=g // 2))
    J['ntip'] = oc


# ---------------------------------------------------------------- 활 · 석궁
def bow(cv, J, p, it, fi):
    ha = J['nha']; fa = J['nfa']
    z = 62
    m = it.get('mat', 'wood'); tr = it.get('trim')
    Rr = it.get('R', 18)
    nx, ny = dirv(fa); ox, oy = dirv(fa + 90)
    nv, ov = (nx, ny), (ox, oy)
    mid = (ha[0] + nx * 2, ha[1] + ny * 2)
    draw = p.get('draw')
    bend = (8 if it.get('R', 18) >= 22 else 7) if draw else 5
    top_ = (mid[0] + ox * Rr - nx * 3, mid[1] + oy * Rr - ny * 3); bot_ = (mid[0] - ox * Rr - nx * 3, mid[1] - oy * Rr - ny * 3)
    ctrl = (mid[0] + nx * bend, mid[1] + ny * bend)
    segs = []; prev = top_; pts = [top_]
    for i in range(1, 9):
        tt = i / 8
        q = ((1 - tt) ** 2 * top_[0] + 2 * (1 - tt) * tt * ctrl[0] + tt * tt * bot_[0], (1 - tt) ** 2 * top_[1] + 2 * (1 - tt) * tt * ctrl[1] + tt * tt * bot_[1])
        w = it.get('w', 2.1) if 2 < i < 7 else 1.6
        segs.append(Capsule(*prev, *q, w, w, m)); prev = q; pts.append(q)
    cv.add(Union(segs, m, smooth=1, z=z - 1, part='bow', th=2, gloss=True))
    # 활 끝 장식 (뒤로 휜 끝 · 금테)
    if it.get('recurve') or tr:
        for e, prv in ((top_, pts[1]), (bot_, pts[7])):
            dd = (e[0] - prv[0], e[1] - prv[1]); l = math.hypot(*dd) or 1; dd = (dd[0] / l, dd[1] / l)
            tipx = (e[0] + dd[0] * 3 - nx * 2.5, e[1] + dd[1] * 3 - ny * 2.5)
            cv.add(Capsule(*e, *tipx, 1.6, 1.1, tr or m, z=z - 0.9, part='btip%d' % int(e[1]), gloss=True))
    if tr:
        cv.add(Capsule(*add(mid, ov, 3), *add(mid, ov, -3), 2.5, 2.5, it.get('grip', 'leather_dark'), z=z - 0.8, part='bgrip'))
    pull = J['fha'] if draw else (mid[0] - nx * 4, mid[1] - ny * 4)
    sm = it.get('string', 'cloth_white')
    for a_, b_ in ((top_, pull), (pull, bot_)):
        cv.add(Capsule(*a_, *b_, 0.5, 0.5, sm, z=z - 1.5, part='string', th=1, noline=True, emit=sm in ('ice', 'dark', 'holy', 'fire', 'time')))
    aim = fa
    ae = it.get('arrow_emit') if p.get('glow') else None
    if draw:
        ln = math.hypot(mid[0] + nx * 12 - pull[0], mid[1] + ny * 12 - pull[1])
        nk = it.get('nock', 1) if p.get('glow') else 1
        for k in range(nk):
            off = (k - (nk - 1) / 2) * 7
            arrow(cv, pull, aim + off, ln, z - 1.2 + k * 0.01, 'arw%d' % k, shaft=it.get('shaft', 'wood'), head=it.get('head', 'steel'), fl=it.get('fl', 'cloth_white'), emit=ae)
    if p.get('shot'):
        n_ = it.get('volley', 1) if p.get('glow') else it.get('rapid', 1)
        for k in range(n_):
            if p.get('glow'):
                ang = aim + (k - (n_ - 1) / 2) * 9; dist = 18 + (k % 2) * 4
            else:
                ang = aim; dist = 18 + k * 15
            tail = add(mid, dirv(ang), dist)
            tip = arrow(cv, tail, ang, 13, z + 2 + k * 0.01, 'fly%d' % k, shaft=it.get('shaft', 'wood'), head=it.get('head', 'steel'), fl=it.get('fl', 'cloth_white'), emit=ae)
            streak(cv, add(tail, dirv(ang), -2), ang, 9 if k == 0 else 6, ae or 'cloth_white')
    J['ntip'] = (mid[0] + nx * 16, mid[1] + ny * 16)
    J['aim'] = aim


def xbow(cv, J, p, it, fi):
    """무거운 석궁: 나무 개머리 + 강철 덧판 + 강철 활대 + 볼트"""
    ha = J['nha']; fa = J['nfa']
    z = 62
    nx, ny = dirv(fa); ox, oy = dirv(fa + 90)
    nv, ov = (nx, ny), (ox, oy)
    c = ha
    st0 = add(c, nv, -11); st1 = add(c, nv, 20)
    cv.add(Capsule(*st0, *st1, 3.0, 2.4, it.get('haft', 'wood'), z=z - 0.6, part='stock'))
    cv.add(Box(*add(c, nv, -9), 3.0, 4.4, it.get('haft', 'wood'), rot=-D(fa) + math.pi / 2, rr=1.5, z=z - 0.65, part='butt', th=3))
    cv.add(Capsule(*add(add(c, nv, 2), ov, 2.2), *add(add(c, nv, 18), ov, 2.0), 1.3, 1.3, it.get('plate', 'steel'), z=z - 0.4, part='rail', gloss=True))
    lim = add(c, nv, 16)
    span = it.get('span', 14)
    draw = p.get('draw') and not p.get('shot')
    back = 6 if draw else 2
    e1 = add(add(lim, ov, span), nv, -back); e2 = add(add(lim, ov, -span), nv, -back)
    m = it.get('mat', 'steel')
    for k, e in ((1, e1), (2, e2)):
        mid_ = add(add(lim, ov, span * 0.55 * (1 if k == 1 else -1)), nv, -1)
        cv.add(Union([Capsule(*lim, *mid_, 2.6, 2.1, m), Capsule(*mid_, *e, 2.1, 1.5, m)], m, smooth=1, z=z - 0.2, part='limb%d' % k, gloss=True))
        if it.get('trim'):
            cv.add(Circle(*e, 1.9, it['trim'], z=z - 0.15, part='lt%d' % k, gloss=True))
    nut = add(c, nv, 1) if draw else add(lim, nv, -1)
    for k, e in ((1, e1), (2, e2)):
        cv.add(Capsule(*e, *nut, 0.5, 0.5, 'cloth_white', z=z - 0.45, noline=True, part='str%d' % k))
    cv.add(Circle(*add(c, nv, 4), 2.2, it.get('plate', 'steel'), z=z - 0.3, part='nutbox', gloss=True))
    ae = it.get('arrow_emit') if p.get('glow') else None
    if draw:
        b0 = add(c, nv, 1)
        cv.add(Capsule(*b0, *add(lim, nv, 6), 1.0, 1.0, ae or 'wood', z=z - 0.35, part='bolt', noline=True, emit=bool(ae)))
        h = add(lim, nv, 6)
        cv.add(Poly([add(h, ov, 2.4), add(h, nv, 5), add(h, ov, -2.4)], ae or 'steel', z=z - 0.34, part='bolth', emit=bool(ae), gloss=not ae))
    if p.get('shot'):
        n_ = it.get('volley', 1) if p.get('glow') else 1
        for k in range(n_):
            ang = fa + (k - (n_ - 1) / 2) * 8
            tail = add(add(c, nv, 24), dirv(ang), k * 3)
            arrow(cv, tail, ang, 12, z + 2 + k * 0.01, 'fly%d' % k, emit=ae, fl='cloth_red')
            streak(cv, add(tail, dirv(ang), -2), ang, 10, ae or 'cloth_white')
    J['ntip'] = add(c, nv, 26)


ITEMS = {'mystaff': staff, 'mybow': bow, 'myxbow': xbow}


# ---------------------------------------------------------------- 모자 · 머리 장식
def wizard_hat(cv, J, mat, trim=None, gem=None, h=44, brim=23, tipback=12, bands=1, star=None, tall=False):
    hx, hy = J['head']; z = 54
    cv.add(Ellipse(hx + 1, hy - 12, brim, 5.5, mat, rot=-0.08, z=z, part='hat', th=4, flat=0.3))
    ap = (hx - 2 - (6 if tall else 0), hy - h)
    cone = [Poly([(hx - 14, hy - 13), (hx + 14, hy - 15), ap], mat), Capsule(*ap, ap[0] - tipback, ap[1] - 6 + (8 if tall else 0), 3, 1.2, mat)]
    if tall:
        cone.append(Capsule(ap[0] - tipback, ap[1] + 2, ap[0] - tipback - 5, ap[1] + 9, 1.4, 1.0, mat))
    cv.add(Union(cone, mat, smooth=3, z=z + 1, part='hat2', th=8))
    if trim:
        cv.add(Capsule(hx - 13, hy - 16, hx + 13, hy - 18, 2.4, 2.4, trim, z=z + 2, part='hat_t'))
        if bands > 1:
            y2 = hy - 28
            cv.add(Capsule(hx - 8.5, y2 + 1, hx + 6.5, y2, 1.5, 1.5, trim, z=z + 2, part='hat_t2'))
        if tall:
            cv.add(Circle(ap[0] - tipback - 5, ap[1] + 9.5, 2, trim, z=z + 2.2, part='hat_tip'))
    if gem:
        cv.add(Circle(hx + 2, hy - 18, 3, gem, z=z + 3, part='gem', emit=True))
    if star:
        sc = (hx + 1, hy - 31)
        cv.add(Poly([(sc[0], sc[1] - 4), (sc[0] + 1.3, sc[1] - 1.2), (sc[0] + 4, sc[1]), (sc[0] + 1.3, sc[1] + 1.2), (sc[0], sc[1] + 4), (sc[0] - 1.3, sc[1] + 1.2), (sc[0] - 4, sc[1]), (sc[0] - 1.3, sc[1] - 1.2)], star, z=z + 3, emit=True, part='star', th=1.5))


def hat_fn(**k):
    return lambda cv, J, p, fi, spec: wizard_hat(cv, J, **k)


def ice_crown(cv, J, p, fi, spec):
    hx, hy = J['head']; z = 55
    cv.add(Capsule(hx - 15, hy - 10, hx + 13, hy - 12, 2.2, 2.2, 'silver', z=z, part='crown'))
    for i, (ox, hh, w) in enumerate(((-11, 8, 2.2), (-5, 12, 2.6), (1.5, 15, 3.0), (8, 11, 2.6))):
        b = (hx + ox, hy - 12 - ox * 0.07)
        shard(cv, b, 180 + ox * 0.6, hh, w, 'ice', z + 0.5 + i * 0.01, 'spk%d' % i)
    cv.add(Circle(hx + 11, hy - 12, 2.2, 'gem_blue', z=z + 1, emit=True, part='cgem'))


def flame_crown(cv, J, p, fi, spec):
    hx, hy = J['head']; z = 55
    cv.add(Capsule(hx - 15, hy - 11, hx + 13, hy - 13, 2.0, 2.0, 'gold', z=z, part='crown'))
    for i, ox in enumerate((-12, -5, 2, 9)):
        hh = (7, 12, 14, 9)[i] + ((fi + i) % 3) - 1
        sw = (-1.5, 1, -0.5, 1.5)[(fi + i) % 4]
        flame(cv, hx + ox, hy - 14 - ox * 0.07, hh, 3.2, 'fire', z - 0.6 + i * 0.01, 'cf%d' % i, sway=sw - 2, core='holy')
    cv.add(Circle(hx + 1, hy - 13, 2.2, 'gem_red', z=z + 1, emit=True, part='cgem'))


def chrono_circlet(cv, J, p, fi, spec):
    hx, hy = J['head']
    cv.add(Capsule(hx - 15, hy - 8, hx + 14, hy - 10, 1.8, 1.8, 'gold', z=54, part='circ'))
    cv.add(Circle(hx + 12, hy - 10, 2.4, 'time', z=55, emit=True, part='cgem'))


def feather_hat(cv, J, p, fi, spec):
    hx, hy = J['head']; z = 54
    cv.add(Ellipse(hx + 1, hy - 12, 22, 4.5, 'leather', rot=-0.1, z=z, part='brim', th=3, flat=0.3))
    cv.add(Union([Ellipse(hx - 1, hy - 19, 13, 8, 'leather'), Box(hx - 1, hy - 15, 13, 3, 'leather')], 'leather', smooth=2, z=z + 1, part='crownh', th=7))
    cv.add(Capsule(hx - 13, hy - 15, hx + 12, hy - 16.5, 1.8, 1.8, 'gold', z=z + 2, part='hband'))
    # 깃털 (뒤로 휘어 올라감)
    sw = (0, 1, 1, 0)[fi % 4]
    q = [(hx - 6, hy - 18), (hx - 16, hy - 28 - sw), (hx - 30, hy - 33 - sw), (hx - 34, hy - 31 - sw), (hx - 22, hy - 24), (hx - 9, hy - 15)]
    cv.add(Poly(q, 'feather', z=z + 1.5, part='feath', th=3))
    cv.add(Capsule(hx - 8, hy - 17, hx - 30, hy - 31 - sw, 0.6, 0.6, 'leather_dark', z=z + 1.6, part='quill', noline=True))
    cv.add(Poly([(hx - 30, hy - 33 - sw), (hx - 34, hy - 31 - sw), (hx - 29, hy - 30 - sw)], 'leather_dark', z=z + 1.55, part='ftip', th=1.5))


def wing_band(cv, J, p, fi, spec):
    """폭풍궁수: 머리띠 + 은빛 날개 장식"""
    hx, hy = J['head']; z = 54
    cv.add(Capsule(hx - 15, hy - 8, hx + 14, hy - 10, 2.0, 2.0, 'cloth_navy', z=z, part='hb'))
    cv.add(Circle(hx + 11, hy - 10, 2.3, 'gem_blue', z=z + 1, emit=True, part='hbg'))
    sw = (0, 1, 2, 1)[fi % 4]
    for i, (dy, ln) in enumerate(((0, 15), (4, 12), (8, 9))):
        cv.add(Poly([(hx - 12, hy - 11 + dy * 0.6), (hx - 12 - ln, hy - 17 + dy - sw), (hx - 12 - ln + 3, hy - 13 + dy - sw), (hx - 11, hy - 7 + dy * 0.6)], 'silver', z=z + 0.5 - i * 0.01, part='wg%d' % i, th=2))


def goggles(cv, J, p, fi, spec):
    hx, hy = J['head']; z = 55
    ex, ey = hx + 9.5, hy + 2.5
    cv.add(Capsule(hx - 16, hy - 1, ex, ey - 1, 1.6, 1.6, 'leather_dark', z=z - 0.5, part='strap'))
    cv.add(Circle(ex + 0.5, ey, 4.0, 'bronze', z=z, part='lens1r', gloss=True))
    cv.add(Circle(ex + 0.8, ey, 2.4, 'gem_red', z=z + 0.2, emit=True, part='lens1'))
    cv.add(Circle(ex - 7, ey, 3.0, 'bronze', z=z - 0.1, part='lens2r', tone=-1, gloss=True))
    cv.add(Circle(ex - 7, ey, 1.6, 'gem_red', z=z + 0.1, emit=True, part='lens2', tone=-1))
    # 입 (visor=True 라 rig가 얼굴을 안 그림)
    mx, my = int(round(hx + 8)), int(round(hy + 8))
    cv.dot(mx, my, ('skin', 1)); cv.dot(mx + 1, my, ('skin', 1))


def headgear_rig(kind, mat, trim=None, gem=None):
    return lambda cv, J, p, fi, spec: rig.headgear(cv, J, kind, mat, trim, gem)


# ---------------------------------------------------------------- 몸 장식 (rig.armor에 없는 것)
def robe_bot(J):
    return max(J['nft'][1], J['fft'][1]) - 3


def hem_flames(mat, n=5, big=False):
    def f(cv, J, p, fi, spec):
        hip = J['hip']; bot = robe_bot(J)
        x0, x1 = hip[0] - 11, hip[0] + 13
        for i in range(n):
            x = x0 + (x1 - x0) * i / (n - 1)
            hh = (5, 8, 6, 9, 5, 7)[i % 6] * (1.5 if big else 1.0)
            flame(cv, x, bot - 1, hh, 2.6, mat, 32.4 + i * 0.01, 'hf%d' % i, sway=(-1, 1)[(i + fi) % 2], emit=False)
    return f


def hem_teeth(mat, n=6, h=5):
    """얼음 · 시간 무늬 단 (톱니)"""
    def f(cv, J, p, fi, spec):
        hip = J['hip']; bot = robe_bot(J)
        x0, x1 = hip[0] - 12, hip[0] + 14
        pts = [(x0, bot + 1)]
        for i in range(n):
            xa = x0 + (x1 - x0) * i / n; xb = x0 + (x1 - x0) * (i + 0.5) / n
            pts += [(xa, bot - 1), (xb, bot - h - (i % 2) * 2)]
        pts += [(x1, bot - 1), (x1, bot + 1)]
        cv.add(Poly(pts, mat, z=32.3, part='hemt', th=2, flat=0.3))
    return f


def fur_trim(cv, J, p, fi, spec):
    neck, hip = J['neck'], J['hip']; bot = robe_bot(J)
    cv.add(Union([Circle(neck[0] - 7 + i * 4, neck[1] + 3 + (1 if i % 2 else 0), 4.2, 'fur') for i in range(5)], 'fur', smooth=2, z=40, part='collar', th=4))
    cv.add(Union([Circle(hip[0] - 12 + i * 4.4, bot - 1 + (i % 2) * 0.8, 2.8, 'fur') for i in range(7)], 'fur', smooth=2, z=32.5, part='furhem', th=3))


def coat(mat, trim=None, lining=None):
    """무릎까지 오는 긴 코트 (저격수 계열) — 다리 움직임에 맞춰 앞·뒤 자락이 벌어짐"""
    def f(cv, J, p, fi, spec):
        neck, hip = J['neck'], J['hip']
        bot = hip[1] + 17
        fx = max(hip[0] + 11, J['nkn'][0] + 5, J['fkn'][0] + 5)
        bx = min(hip[0] - 12, J['nkn'][0] - 7, J['fkn'][0] - 7) - p['dx'] * 0.5
        pts = [(neck[0] - 8, neck[1] + 3), (neck[0] + 9, neck[1] + 3), (hip[0] + 10, hip[1] - 2), (fx, bot - 1), (hip[0] + 1, bot + 1), (bx, bot + 1), (hip[0] - 11, hip[1] - 4)]
        cv.add(Poly(pts, mat, z=31, part='coat', th=8, flat=0.3))
        if lining:
            cv.add(Poly([(hip[0] + 3, hip[1] + 1), (fx - 1, bot - 1), (hip[0] + 2, bot)], lining, z=31.2, part='lining', th=3, flat=0.4))
        if trim:
            cv.add(Capsule(neck[0] + 5, neck[1] + 4, hip[0] + 8, hip[1] - 1, 1.3, 1.3, trim, z=32, part='ctrim'))
            cv.add(Capsule(hip[0] + 8, hip[1] - 1, fx - 1, bot - 1, 1.3, 1.3, trim, z=32, part='ctrim2'))
    return f


def long_scarf(mat, ln=22):
    def f(cv, J, p, fi, spec):
        neck = J['neck']
        w = (0, 2, 3, 1)[fi % 4] + p['dx'] * 0.3
        a = (neck[0] - 6, neck[1] + 3)
        b = (neck[0] - 6 - ln * 0.5, neck[1] + 6 - w)
        c = (neck[0] - 6 - ln, neck[1] + 3 + w)
        cv.add(Union([Capsule(neck[0] - 7, neck[1] + 2, neck[0] + 8, neck[1] + 2, 3.6, 3.6, mat)], mat, z=40, part='scarf', th=3, flat=0.3))
        cv.add(Union([Capsule(*a, *b, 3.0, 2.6, mat), Capsule(*b, *c, 2.6, 2.0, mat)], mat, smooth=2, z=13, part='scarft', th=2.5, flat=0.4))
        cv.add(Union([Capsule(*a, *(b[0] + 2, b[1] + 5), 2.6, 2.0, mat)], mat, z=12.9, part='scarft2', th=2.5, flat=0.4, tone=-1))
    return f


def beard(mat):
    def f(cv, J, p, fi, spec):
        hx, hy = J['head']
        cv.add(Poly([(hx + 1, hy + 6), (hx + 6, hy + 10), (hx + 13, hy + 9), (hx + 15, hy + 12), (hx + 11, hy + 20), (hx + 5, hy + 27), (hx + 2, hy + 20), (hx - 3, hy + 12)], mat, z=53, part='beard', th=5))
        cv.add(Poly([(hx + 6, hy + 9), (hx + 14, hy + 8), (hx + 16, hy + 11), (hx + 11, hy + 10)], mat, z=53.2, part='stache', th=2))
    return f


def halo(cv, J, p, fi, spec):
    """시계 태엽 후광 (머리 뒤)"""
    hx, hy = J['head']; c = (hx - 3, hy - 4)
    ring(cv, c, 19.5, 22.5, 'gold', 3, 'halo')
    for k in range(12):
        ang = k * 30 + fi * 7.5
        q = (c[0] + math.cos(D(ang)) * 23.5, c[1] + math.sin(D(ang)) * 23.5)
        cv.add(Box(q[0], q[1], 1.6, 1.6, 'gold', rot=D(ang), z=2.9, part='tooth%d' % k, th=1))
    for k in range(4):
        ang = k * 90 + 45 + fi * 7.5
        q = (c[0] + math.cos(D(ang)) * 21, c[1] + math.sin(D(ang)) * 21)
        cv.add(Circle(q[0], q[1], 1.4, 'time', z=3.2, emit=True, part='hgem%d' % k))


RUNES = [[(0, -3, 0, 3), (-2, -1, 2, -1)], [(-2, -3, 2, 3), (2, -3, -2, 3)], [(0, -3, 0, 3), (-2, 1, 2, 1), (-2, 3, 2, 3)], [(-2, -3, 2, -3), (2, -3, -2, 3), (-2, 3, 2, 3)]]


def runes(cv, J, p, fi, spec):
    cx, cy = J['hip'][0], J['hip'][1] - 22
    for k in range(3):
        ang = fi * 30 + k * 120
        x = cx + math.cos(D(ang)) * 34; y = cy + math.sin(D(ang)) * 7 - 6 + k * 4
        front = math.sin(D(ang)) > 0
        shapes = [Capsule(x + a * 1.4, y + b * 1.4, x + c * 1.4, y + d * 1.4, 0.75, 0.75, 'dark') for a, b, c, d in RUNES[(k + fi // 4) % 4]]
        cv.add(Union(shapes, 'dark', smooth=0, z=70 if front else 3, emit=True, part='rune%d' % k, th=1))


def hawk(cv, J, p, fi, spec):
    """먼 어깨에 앉은 매"""
    sh = J['fsh']; x, y = sh[0] - 3, sh[1] - 6
    cv.add(Ellipse(x, y - 4, 5, 7, 'feather', rot=0.5, z=48, part='hawkb', th=5))
    cv.add(Poly([(x - 2, y - 2), (x - 11, y + 4), (x - 8, y + 5), (x + 1, y + 2)], 'leather', z=48.2, part='hawkt', th=2))
    cv.add(Circle(x + 3, y - 11, 3.6, 'cloth_white', z=48.4, part='hawkh', th=3))
    cv.add(Poly([(x + 6, y - 12), (x + 9, y - 10.5), (x + 6, y - 9.5)], 'gold', z=48.5, part='beak', th=1))
    cv.dot(x + 4, y - 12, ('ui_ink', 0))


def glowing_eyes(mat):
    def f(cv, J, p, fi, spec):
        hx, hy = J['head']
        ex, ey = int(round(hx + 9)), int(round(hy + 1))
        for dy in range(2):
            cv.dot(ex, ey + dy + 1, (mat, 5)); cv.dot(ex + 1, ey + dy + 1, (mat, 4))
            cv.dot(ex - 7, ey + dy + 1, (mat, 4))
    return f


def monocle(cv, J, p, fi, spec):
    hx, hy = J['head']
    ex, ey = int(round(hx + 9)), int(round(hy + 1))
    for x, y in ((ex - 1, ey - 2), (ex, ey - 2), (ex + 1, ey - 2), (ex + 2, ey - 1), (ex + 2, ey), (ex + 2, ey + 3), (ex + 2, ey + 4), (ex - 2, ey - 1), (ex - 2, ey + 4), (ex - 1, ey + 5), (ex, ey + 5), (ex + 1, ey + 5)):
        cv.dot(x, y, ('gold', 4))
    cv.dot(ex + 2, ey + 1, ('gold', 5)); cv.dot(ex + 2, ey + 2, ('gold', 3))
    for i in range(4):
        cv.dot(ex - 2 - i // 2, ey + 6 + i, ('gold', 2))


# ---------------------------------------------------------------- 속성 스킬 강조 (glow 3 프레임)
def fx_element(cv, J, p, fi, spec):
    g = p.get('glow', 0); el = spec.get('magic')
    if g < 3 or not el:
        return
    tip = J.get('ntip') or J['nha']
    big = spec.get('tier', 1) >= 3
    r = 13 if big else 10
    if el == 'fire':
        for k in range(3 if not big else 5):
            ang = -90 + (k - (2 if big else 1)) * 34
            q = (tip[0] + math.cos(D(ang)) * r, tip[1] + math.sin(D(ang)) * r + 3)
            flame(cv, q[0], q[1], 9 if big else 7, 2.6, 'fire', 96 + k * 0.01, 'xf%d' % k, sway=1, core='holy')
    elif el == 'ice':
        for k in range(4 if not big else 6):
            ang = k * (360 / (4 if not big else 6)) + 15
            q = (tip[0] + math.cos(D(ang)) * (r - 3), tip[1] + math.sin(D(ang)) * (r - 3))
            shard(cv, q, 90 - ang, 7 if big else 6, 1.8, 'ice', 96 + k * 0.01, 'xi%d' % k, emit=True)
    elif el == 'dark':
        ring(cv, tip, r - 1.2, r + 0.4, 'dark', 94, 'xr', emit=True)
        for k in range(4):
            ang = k * 90 + 45
            q = (tip[0] + math.cos(D(ang)) * r, tip[1] + math.sin(D(ang)) * r)
            cv.add(Circle(*q, 1.8, 'dark', z=94.5, emit=True, part='xd%d' % k))
    elif el == 'time':
        ring(cv, tip, r - 1.2, r + 0.4, 'time', 94, 'xr', emit=True)
        cv.add(Capsule(*tip, tip[0], tip[1] - r + 3, 0.7, 0.7, 'time', z=94.6, emit=True, part='xh1', noline=True))
        cv.add(Capsule(*tip, tip[0] + r - 5, tip[1] + 2, 0.7, 0.7, 'time', z=94.6, emit=True, part='xh2', noline=True))
    elif el == 'holy':   # 조준경 (치명 집중)
        ring(cv, tip, r - 1.2, r + 0.2, 'holy', 94, 'xr', emit=True)
        for k in range(4):
            dd = dirv(k * 90)
            cv.add(Capsule(*add(tip, dd, r - 3), *add(tip, dd, r + 3), 0.7, 0.7, 'holy', z=94.5, emit=True, noline=True, part='xt%d' % k))


# ---------------------------------------------------------------- 한 프레임 (rig.frame 본뜸)
def frame(spec, p, fi=0, anim='idle'):
    cv = Canvas(128, 128)
    J = rig.skeleton(p, spec)
    for f in spec.get('back', []):
        f(cv, J, p, fi, spec)
    if spec.get('cape'):
        rig.cape(cv, J, spec['cape'], p, trim=spec.get('cape_trim'), long=spec.get('cape_long', False))
    rig.body(cv, J, spec, p)
    for a in spec.get('armor', []):
        rig.armor(cv, J, a[0], a[1], a[2] if len(a) > 2 else None, spec)
    for f in spec.get('wear', []):
        f(cv, J, p, fi, spec)
    rig.hair(cv, J, spec.get('hair'), spec.get('hair_mat', 'hair_brown'))
    hg = spec.get('headgear')
    if hg:
        if callable(hg):
            hg(cv, J, p, fi, spec)
        else:
            rig.headgear(cv, J, hg[0], hg[1], hg[2] if len(hg) > 2 else None, hg[3] if len(hg) > 3 else None)
    for side in ('n', 'f'):
        it = spec.get('main' if side == 'n' else 'off')
        if not it:
            continue
        if it['type'] in ITEMS:
            ITEMS[it['type']](cv, J, p, it, fi)
        else:
            rig.held(cv, J, side, it, p)
    for f in spec.get('front', []):
        f(cv, J, p, fi, spec)
    # 마력 (rig.frame 과 같은 규칙)
    g = p.get('glow', 0); em = spec.get('magic')
    if g and em:
        tip = J.get('ntip') or J['nha']
        if g >= 2:
            rig.glow_orb(cv, tip[0], tip[1], 2 + g * 1.6, em, z=95)
        for k in range(g + 1):
            ang = fi * 47 + k * 120
            rig.sparkle(cv, tip[0] + math.cos(D(ang)) * (7 + g * 2), tip[1] + math.sin(D(ang)) * (7 + g * 2), em, big=(k == 0 and g == 3))
        fx_element(cv, J, p, fi, spec)
    if spec.get('tier', 1) >= 3 and spec.get('aura'):
        rk = {'idle': 0, 'walk': 1, 'attack': 2, 'skill': 3}.get(anim, 0)
        for k in range(3):
            yy = 116 - ((fi * 9 + k * 23 + rk * 5) % 60)
            xx = 62 + math.sin(D(fi * 60 + k * 130 + rk * 40)) * 24
            rig.sparkle(cv, xx, yy, spec['aura'], big=(k == fi % 3))
    return cv.render()


def build(spec):
    st = spec.get('style')
    A = caster_anims() if st in ('caster', 'heal') else bow_anims(st)
    return [[frame(spec, p, i, name) for i, p in enumerate(A[name])] for name in ('idle', 'walk', 'attack', 'skill')]


# ---------------------------------------------------------------- 직업 정의
def MAGE(**k):
    s = dict(style='caster', top='cloth_violet', pants='cloth_navy', boots='leather_dark', bulk=0.92, tier=1)
    s.update(k); return s


def ARCH(**k):
    s = dict(style='bow', top='cloth_green', pants='leather', boots='leather_dark', tier=1)
    s.update(k); return s


JOBS = {
    # ---- 마법사 계열
    'mage': MAGE(hair='short', hair_mat='hair_brown', armor=[('robe', 'cloth_violet', 'cloth_navy')],
                 headgear=hat_fn(mat='cloth_violet', trim='cloth_navy'),
                 main=dict(type='mystaff', top='knob', orb='gem_blue', len=38), magic='ice'),
    'pyro': MAGE(tier=2, top='cloth_red', sleeve='cloth_red', pants='cloth_crimson', hair='short', hair_mat='hair_red',
                 armor=[('robe', 'cloth_red', 'cloth_ochre')], wear=[hem_flames('cloth_orange')],
                 headgear=hat_fn(mat='cloth_crimson', trim='cloth_orange', gem='gem_red'),
                 main=dict(type='mystaff', top='flame', orb='fire', trim='bronze', len=40), magic='fire'),
    'frost': MAGE(tier=2, top='cloth_ice', pants='cloth_navy', hair='long', hair_mat='hair_white',
                  armor=[('robe', 'cloth_ice', 'cloth_white')], wear=[hem_teeth('cloth_white')],
                  headgear=hat_fn(mat='cloth_ice', trim='cloth_white', gem='ice'),
                  main=dict(type='mystaff', top='crystal', haft='silver', trim='silver', len=36), magic='ice'),
    'archmage': MAGE(tier=3, aura='dark', top='cloth_purple', pants='cloth_deep', hair='long', hair_mat='hair_white',
                     armor=[('robe', 'cloth_deep', 'gold')], wear=[hem_flames('gold', n=4)], front=[beard('hair_white'), runes],
                     cape='cloth_deep', cape_trim='gold', cape_long=True,
                     headgear=hat_fn(mat='cloth_deep', trim='gold', gem='gem_red', h=46, tipback=14, bands=2, star='holy', tall=True),
                     main=dict(type='mystaff', top='ring', orb='dark', trim='gold', len=44, orb_r=4.8, band='gold', foot='gold'), magic='dark'),
    'inferno': MAGE(tier=3, aura='fire', top='cloth_crimson', sleeve='cloth_crimson', pants='cloth_black', hair='spiky', hair_mat='hair_black', angry=True,
                    armor=[('robe', 'cloth_black', 'gold')], wear=[hem_flames('cloth_crimson', n=5, big=True)],
                    cape='cloth_crimson', cape_trim='gold', cape_long=True, headgear=flame_crown,
                    main=dict(type='mystaff', top='flame', orb='fire', trim='gold', len=46, orb_r=5.6, fh=13, haft='leather_dark', band='gold', foot='gold'), magic='fire'),
    'frostlord': MAGE(tier=3, aura='ice', bulk=1.0, top='cloth_ice', pants='cloth_navy', hair='long', hair_mat='hair_white',
                      armor=[('robe', 'cloth_ice', 'gold')], wear=[hem_teeth('cloth_white', n=7, h=6), fur_trim],
                      cape='cloth_navy', cape_trim='fur', cape_long=True, headgear=ice_crown,
                      main=dict(type='mystaff', top='crystal', haft='silver', trim='gold', len=42, cr=1.35, band='gold', foot='silver'), magic='ice'),
    'chrono': MAGE(tier=3, aura='time', top='cloth_teal', sleeve='cloth_white', pants='cloth_navy', hair='pony', hair_mat='hair_white',
                   armor=[('robe', 'cloth_teal', 'gold')], wear=[hem_teeth('cloth_pink', n=6, h=5)],
                   back=[halo], cape='cloth_white', cape_trim='gold', headgear=chrono_circlet,
                   main=dict(type='mystaff', top='hourglass', haft='wood', trim='gold', len=44, orb_r=3.8, band='gold', foot='gold'), magic='time'),
    # ---- 궁수 계열
    'arch': ARCH(hair='short', hair_mat='hair_blond', headgear=('bandana', 'cloth_forest'), armor=[('vest', 'leather'), ('belt', 'leather_dark', 'bronze'), ('quiver', 'leather')],
                 main=dict(type='mybow', mat='wood', R=17), magic='life'),
    'sniper': ARCH(tier=2, top='cloth_forest', pants='leather_dark', hair='short', hair_mat='hair_black',
                   armor=[('belt', 'leather_dark', 'steel'), ('quiver', 'leather_dark')], wear=[coat('cloth_forest', 'leather', 'leather_dark')],
                   headgear=('hood', 'cloth_forest'),
                   main=dict(type='mybow', mat='wood', R=23, recurve=True, w=2.0, arrow_emit='holy'), magic='holy'),
    'ranger': ARCH(tier=2, top='cloth_lime', pants='leather', hair='spiky', hair_mat='hair_blond',
                   armor=[('vest', 'leather', 'bronze'), ('belt', 'leather_dark', 'bronze'), ('quiver', 'leather', 'cloth_red')], wear=[long_scarf('cloth_red')],
                   main=dict(type='mybow', mat='wood', R=17, rapid=2, nock=2, arrow_emit='life', fl='cloth_red'), magic='life'),
    'hawkeye': ARCH(tier=3, aura='holy', top='cloth_forest', pants='leather_dark', hair='short', hair_mat='hair_brown',
                    armor=[('belt', 'leather_dark', 'gold'), ('quiver', 'leather_dark', 'feather')], wear=[coat('cloth_forest', 'gold', 'cloth_ochre')],
                    back=[], front=[hawk, monocle], cape='cloth_green', cape_trim='gold', headgear=feather_hat,
                    main=dict(type='mybow', mat='wood', trim='gold', R=24, w=2.3, recurve=True, arrow_emit='holy', fl='feather'), magic='holy'),
    'shadow': ARCH(tier=3, aura='dark', top='cloth_black', pants='cloth_black', boots='cloth_deep', hair='short', hair_mat='hair_black',
                   armor=[('belt', 'cloth_deep', 'gold'), ('quiver', 'cloth_deep', 'cloth_purple')], wear=[coat('cloth_black', 'gold', 'cloth_purple')],
                   cape='cloth_deep', cape_trim='gold', headgear=('cowl', 'cloth_deep'), front=[glowing_eyes('dark')],
                   main=dict(type='mybow', mat='wood_dark', trim='gold', R=24, w=2.3, recurve=True, string='dark', arrow_emit='dark', fl='cloth_purple', head='steel_dark'), magic='dark'),
    'storm': ARCH(tier=3, aura='ice', top='cloth_storm', pants='cloth_navy', hair='spiky', hair_mat='hair_white',
                  armor=[('vest', 'leather', 'gold'), ('belt', 'leather_dark', 'gold'), ('quiver', 'leather', 'cloth_teal')], wear=[long_scarf('cloth_teal', ln=28)],
                  cape='cloth_navy', cape_trim='gold', headgear=wing_band,
                  main=dict(type='mybow', mat='silver', trim='gold', R=19, recurve=True, string='ice', rapid=2, nock=3, volley=5, arrow_emit='ice', fl='cloth_teal'), magic='ice'),
    'arbalest': ARCH(style='xbow', tier=3, aura='fire', top='cloth_green', pants='leather', boots='leather_dark', hair='short', hair_mat='hair_brown', bulk=1.06, visor=True,
                     armor=[('chain', 'steel_dark'), ('vest', 'leather', 'gold'), ('belt', 'leather_dark', 'gold'), ('pauldrons', 'bronze', 'gold')], wear=[long_scarf('cloth_red', ln=18)],
                     cape='leather', cape_trim='gold', headgear=goggles,
                     main=dict(type='myxbow', mat='steel', trim='gold', plate='bronze', span=15, arrow_emit='fire', volley=3), magic='fire'),
}
ORDER = ['mage', 'pyro', 'frost', 'archmage', 'inferno', 'frostlord', 'chrono', 'arch', 'sniper', 'ranger', 'hawkeye', 'shadow', 'storm', 'arbalest']


def main(ids, check=False):
    os.makedirs(OUT_UNITS, exist_ok=True); os.makedirs(OUT_CHK, exist_ok=True)
    idles = {}
    for k in ids:
        rows = build(JOBS[k])
        sh = sheet(rows)
        sh.save(os.path.join(OUT_UNITS, k + '.png'))
        idles[k] = rows[0][0]
        if check:
            preview(sh, 2).save(os.path.join(OUT_CHK, 'ma_%s_x2.png' % k))
        print(k, flush=True)
    return idles


def contact():
    from PIL import Image
    ims = [Image.open(os.path.join(OUT_UNITS, k + '.png')).crop((0, 0, 128, 128)) for k in ORDER]
    cols = 7
    out = Image.new('RGBA', (128 * cols, 128 * 2), (0, 0, 0, 0))
    for i, im in enumerate(ims):
        out.paste(im, ((i % cols) * 128, (i // cols) * 128))
    out = out.resize((out.width * 2, out.height * 2), Image.NEAREST)
    out.save(os.path.join(OUT_UNITS, '_mage_arch_preview.png'))
    preview(out, 1, bg=(52, 66, 44)).save(os.path.join(OUT_CHK, 'ma_contact_bg.png'))


if __name__ == '__main__':
    ids = sys.argv[1:] or ORDER
    main(ids, check=True)
    if all(os.path.exists(os.path.join(OUT_UNITS, k + '.png')) for k in ORDER):
        contact()
