"""ui_icons.py — DIFENCE 픽셀 아이콘 (16×16) 생성기

  python ui_icons.py      → art/px/icons/<이름>.png  +  art/px/icons/icons.json  +  out/icons_preview.png

그리는 법 (docs/art/pixel-style.md 3장 · 6장 규칙을 16px에 맞춤)
 · 아이콘 = 겹(layer) 몇 개. 겹 = 픽셀 모양(원·사각·다각형·선) + 재질 램프 + 기본 단계(tone)
 · 명암은 자동: 겹의 위·왼 가장자리는 한 단계 밝게, 아래·오른 가장자리는 한 단계 어둡게 (빛 = 왼쪽 위)
   위에 겹친 겹이 아래 겹에 오른쪽 아래로 1px 그림자를 드리움. 5단(하이라이트)은 hi로 직접 찍음
 · 발광 겹(glow — 불·얼음·신성 등): 그늘 없이 3~5단, 외곽선은 램프 2
 · 바깥 외곽선 1px: 빛 쪽(위·왼)은 램프 1, 그늘 쪽(아래·오른)은 램프 0에 잉크를 섞은 색 (pxr.py와 같음)
 · 그림은 x·y 1~14 안에 (외곽선 자리)
"""
import json
import math
import os
from PIL import Image
from palette import RAMPS, INK

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'art', 'px', 'icons')
N = 16
ALL = [(x, y) for y in range(N) for x in range(N)]


# ------------------------------------------------------------------ 모양 (픽셀 집합)
def disc(cx, cy, r):
    return {(x, y) for x, y in ALL if (x + .5 - cx) ** 2 + (y + .5 - cy) ** 2 <= r * r}


def ell(cx, cy, rx, ry, a=0.0):
    ca, sa = math.cos(a), math.sin(a)
    out = set()
    for x, y in ALL:
        dx, dy = x + .5 - cx, y + .5 - cy
        u, v = dx * ca + dy * sa, -dx * sa + dy * ca
        if (u / rx) ** 2 + (v / ry) ** 2 <= 1:
            out.add((x, y))
    return out


def ring(cx, cy, r0, r1):
    return {(x, y) for x, y in ALL if r0 * r0 < (x + .5 - cx) ** 2 + (y + .5 - cy) ** 2 <= r1 * r1}


def R(x0, y0, x1, y1):
    return {(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)}


def poly(pts):
    out = set()
    n = len(pts)
    for x, y in ALL:
        px, py = x + .5, y + .5
        ins = False
        j = n - 1
        for i in range(n):
            ax, ay = pts[j]; bx, by = pts[i]
            if (ay > py) != (by > py) and px < ax + (py - ay) * (bx - ax) / (by - ay):
                ins = not ins
            j = i
        if ins:
            out.add((x, y))
    return out


def seg(x0, y0, x1, y1, w=1.6):
    """두께 있는 선분 (좌표는 픽셀 중심 기준 정수도 됨: (3,3) = 픽셀 3,3의 중심)"""
    x0, y0, x1, y1 = x0 + .5, y0 + .5, x1 + .5, y1 + .5
    ex, ey = x1 - x0, y1 - y0
    ee = ex * ex + ey * ey or 1
    out = set()
    for x, y in ALL:
        px, py = x + .5, y + .5
        h = max(0, min(1, ((px - x0) * ex + (py - y0) * ey) / ee))
        if math.hypot(px - x0 - ex * h, py - y0 - ey * h) <= w / 2:
            out.add((x, y))
    return out


def line(x0, y0, x1, y1):
    """1px 선 (브레젠험)"""
    out = set()
    dx, dy = abs(x1 - x0), -abs(y1 - y0)
    sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
    err = dx + dy
    while True:
        out.add((x0, y0))
        if x0 == x1 and y0 == y1:
            break
        e2 = 2 * err
        if e2 >= dy:
            err += dy; x0 += sx
        if e2 <= dx:
            err += dx; y0 += sy
    return out


def P(*pts):
    return set(pts)


def mask(rows, ox=0, oy=0, ch='#'):
    return {(ox + x, oy + y) for y, row in enumerate(rows) for x, c in enumerate(row) if c in ch}


def star(cx, cy, ro, ri, n=5, rot=-math.pi / 2):
    pts = []
    for i in range(n * 2):
        r = ro if i % 2 == 0 else ri
        a = rot + i * math.pi / n
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return poly(pts)


def mirror(s):
    return {(N - 1 - x, y) for x, y in s}


def shift(s, dx, dy):
    return {(x + dx, y + dy) for x, y in s}


# ------------------------------------------------------------------ 아이콘
def _ink(c):
    return tuple(round(a * 0.65 + b * 0.35) for a, b in zip(c, INK))


class Icon:
    def __init__(self):
        self.layers = []
        self.dots = []

    def add(self, px, mat, tone=3, glow=False, flat=False, hi=(), lo=()):
        px = {p for p in px if 0 <= p[0] < N and 0 <= p[1] < N}
        self.layers.append(dict(px=px, mat=mat, tone=tone if not glow or tone != 3 else 4, glow=glow, flat=flat, hi=set(hi), lo=set(lo)))
        return self

    def dot(self, px, mat, tone):
        """직접 찍는 점 (눈·숫자·무늬): 명암 없이 그 색 그대로"""
        for p in (px if isinstance(px, (set, list, tuple)) and px and isinstance(next(iter(px)), tuple) else [px]):
            self.dots.append((p, mat, tone))
        return self

    def render(self):
        own = {}
        for i, L in enumerate(self.layers):
            for p in L['px']:
                own[p] = i
        img = Image.new('RGBA', (N, N), (0, 0, 0, 0))
        px = img.load()
        mat_at = {}
        for (x, y), i in own.items():
            L = self.layers[i]
            inl = lambda q: own.get(q) == i
            lit = not inl((x, y - 1)) or not inl((x - 1, y))
            sh = not inl((x, y + 1)) or not inl((x + 1, y))
            base = L['tone']
            if L['flat']:
                t = base
            else:
                t = base + (1 if lit and not sh else -1 if sh and not lit else 0)
            if not L['glow']:
                # 위 겹이 드리우는 그림자 (빛 = 왼쪽 위)
                for q in ((x - 1, y - 1), (x, y - 1), (x - 1, y)):
                    j = own.get(q)
                    if j is not None and j > i and not self.layers[j]['glow']:
                        t = min(t, base - 1); break
                t = max(1, min(4, t))
            else:
                t = max(3, min(5, t))
            if (x, y) in L['hi']:
                t = 5
            if (x, y) in L['lo']:
                t = max(1, t - 1)
            px[x, y] = RAMPS[L['mat']][t] + (255,)
            mat_at[(x, y)] = (L['mat'], L['glow'])
        for (x, y), m, t in self.dots:
            if 0 <= x < N and 0 <= y < N:
                px[x, y] = RAMPS[m][t] + (255,)
                if (x, y) not in mat_at:
                    mat_at[(x, y)] = (m, False)
        # 외곽선
        add = {}
        for x, y in ALL:
            if (x, y) in mat_at:
                continue
            best = None
            for ox, oy, lit in ((1, 0, True), (0, 1, True), (-1, 0, False), (0, -1, False)):
                q = (x + ox, y + oy)
                if q in mat_at:
                    m, g = mat_at[q]
                    c = RAMPS[m][2] if g else (RAMPS[m][1] if lit else _ink(RAMPS[m][0]))
                    if best is None or (not lit and best[1]):
                        best = (c, lit)
            if best:
                add[(x, y)] = best[0]
        for (x, y), c in add.items():
            px[x, y] = c + (255,)
        return img


ICONS = {}   # 이름 → (Icon, 메모)
ALIAS = {}   # 이름 → 같은 그림을 쓰는 다른 이름


def icon(name, note=''):
    def deco(fn):
        ic = Icon()
        fn(ic)
        ICONS[name] = (ic, note)
        return fn
    return deco


# ================================================================== 공용 부품
def sword(ic, x0=3, y0=12, x1=12, y1=3, blade='steel', guard='gold', grip='leather', w=2.0, gem=None):
    """대각선 검 (손잡이 왼쪽 아래 → 칼끝 오른쪽 위)"""
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy); ux, uy = dx / L, dy / L
    gx, gy = x0 + ux * 3.2, y0 + uy * 3.2          # 날밑 위치
    ic.add(seg(gx, gy, x1, y1, w), blade, hi=line(round(gx + ux), round(gy + uy - 1), x1 - 1, y1) if False else ())
    ic.add(seg(gx - uy * 2.6, gy + ux * 2.6, gx + uy * 2.6, gy - ux * 2.6, 1.6), guard)
    ic.add(seg(x0 + ux * 0.8, y0 + uy * 0.8, gx - ux * 0.8, gy - uy * 0.8, 1.5), grip)
    ic.add(disc(x0 + .5, y0 + .5, 1.2), guard)
    if gem:
        ic.dot((round(gx), round(gy)), gem, 4)


def coin(ic, cx=8, cy=8, r=6.4, mat='gold'):
    ic.add(disc(cx, cy, r), mat, hi=P((int(cx - r * .55), int(cy - r * .55))))
    ic.add(ring(cx, cy, r - 2.6, r - 1.6), mat, tone=2, flat=True)


# ================================================================== UI 아이콘
@icon('gold', '골드 (동전)')
def _(ic):
    ic.add(disc(8, 8.5, 6.5), 'gold', hi=P((4, 4), (5, 4), (4, 5)))
    ic.add(ring(8, 8.5, 3.6, 4.6), 'gold', tone=2, flat=True)
    ic.add(R(7, 6, 8, 10), 'gold', tone=4, flat=True)


@icon('bag', '돈주머니')
def _(ic):
    ic.add(disc(8, 10, 5.2) | R(4, 9, 12, 14), 'cloth_ochre', hi=P((5, 8)))
    ic.add(poly([(5, 2), (11, 2), (9.5, 6), (6.5, 6)]), 'cloth_ochre')
    ic.add(R(6, 5, 10, 6), 'gold', tone=3)
    ic.add(disc(8.5, 11, 2.2), 'gold', tone=4, flat=True)


@icon('coins', '동전 더미')
def _(ic):
    for y in (12, 10, 8):
        ic.add(ell(6, y + .5, 4.5, 2.2), 'gold')
    ic.add(disc(11, 6.5, 3.6), 'gold', hi=P((9, 4)))
    ic.add(R(11, 5, 11, 7), 'gold', tone=2, flat=True)


@icon('heart', '체력 · 하트')
def _(ic):
    ic.add(disc(5.2, 6.2, 3.4) | disc(10.8, 6.2, 3.4) | poly([(1.9, 7), (14.1, 7), (8, 14.2)]), 'gem_red', hi=P((4, 4), (5, 4), (4, 5)))


@icon('castle', '기지 (성)')
def _(ic):
    ic.add(R(4, 7, 11, 14), 'stone_warm')
    ic.add(R(1, 4, 4, 14) | P((1, 3), (3, 3)), 'stone')
    ic.add(R(11, 4, 14, 14) | P((12, 3), (14, 3)), 'stone')
    ic.add(P((4, 6), (6, 6), (9, 6), (11, 6)), 'stone_warm')
    ic.add(R(6, 10, 9, 14) - P((6, 10), (9, 10)), 'wood', tone=2)
    ic.add(line(7, 1, 7, 6), 'wood', tone=2, flat=True)
    ic.add(P((8, 1), (9, 1), (10, 2), (8, 2), (9, 2), (8, 3)), 'cloth_red', tone=3)
    ic.dot(P((2, 7), (13, 7)), 'ui_ink', 0)


@icon('mana', '마나 (결정)')
def _(ic):
    ic.add(poly([(8, 1), (13.5, 7.5), (8, 15), (2.5, 7.5)]), 'gem_blue', hi=P((6, 5), (7, 4)))
    ic.add(line(8, 3, 8, 13), 'gem_blue', tone=4, flat=True)


@icon('atk', '공격력 (검)')
def _(ic):
    sword(ic, 3, 12, 13, 2)


@icon('swords', '전투 (엇갈린 검)')
def _(ic):
    sword(ic, 3, 13, 13, 3, w=1.6)
    s2 = Icon(); sword(s2, 12, 13, 2, 3, w=1.6)
    for L in s2.layers:
        ic.layers.insert(0, L)


@icon('def', '방어 (방패)')
def _(ic):
    ic.add(poly([(2, 2), (14, 2), (14, 8), (8, 14.8), (2, 8)]), 'steel', hi=P((3, 3)))
    ic.add(poly([(4, 4), (12, 4), (12, 8), (8, 12.6), (4, 8)]), 'cloth_blue')
    ic.add(R(7, 4, 8, 11) | R(4, 6, 12, 7), 'gold', tone=3)


@icon('armor', '철갑 (흉갑)')
def _(ic):
    ic.add(poly([(2, 3), (5, 2), (8, 4), (11, 2), (14, 3), (13, 8), (12, 14), (4, 14), (3, 8)]), 'silver', hi=P((4, 4), (5, 4)))
    ic.add(line(8, 5, 8, 13), 'silver', tone=2, flat=True)
    ic.add(P((5, 11), (11, 11), (5, 7), (11, 7)), 'steel', tone=1, flat=True)


@icon('bolt', '번개 (신속 · 증폭)')
def _(ic):
    ic.add(poly([(10, 0.5), (3, 9), (7.5, 9), (5, 15.5), (13, 6), (8.5, 6), (11.5, 0.5)]), 'holy', glow=True, hi=P((9, 2)))


@icon('target', '사거리 · 표적')
def _(ic):
    ic.add(disc(8, 8, 6.6), 'cloth_white', flat=True)
    ic.add(disc(8, 8, 4.8), 'cloth_red', flat=True)
    ic.add(disc(8, 8, 3.0), 'cloth_white', flat=True)
    ic.add(disc(8, 8, 1.4), 'cloth_red', flat=True)
    ic.dot(P((5, 4), (4, 5)), 'cloth_white', 5)


def die(ic, face, pip, pips):
    ic.add(R(2, 2, 13, 13) - P((2, 2), (13, 2), (2, 13), (13, 13)), face, hi=P((3, 3), (4, 3), (3, 4)))
    for p in pips:
        ic.dot(R(p[0], p[1], p[0] + 1, p[1] + 1), pip[0], pip[1])


@icon('die_white', '흰 주사위 (행)')
def _(ic):
    die(ic, 'cloth_white', ('cloth_black', 1), [(4, 4), (10, 4), (7, 7), (4, 10), (10, 10)])


@icon('die_black', '검은 주사위 (열)')
def _(ic):
    die(ic, 'cloth_black', ('cloth_white', 4), [(4, 4), (10, 4), (7, 7), (4, 10), (10, 10)])


@icon('die_gold', '금 주사위 (강화)')
def _(ic):
    die(ic, 'gold', ('gold', 1), [(4, 4), (10, 10), (7, 7)])


@icon('dice', '주사위 (로고)')
def _(ic):
    ic.add(R(1, 4, 10, 13) - P((1, 4), (10, 4), (1, 13), (10, 13)), 'cloth_white', hi=P((2, 5)))
    ic.add(R(6, 1, 14, 9) - P((6, 1), (14, 1), (6, 9), (14, 9)), 'cloth_red', hi=P((7, 2)))
    for p in ((3, 6), (7, 10), (5, 8)):
        ic.dot(p, 'cloth_black', 1)
    for p in ((8, 3), (12, 3), (10, 5), (8, 7), (12, 7)):
        ic.dot(p, 'cloth_white', 5)


@icon('chain', '체인 (고리)')
def _(ic):
    a = ell(5.5, 10.5, 4.6, 2.7, -math.pi / 4) - ell(5.5, 10.5, 2.6, 0.9, -math.pi / 4)
    b = ell(10.5, 5.5, 4.6, 2.7, -math.pi / 4) - ell(10.5, 5.5, 2.6, 0.9, -math.pi / 4)
    ic.add(a, 'silver')
    ic.add(b, 'silver', hi=P((8, 4)))


@icon('shop', '상점 (수레)')
def _(ic):
    ic.add(line(0, 2, 2, 2) | line(2, 2, 4, 9), 'steel_dark', flat=True)
    ic.add(poly([(3, 4), (15, 4), (13, 10.5), (4.6, 10.5)]), 'cloth_red', hi=P((4, 5)))
    ic.add(line(6, 5, 6, 9) | line(9, 5, 9, 9) | line(12, 5, 12, 9), 'cloth_red', tone=2, flat=True)
    ic.add(R(5, 11, 13, 11), 'steel_dark', flat=True)
    ic.add(disc(6, 13.5, 1.6) | disc(12, 13.5, 1.6), 'steel_dark')


@icon('relic', '유물 (보석)')
def _(ic):
    ic.add(poly([(4, 2.5), (12, 2.5), (14.6, 6.5), (8, 14.5), (1.4, 6.5)]), 'gem_purple', hi=P((5, 4)))
    ic.add(line(2, 6, 13, 6), 'gem_purple', tone=4, flat=True)
    ic.add(line(5, 7, 8, 13) | line(11, 7, 8, 13), 'gem_purple', tone=2, flat=True)


@icon('gem', '보석 (돌)')
def _(ic):
    ic.add(poly([(4, 2.5), (12, 2.5), (14.6, 6.5), (8, 14.5), (1.4, 6.5)]), 'gem_blue', hi=P((5, 4)))
    ic.add(line(2, 6, 13, 6), 'gem_blue', tone=4, flat=True)
    ic.add(line(5, 7, 8, 13) | line(11, 7, 8, 13), 'gem_blue', tone=2, flat=True)


@icon('gear', '설정 (톱니)')
def _(ic):
    g = set()
    for x, y in ALL:
        dx, dy = x + .5 - 8, y + .5 - 8
        r = math.hypot(dx, dy); a = math.atan2(dy, dx)
        tooth = math.cos(a * 8) > 0.15
        if r <= 4.9 or (r <= 6.9 and tooth):
            g.add((x, y))
    ic.add(g - disc(8, 8, 2.0), 'steel', hi=P((5, 4)))


@icon('sound_on', '소리 켜짐')
def _(ic):
    ic.add(R(1, 6, 4, 10) | poly([(3.5, 6), (8.5, 1.5), (8.5, 14.5), (3.5, 10)]), 'silver', hi=P((2, 7)))
    ic.add({p for p in ring(8, 8, 2.4, 3.6) if p[0] >= 10}, 'ice', glow=True)
    ic.add({p for p in ring(8, 8, 5.0, 6.2) if p[0] >= 11}, 'ice', glow=True)


@icon('sound_off', '소리 꺼짐')
def _(ic):
    ic.add(R(1, 6, 4, 10) | poly([(3.5, 6), (8.5, 1.5), (8.5, 14.5), (3.5, 10)]), 'steel', tone=2)
    ic.add(seg(10, 5, 14, 11, 1.5) | seg(14, 5, 10, 11, 1.5), 'cloth_red')


def star5(ic, cx, cy, ro, ri, mat, glow=False, hi=()):
    ic.add(star(cx, cy, ro, ri), mat, glow=glow, hi=hi)


@icon('star', '별 (단계)')
def _(ic):
    star5(ic, 8, 8.6, 7.4, 3.1, 'gold', hi=P((7, 4), (8, 3)))


@icon('sparkle', '반짝임 (조커 · 와일드)')
def _(ic):
    ic.add(star(8, 8, 7.4, 1.9, 4), 'gem_purple', glow=True, hi=P((7, 7), (8, 7), (7, 8)))


@icon('fx', '연출 (반짝임 셋)')
def _(ic):
    ic.add(star(6, 9, 6.0, 1.6, 4), 'holy', glow=True, hi=P((5, 8), (6, 8)))
    ic.add(star(12, 4, 3.4, 1.0, 4), 'holy', glow=True)
    ic.add(star(12.5, 12.5, 2.6, 0.9, 4), 'holy', glow=True)


@icon('crown', '왕관 (보스 · 3차)')
def _(ic):
    ic.add(poly([(1.5, 13), (1.5, 4.5), (5, 8.5), (8, 2.5), (11, 8.5), (14.5, 4.5), (14.5, 13)]), 'gold', hi=P((2, 6), (7, 5)))
    ic.add(R(2, 11, 13, 12), 'gold', tone=2)
    for p in ((4, 11), (8, 11), (12, 11)):
        ic.dot(p, 'gem_red', 4)
    ic.dot(P((8, 3), (2, 5), (14, 5)), 'gold', 5)


@icon('skull', '해골')
def _(ic):
    ic.add(disc(8, 7, 5.9) | R(5, 11, 11, 13), 'bone', hi=P((4, 4), (5, 3)))
    ic.dot(R(4, 7, 6, 9) | R(10, 7, 12, 9), 'ui_ink', 0)
    ic.dot(P((8, 10), (7, 11), (9, 11)), 'bone', 1)
    ic.dot(P((6, 13), (8, 13), (10, 13)), 'bone', 1)


@icon('trophy', '트로피 (승리)')
def _(ic):
    ic.add(ring(3.5, 6, 1.4, 2.6) | ring(12.5, 6, 1.4, 2.6), 'gold', tone=2)
    ic.add(poly([(3.5, 1.5), (12.5, 1.5), (12, 7), (8, 10.5), (4, 7)]), 'gold', hi=P((5, 3), (5, 4)))
    ic.add(R(7, 10, 8, 11), 'gold', tone=2)
    ic.add(R(4, 12, 11, 14), 'wood')
    ic.add(R(6, 13, 9, 13), 'gold', tone=4, flat=True)


@icon('fire', '불 (화염 · 각성)')
def _(ic):
    ic.add(disc(8, 10, 4.8) | poly([(3.3, 10), (6, 4), (8, 0.8), (10, 4), (12.7, 10)]) | poly([(11, 8), (13.5, 3), (13.8, 9)]), 'fire', glow=True)
    ic.add(disc(8, 11, 2.6) | poly([(5.7, 11), (8, 6), (10.3, 11)]), 'holy', glow=True, hi=P((7, 11), (8, 10)))


@icon('ice', '얼음 (눈 결정)')
def _(ic):
    s = set()
    for k in range(3):
        a = math.pi / 2 + k * math.pi / 3
        s |= seg(7.5 - 6.4 * math.cos(a), 7.5 - 6.4 * math.sin(a), 7.5 + 6.4 * math.cos(a), 7.5 + 6.4 * math.sin(a), 1.4)
    s |= P((6, 2), (9, 2), (6, 13), (9, 13), (2, 5), (2, 9), (13, 5), (13, 9))
    ic.add(s, 'ice', glow=True, hi=P((7, 7), (8, 8)))


@icon('holy', '신성 (해)')
def _(ic):
    rays = set()
    for k in range(8):
        a = k * math.pi / 4
        rays |= seg(8 + 4.6 * math.cos(a) - .5, 8 + 4.6 * math.sin(a) - .5, 8 + 6.8 * math.cos(a) - .5, 8 + 6.8 * math.sin(a) - .5, 1.5)
    ic.add(rays, 'holy', glow=True)
    ic.add(disc(8, 8, 3.7), 'holy', glow=True, hi=P((6, 6), (7, 6), (6, 7)))


@icon('dark', '암흑 (초승달)')
def _(ic):
    ic.add(disc(8, 8, 6.6) - disc(11, 5.8, 5.4), 'dark', hi=P((3, 7), (3, 8)))
    ic.dot(P((12, 11), (13, 3)), 'dark', 4)


@icon('time', '시간 (모래시계)')
def _(ic):
    ic.add(R(2, 1, 13, 2) | R(2, 13, 13, 14), 'wood')
    ic.add(poly([(3.5, 3), (12.5, 3), (8.8, 8), (12.5, 13), (3.5, 13), (7.2, 8)]), 'ice', tone=4, flat=True)
    ic.add(poly([(5.4, 4.5), (10.6, 4.5), (8, 7.6)]) | poly([(8, 9.5), (11.2, 12.5), (4.8, 12.5)]) | P((7, 8), (7, 9)), 'time', glow=True)


@icon('life', '생명 (새싹 잎)')
def _(ic):
    ic.add(line(8, 6, 8, 14), 'life', tone=2, flat=True)
    ic.add(ell(5, 6, 4.2, 2.2, math.pi / 5), 'life', hi=P((3, 4)))
    ic.add(ell(11, 8.5, 4.0, 2.1, -math.pi / 5), 'life')


@icon('seed', '씨앗 (새싹)')
def _(ic):
    ic.add(ell(8, 13.5, 6, 2), 'dirt')
    ic.add(line(8, 6, 8, 12), 'life', tone=2, flat=True)
    ic.add(ell(5, 5.5, 3.6, 2.0, math.pi / 5), 'life', hi=P((3, 4)))
    ic.add(ell(11, 6.5, 3.4, 1.9, -math.pi / 5), 'life')


@icon('flower', '꽃')
def _(ic):
    for k in range(5):
        a = -math.pi / 2 + k * 2 * math.pi / 5
        ic.add(disc(8 + 3.8 * math.cos(a), 8 + 3.8 * math.sin(a), 2.9), 'cloth_pink')
    ic.add(disc(8, 8, 2.1), 'gold', hi=P((7, 7)))


@icon('hourglass', '모래시계')
def _(ic):
    ICONS['time'][0]  # (같은 그림)
    for L in ICONS['time'][0].layers:
        ic.layers.append(L)


@icon('bell', '종 (메아리)')
def _(ic):
    ic.add(poly([(8, 1.5), (11.5, 4), (12, 10), (14.5, 12.5), (1.5, 12.5), (4, 10), (4.5, 4)]), 'gold', hi=P((5, 5), (6, 4)))
    ic.add(R(7, 0, 8, 1), 'gold', tone=2)
    ic.add(disc(8, 13.8, 1.7), 'gold', tone=2)


@icon('card', '카드 (덱 변형 · 조커)')
def _(ic):
    ic.add(R(3, 1, 12, 14) - P((3, 1), (12, 1), (3, 14), (12, 14)), 'cloth_white', hi=P((4, 2)))
    ic.add(star(7.9, 8, 4.4, 1.3, 4), 'gem_purple', glow=True)
    ic.dot(P((4, 2), (5, 2), (4, 3)), 'cloth_red', 3)
    ic.dot(P((11, 13), (10, 13), (11, 12)), 'cloth_red', 3)


@icon('pin', '고정 (핀)')
def _(ic):
    ic.add(line(8, 8, 8, 14), 'steel', tone=3, flat=True)
    ic.add(disc(8, 5.5, 4.4), 'cloth_red', hi=P((6, 3), (5, 4)))


@icon('shuffle', '섞기 · 순환')
def _(ic):
    a = line(1, 4, 5, 4) | line(5, 4, 10, 11) | line(10, 11, 12, 11)
    b = line(1, 11, 5, 11) | line(5, 11, 10, 4) | line(10, 4, 12, 4)
    heads = P((12, 2), (13, 3), (14, 4), (13, 5), (12, 6), (12, 3), (12, 5), (13, 4),
              (12, 9), (13, 10), (14, 11), (13, 12), (12, 13), (12, 10), (12, 12), (13, 11))
    ic.add(a | shift(a, 0, 1) - {(x, y) for x, y in shift(a, 0, 1) if x > 11}, 'ui_teal')
    ic.add(b | shift(b, 0, 1), 'ui_teal')
    ic.add(heads, 'ui_teal', tone=4)


def circ_arrows(ic, mat, glow=False):
    arc = {p for p in ring(8, 8, 4.0, 6.2) if not (p[0] >= 9 and p[1] <= 6) and not (p[0] <= 6 and p[1] >= 9)}
    ic.add(arc, mat, glow=glow, hi=P((3, 6)))
    ic.add(poly([(9, 0.5), (14.5, 5), (9, 7.5)]), mat, glow=glow, tone=4 if not glow else 5)
    ic.add(poly([(7, 8.5), (1.5, 11), (7, 15.5)]), mat, glow=glow, tone=4 if not glow else 5)


@icon('recycle', '재생 (순환 화살표)')
def _(ic):
    circ_arrows(ic, 'life')


@icon('reroll', '다시 진열 (돌리기)')
def _(ic):
    circ_arrows(ic, 'ui_teal')


@icon('reset', '기본값 (되돌리기)')
def _(ic):
    arc = {p for p in ring(8, 8.5, 3.6, 5.8) if not (p[0] <= 7 and p[1] <= 6)}
    ic.add(arc, 'silver', hi=P((12, 8)))
    ic.add(poly([(1, 5.5), (7.5, 0.8), (7.5, 9)]), 'silver', tone=4)


@icon('chart', '딜량 (막대 그래프)')
def _(ic):
    ic.add(R(2, 9, 4, 13), 'cloth_blue')
    ic.add(R(6, 3, 8, 13), 'fire', tone=3)
    ic.add(R(10, 6, 12, 13), 'cloth_green')
    ic.add(R(1, 14, 14, 14), 'steel', flat=True)


@icon('clipboard', '복사 (클립보드)')
def _(ic):
    ic.add(R(2, 2, 13, 14), 'wood')
    ic.add(R(4, 4, 11, 13), 'cloth_white', tone=4, flat=True)
    ic.add(R(5, 1, 10, 3) - P((5, 1), (10, 1)), 'steel')
    ic.dot(R(5, 6, 10, 6) | R(5, 8, 10, 8) | R(5, 10, 8, 10), 'steel', 2)


@icon('tools', '도구 (치트)')
def _(ic):
    ic.add(seg(3, 13, 11, 5, 1.6), 'wood')
    ic.add(poly([(8, 2), (12, 1), (15, 5), (13, 7), (11, 5), (9, 5)]), 'steel', hi=P((10, 2)))
    ic.add(seg(12, 13, 5, 6, 1.6), 'steel', tone=3)
    ic.add(ring(4, 4, 1.2, 3.0) - poly([(1, 1), (4, 4), (1, 4.5)]), 'steel', tone=3)


@icon('board', '소환 보드 (칸)')
def _(ic):
    ic.add(R(1, 1, 14, 14), 'ui_ink', tone=2, flat=True)
    for y in (2, 7, 11):
        for x in (2, 7, 11):
            h = 3 if y < 11 else 2
            w = 3 if x < 11 else 2
            on = (x, y) == (7, 7)
            ic.add(R(x, y, x + w, y + h), 'ui_gold' if on else 'ui_panel', tone=3 if on else 3)


@icon('play', '플레이 (게임패드)')
def _(ic):
    ic.add(ell(8, 9, 7, 4.2) | disc(3.5, 11, 2.8) | disc(12.5, 11, 2.8), 'steel_dark', hi=P((3, 7)))
    ic.dot(P((3, 9), (4, 8), (4, 9), (4, 10), (5, 9)), 'steel_dark', 5)
    ic.dot(P((11, 8)), 'gem_red', 4)
    ic.dot(P((12, 10)), 'gem_green', 4)


@icon('help', '도움말 (물음표)')
def _(ic):
    q = mask(['.####.',
              '##..##',
              '....##',
              '...##.',
              '..##..',
              '..##..',
              '......',
              '..##..',
              '..##..'], 5, 2)
    q = {(x, y) for x, y in q}
    ic.add(R(1, 1, 14, 14) - P((1, 1), (14, 1), (1, 14), (14, 14)), 'ui_teal', tone=2, flat=True)
    ic.add(q, 'cloth_white', tone=4)


@icon('scales', '저울 (밸런스 · 심판)')
def _(ic):
    ic.add(R(7, 2, 8, 13) | R(4, 13, 11, 14), 'gold', hi=P((7, 2)))
    ic.add(R(1, 3, 14, 3), 'gold')
    ic.add(line(2, 4, 1, 8) | line(2, 4, 4, 8) | line(13, 4, 11, 8) | line(13, 4, 15, 8), 'gold', tone=2, flat=True)
    ic.add(R(0, 8, 5, 9) - P((0, 9), (5, 9)) | P((1, 10), (2, 10), (3, 10), (4, 10)), 'gold')
    ic.add(R(10, 8, 15, 9) - P((10, 9), (15, 9)) | P((11, 10), (12, 10), (13, 10), (14, 10)), 'gold')


@icon('close', '닫기 (X)')
def _(ic):
    ic.add(seg(3, 3, 12, 12, 2.4) | seg(12, 3, 3, 12, 2.4), 'cloth_white', tone=4)


@icon('check', '확인 (체크)')
def _(ic):
    ic.add(seg(2, 8, 6, 12, 2.6) | seg(6, 12, 13, 3, 2.6), 'life')


@icon('pencil', '편집 (연필)')
def _(ic):
    ic.add(seg(4, 11, 12, 3, 3.2), 'cloth_ochre', tone=4)
    ic.add(seg(12, 3, 13, 2, 3.2), 'cloth_pink')
    ic.add(poly([(2, 14), (2.4, 10.4), (5.6, 13.6)]), 'wood', tone=4)
    ic.dot(P((2, 13)), 'ui_ink', 1)


@icon('arrow_up', '승급 (위 화살표)')
def _(ic):
    ic.add(poly([(8, 1), (14.5, 8), (10.5, 8), (10.5, 14.5), (5.5, 14.5), (5.5, 8), (1.5, 8)]), 'gold', hi=P((7, 3), (6, 4)))


@icon('next', '다음 (오른쪽 세모)')
def _(ic):
    ic.add(poly([(3, 1.5), (14, 8), (3, 14.5)]), 'ui_teal', tone=4, hi=P((4, 4)))


@icon('warning', '주의 (세모)')
def _(ic):
    ic.add(poly([(8, 0.8), (15.4, 14.5), (0.6, 14.5)]), 'holy', tone=3)
    ic.dot(R(7, 5, 8, 9) | R(7, 11, 8, 12), 'ui_ink', 1)


@icon('twin', '쌍둥이 (겹친 네모)')
def _(ic):
    ic.add(R(1, 1, 9, 9) - R(3, 3, 7, 7), 'ui_teal', tone=3)
    ic.add(R(6, 6, 14, 14) - R(8, 8, 12, 12), 'ui_teal', tone=4)


@icon('diamond', '골드 각인 (마름모)')
def _(ic):
    ic.add(poly([(8, 0.8), (14.6, 8), (8, 15.2), (1.4, 8)]), 'gold', hi=P((6, 5), (7, 4)))
    ic.add(poly([(8, 4.5), (11.2, 8), (8, 11.5), (4.8, 8)]), 'gold', tone=4, flat=True)


@icon('mimic', '동화 (반달 원)')
def _(ic):
    ic.add({p for p in disc(8, 8, 6.6) if p[0] < 8}, 'cloth_blue', hi=P((4, 4)))
    ic.add({p for p in disc(8, 8, 6.6) if p[0] >= 8}, 'ui_ink', tone=3)
    ic.dot(P((10, 5), (11, 6)), 'gem_green', 4)


@icon('spread', '전파 (네 갈래)')
def _(ic):
    s = disc(8, 8, 2.4)
    for dx, dy in ((0, -1), (1, 0), (0, 1), (-1, 0)):
        s |= ell(8 + dx * 4.6, 8 + dy * 4.6, 2.3 if dx else 1.6, 1.6 if dx else 2.3)
    ic.add(s, 'life', hi=P((6, 6), (7, 2)))
    ic.dot(P((7, 7), (8, 7), (7, 8), (8, 8)), 'life', 5)


@icon('enemy', '적 (도깨비 얼굴)')
def _(ic):
    ic.add(poly([(2, 1), (5, 4), (3, 5)]) | poly([(14, 1), (11, 4), (13, 5)]), 'bone')
    ic.add(disc(8, 9, 6.0), 'demon', hi=P((4, 6), (5, 5)))
    ic.dot(P((5, 8), (6, 8), (10, 8), (11, 8)), 'holy', 4)
    ic.dot(R(5, 12, 11, 12), 'demon', 0)
    ic.dot(P((6, 12), (10, 12)), 'bone', 4)


@icon('demon', '악마 (보라)')
def _(ic):
    ic.add(poly([(2, 1), (5, 4), (3, 5)]) | poly([(14, 1), (11, 4), (13, 5)]), 'bone')
    ic.add(disc(8, 9, 6.0), 'cloth_purple', hi=P((4, 6), (5, 5)))
    ic.dot(P((5, 8), (6, 7), (10, 7), (11, 8)), 'fire', 4)
    ic.dot(line(5, 11, 8, 13) | line(8, 13, 11, 11), 'cloth_purple', 0)


@icon('eye', '눈')
def _(ic):
    ic.add(ell(8, 8, 7, 4.2), 'cloth_white', tone=4)
    ic.add(disc(8, 8, 3.2), 'gold', tone=3)
    ic.add(disc(8, 8, 1.4), 'ui_ink', tone=1, flat=True)
    ic.dot(P((7, 6)), 'cloth_white', 5)


@icon('drop', '물방울 (회복)')
def _(ic):
    ic.add(disc(8, 10, 4.6) | poly([(3.5, 9.5), (8, 1), (12.5, 9.5)]), 'water', hi=P((6, 8), (6, 9)))


@icon('wind', '바람')
def _(ic):
    w = line(1, 5, 10, 5) | P((11, 4), (12, 3), (11, 2), (10, 2))
    w |= line(1, 8, 13, 8) | P((14, 7), (14, 6))
    w |= line(3, 11, 9, 11) | P((10, 12), (10, 13), (9, 14))
    ic.add(w, 'ghost', tone=4)


@icon('arrow_r', '화살 (오른쪽)')
def _(ic):
    ic.add(line(2, 8, 12, 8), 'wood', flat=True)
    ic.add(poly([(11, 4.5), (15.5, 8.5), (11, 12.5)]), 'steel', tone=3)
    ic.add(P((1, 6), (2, 6), (3, 7), (1, 10), (2, 10), (3, 9)), 'cloth_red', tone=3)


@icon('blood', '피 (출혈)')
def _(ic):
    ic.add(disc(8, 10, 4.6) | poly([(3.5, 9.5), (8, 1), (12.5, 9.5)]), 'gem_red', hi=P((6, 8), (6, 9)))


@icon('swap', '자리 바꾸기 (양쪽 화살표)')
def _(ic):
    ic.add(R(4, 7, 11, 8), 'silver')
    ic.add(poly([(0.5, 8), (5, 3.5), (5, 12.5)]) | poly([(15.5, 8), (11, 3.5), (11, 12.5)]), 'silver', tone=4)


@icon('shield', '방패 (아군)')
def _(ic):
    for L in ICONS['def'][0].layers:
        ic.layers.append(L)


# ================================================================== 직업 (28)
# 전사 계열: 강철 · 빨강 · 금
@icon('war', '전사 (직군 — 넓은 검)')
def _(ic):
    ic.add(poly([(5.5, 2.5), (8, 0), (10.5, 2.5), (10.5, 10), (5.5, 10)]), 'steel', hi=P((6, 2), (6, 3), (6, 4)))
    ic.add(line(8, 2, 8, 9), 'steel', tone=2, flat=True)
    ic.add(R(2, 10, 13, 11) - P((2, 11), (13, 11)), 'gold', hi=P((3, 10)))
    ic.add(R(7, 12, 8, 13), 'cloth_red')
    ic.add(R(6, 14, 9, 15) - P((6, 15), (9, 15)), 'gold')


@icon('knight', '기사 (투구)')
def _(ic):
    ic.add(poly([(4, 3), (7, 0.5), (12, 0.8), (14.5, 3.5), (11, 2.5), (6, 4)]), 'cloth_red', hi=P((7, 1)))
    ic.add(disc(8, 8.5, 5.8) | R(3, 8, 12, 14), 'steel', hi=P((5, 5), (4, 6), (5, 4)))
    ic.dot(R(4, 8, 12, 8) - P((8, 8)), 'ui_ink', 0)
    ic.add(R(7, 4, 8, 13), 'steel', tone=4)
    ic.dot(P((5, 11), (5, 12), (10, 11), (10, 12)), 'ui_ink', 1)


@icon('berserker', '광전사 (도끼)')
def _(ic):
    ic.add(seg(4, 14, 11, 3, 1.6), 'wood')
    ic.add(poly([(9, 1), (14.8, 0.6), (15.2, 7.5), (11.5, 6.5)]), 'steel', hi=P((12, 2)))
    ic.add(poly([(9.5, 1.5), (5.2, 0.6), (5, 6), (8, 5)]), 'steel', tone=3)
    ic.dot(P((13, 3), (14, 4)), 'cloth_red', 3)


@icon('paladin', '성기사 (백합 문장)')
def _(ic):
    ic.add(poly([(8, 0.5), (10, 4), (9, 8), (7, 8), (6, 4)]), 'gold', hi=P((7, 3)))
    ic.add(poly([(6.5, 8), (2, 4), (0.8, 7.5), (3, 11), (6, 10)]), 'gold')
    ic.add(poly([(9.5, 8), (14, 4), (15.2, 7.5), (13, 11), (10, 10)]), 'gold')
    ic.add(R(3, 9, 12, 10), 'gold', tone=2)
    ic.add(poly([(6.5, 11), (9.5, 11), (8, 15.2)]), 'gold')
    ic.dot(P((8, 5)), 'holy', 5)


@icon('guardian', '수호기사 (큰 방패)')
def _(ic):
    ic.add(R(3, 1, 12, 12) | poly([(3, 12), (12.99, 12), (8, 15.4)]), 'steel', hi=P((4, 2), (4, 3)))
    ic.add(R(5, 3, 10, 11), 'cloth_blue')
    ic.add(R(7, 3, 8, 12), 'silver', tone=4)
    ic.add(disc(8, 7, 1.7), 'gold')


@icon('swordsaint', '검성 (검 + 회오리)')
def _(ic):
    ic.add({p for p in ring(8, 9, 4.4, 5.8) if p[1] >= 8 or p[0] <= 5}, 'ice', glow=True, tone=3)
    sword(ic, 3, 14, 14, 1, blade='silver', guard='gold', grip='cloth_navy', w=1.6)


@icon('warlord', '전쟁군주 (뿔 투구)')
def _(ic):
    horn = poly([(0.5, 0.5), (2.5, 0.8), (5.8, 6), (4, 8.5), (1.2, 4.5)])
    ic.add(horn | mirror(horn), 'bone', hi=P((1, 1), (2, 2)))
    ic.add(disc(8, 9, 5.2) | R(3, 9, 12, 15), 'steel_dark', hi=P((5, 6), (4, 7)))
    ic.add(R(3, 8, 12, 9), 'gold', hi=P((3, 8)))
    ic.add(R(7, 4, 8, 7), 'gold')
    ic.dot(P((5, 11), (6, 11), (9, 11), (10, 11)), 'fire', 4)
    ic.dot(R(4, 12, 11, 12) - P((7, 12), (8, 12)), 'ui_ink', 0)


# 마법사 계열: 보라 · 남색 · 보석
@icon('mage', '마법사 (지팡이)')
def _(ic):
    ic.add(seg(3, 14, 10, 6, 1.5), 'wood')
    ic.add(disc(11.5, 4.5, 3.4), 'gem_purple', glow=True, hi=P((10, 3)))
    ic.dot(P((14, 1), (15, 8), (6, 2)), 'gem_purple', 5)


@icon('pyro', '화염술사 (불덩이)')
def _(ic):
    ic.add(poly([(1, 14), (6, 6), (9, 9)]) | poly([(3, 15), (9, 9), (10, 12)]), 'fire', glow=True, tone=3)
    ic.add(disc(10, 6, 4.8), 'fire', glow=True)
    ic.add(disc(10.6, 5.4, 2.4), 'holy', glow=True, hi=P((10, 4), (9, 5)))


@icon('frost', '빙결술사 (얼음 결정)')
def _(ic):
    ic.add(poly([(8, 0.5), (11, 4), (10, 12), (8, 15.5), (6, 12), (5, 4)]), 'ice', glow=True, hi=P((7, 3), (7, 4)))
    ic.add(poly([(2, 5), (4.5, 7), (4, 12), (2, 13), (1, 9)]) | poly([(14, 5), (11.5, 7), (12, 12), (14, 13), (15, 9)]), 'ice', glow=True, tone=3)
    ic.add(line(8, 3, 8, 12), 'ice', glow=True, tone=5)


@icon('archmage', '대마법사 (마법진)')
def _(ic):
    ic.add(ring(8, 8, 5.8, 7.2), 'gem_purple', glow=True, tone=3)
    ic.add(star(8, 8.3, 5.6, 2.2, 5), 'dark', glow=True, hi=P((8, 4)))
    ic.dot(P((7, 8), (8, 8), (8, 7)), 'dark', 5)


@icon('inferno', '폭염술사 (불기둥)')
def _(ic):
    ic.add(poly([(2, 15), (1, 8), (4, 4), (4.5, 9), (6.5, 2), (8, 0), (9.5, 4), (11, 1.5), (12.5, 7), (15, 5), (14, 15)]), 'fire', glow=True, tone=3)
    ic.add(poly([(4, 15), (5, 10), (7, 6), (8, 9), (10, 5.5), (12, 11), (12, 15)]), 'fire', glow=True)
    ic.add(poly([(6, 15), (7.5, 11), (8.5, 12.5), (10, 15)]), 'holy', glow=True)


@icon('frostlord', '서리군주 (얼음 왕관)')
def _(ic):
    ic.add(poly([(1, 13), (1.5, 6), (4, 9), (5.5, 2.5), (8, 8), (10.5, 2.5), (12, 9), (14.5, 6), (15, 13)]), 'ice', glow=True, tone=3, hi=P((5, 4), (10, 4)))
    ic.add(R(2, 11, 13, 14), 'ice', glow=True)
    ic.dot(P((5, 12), (8, 12), (11, 12)), 'gem_blue', 3)


@icon('chrono', '시간술사 (모래시계)')
def _(ic):
    for L in ICONS['time'][0].layers:
        ic.layers.append(L)
    ic.dot(P((1, 7), (14, 7), (1, 8), (14, 8)), 'time', 4)


# 궁수 계열: 초록 · 가죽
@icon('arch', '궁수 (활)')
def _(ic):
    ic.add({p for p in ring(2.5, 8, 9.5, 11.2) if p[0] >= 4 and p[0] <= 13} & R(0, 0, 15, 15), 'wood', hi=P((6, 3)))
    ic.add(line(5, 1, 5, 14), 'cloth_white', tone=3, flat=True)
    ic.add(line(1, 8, 12, 8), 'wood', tone=3, flat=True)
    ic.add(poly([(11, 5.5), (15.5, 8.5), (11, 11.5)]), 'steel')
    ic.add(P((1, 7), (2, 7), (1, 9), (2, 9)), 'cloth_green')


@icon('sniper', '저격수 (조준경)')
def _(ic):
    ic.add(ring(8, 8, 4.4, 6.4), 'steel', hi=P((4, 4), (5, 3)))
    ic.add(R(7, 0, 8, 3) | R(7, 12, 8, 15) | R(0, 7, 3, 8) | R(12, 7, 15, 8), 'steel', tone=2)
    ic.add(R(7, 7, 8, 8), 'gem_red', glow=True)


@icon('ranger', '연사수 (화살 셋)')
def _(ic):
    for y in (3, 8, 13):
        ic.add(line(1, y, 11, y), 'wood', flat=True)
        ic.add(poly([(10.5, y - 1.5), (14.5, y + .5), (10.5, y + 2.5)]), 'steel')
        ic.add(P((0, y - 1), (1, y - 1), (0, y + 1), (1, y + 1)), 'cloth_green')


@icon('hawkeye', '매의 눈')
def _(ic):
    ic.add(poly([(0.5, 8), (5, 3.5), (11, 3.5), (15.5, 8), (11, 12.5), (5, 12.5)]), 'cloth_white', tone=4)
    ic.add(disc(8, 8, 3.8), 'gold', hi=P((6, 6)))
    ic.add(ell(8, 8, 0.9, 2.6), 'ui_ink', tone=1, flat=True)
    ic.add(line(1, 3, 6, 1) | line(10, 1, 15, 3), 'cloth_forest', tone=3, flat=True)


@icon('shadow', '그림자궁수 (달 + 화살)')
def _(ic):
    ic.add(disc(7, 8, 6.6) - disc(10, 6, 5.8), 'dark', hi=P((2, 7)))
    ic.add(line(4, 12, 13, 3), 'dark', glow=True, tone=4)
    ic.add(poly([(10, 2.5), (15, 1), (13.5, 6)]), 'dark', glow=True, tone=5)


@icon('storm', '폭풍궁수 (번개 화살)')
def _(ic):
    for k, x in enumerate((1, 5, 9)):
        ic.add(line(x, 3, x + 4, 8) | line(x + 4, 8, x, 13), 'ice', glow=True, tone=3 + (k == 2))
    ic.add(line(13, 4, 14, 8) | line(14, 8, 12, 12), 'holy', glow=True)


@icon('arbalest', '석궁장인 (석궁)')
def _(ic):
    ic.add(seg(2, 13, 10, 5, 2.2), 'wood', hi=P((3, 11)))
    ic.add({p for p in ring(12, 12, 8.5, 10) if p[0] <= 13 and p[1] <= 13}, 'steel')
    ic.add(line(5, 3, 13, 11), 'cloth_white', tone=3, flat=True)
    ic.add(poly([(10, 2), (15, 0.5), (13.5, 5.5)]), 'steel', tone=4)


# 성직자 계열: 흰색 · 금 · 신성빛
@icon('cler', '성직자 (앙크)')
def _(ic):
    ic.add(ring(8, 4.6, 1.6, 3.4) | R(3, 7, 12, 8) | R(7, 8, 8, 15), 'gold', hi=P((6, 2), (5, 3)))


@icon('healer', '치유사 (치유 십자)')
def _(ic):
    ic.add(R(5, 1, 10, 14) | R(1, 5, 14, 10), 'life', glow=True, hi=P((6, 2), (6, 3)))
    ic.add(R(7, 3, 8, 12) | R(3, 7, 12, 8), 'life', glow=True, tone=5)


@icon('judge', '심판관 (저울)')
def _(ic):
    for L in ICONS['scales'][0].layers:
        ic.layers.append(L)


@icon('archbishop', '대주교 (주교관)')
def _(ic):
    ic.add(poly([(3, 15), (3, 7), (8, 0.5), (13, 7), (13, 15)]), 'cloth_white', hi=P((5, 6), (6, 5)))
    ic.add(R(3, 12, 12, 13), 'gold')
    ic.add(R(7, 4, 8, 11) | R(5, 6, 10, 7), 'gold', tone=3)


@icon('lifebinder', '생명술사 (꽃)')
def _(ic):
    ic.add(ell(4, 12.5, 3.6, 1.8, -math.pi / 6) | ell(12, 12.5, 3.6, 1.8, math.pi / 6), 'life')
    for k in range(5):
        a = -math.pi / 2 + k * 2 * math.pi / 5
        ic.add(disc(8 + 3.6 * math.cos(a), 7 + 3.6 * math.sin(a), 2.7), 'cloth_pink')
    ic.add(disc(8, 7, 2.0), 'holy', glow=True)


@icon('crusader', '성전사 (십자 방패)')
def _(ic):
    ic.add(poly([(2, 1.5), (14, 1.5), (14, 8), (8, 15), (2, 8)]), 'cloth_white', hi=P((3, 2), (3, 3)))
    ic.add(R(7, 3, 8, 12) | R(4, 5, 11, 6), 'cloth_red')


@icon('exorcist', '퇴마사 (봉인 — 어둠을 누르는 빛)')
def _(ic):
    ic.add(disc(8, 8, 6.9), 'dark', tone=2, flat=True)
    ic.add(ring(8, 8, 5.6, 6.9), 'dark', tone=3, hi=P((3, 4), (4, 3)))
    ic.add(star(8, 8, 6.4, 1.6, 4), 'holy', glow=True, hi=P((7, 7), (8, 7)))
    ic.add(star(8, 8, 3.8, 1.1, 4, rot=-math.pi / 4), 'holy', glow=True, tone=3)
    ic.add(R(7, 7, 8, 8), 'holy', glow=True, tone=5)


# ================================================================== 별칭 (같은 그림)
ALIAS.update({
    'phys': 'atk', 'spd': 'bolt', 'amp': 'bolt', 'range': 'target', 'hp': 'heart', 'base': 'castle',
    'battle': 'swords', 'boss': 'crown', 'win': 'trophy', 'lose': 'skull', 'awaken': 'fire',
    'wild': 'sparkle', 'joker': 'card', 'anchor': 'pin', 'regen': 'recycle', 'guard': 'heart', 'armed': 'swords',
    'promote': 'arrow_up', 'clone': 'twin', 'balance': 'scales', 'cheat': 'tools', 'settings': 'gear',
    'bow': 'arch', 'sound': 'sound_on', 'mute': 'sound_off', 'logo': 'dice', 'link': 'chain', 'cycle': 'shuffle',
    'heal': 'drop', 'frostbite': 'ice', 'holy_light': 'holy',
})


def build():
    os.makedirs(OUT, exist_ok=True)
    meta = {}
    imgs = {}
    for name, (ic, note) in ICONS.items():
        im = ic.render()
        imgs[name] = im
        im.save(os.path.join(OUT, name + '.png'))
        meta[name] = note
    for a, b in ALIAS.items():
        imgs[b].save(os.path.join(OUT, a + '.png'))
        meta[a] = '= ' + b
    with open(os.path.join(OUT, 'icons.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    # 미리보기: 1배 · 2배 · 3배 줄 + 4배 격자
    names = list(ICONS)
    cols = 12
    S = 4
    bg = RAMPS['ui_panel'][1]
    rows = (len(names) + cols - 1) // cols
    prev = Image.new('RGBA', (cols * 20 * S + 8, rows * 20 * S + 8), bg + (255,))
    for i, n in enumerate(names):
        im = imgs[n].resize((N * S, N * S), Image.NEAREST)
        prev.alpha_composite(im, (8 + (i % cols) * 20 * S, 8 + (i // cols) * 20 * S))
    os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
    prev.save(os.path.join(HERE, 'out', 'icons_preview.png'))
    small = Image.new('RGBA', (cols * 36 + 4, rows * 36 + 4), RAMPS['ui_ink'][1] + (255,))
    for i, n in enumerate(names):
        small.alpha_composite(imgs[n].resize((32, 32), Image.NEAREST), (4 + (i % cols) * 36, 4 + (i // cols) * 36))
    small.save(os.path.join(HERE, 'out', 'icons_preview_x2.png'))
    print(len(ICONS), 'icons +', len(ALIAS), 'aliases →', OUT)
    return names


if __name__ == '__main__':
    for i, n in enumerate(build()):
        pass
