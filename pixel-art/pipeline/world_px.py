"""world_px.py — 배경·이펙트·주사위가 같이 쓰는 픽셀 도우미 (노이즈 · 램프 조회 · 외곽선 · 미리보기)

색은 전부 palette 램프에서만 가져온다. 새 재질은 여기서 palette.RAMPS에 런타임으로 더한다 (palette.py는 건드리지 않음).
"""
import math, os
from PIL import Image
import palette
from palette import RAMPS, INK

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(HERE, 'out')

# ---------------------------------------------------------------- 런타임 재질 (전장 · 이펙트 · 주사위)
EXTRA = {
    'sky':       (212, 0.42, 0.04),
    'cloud':     (222, 0.16, 0.20),
    'far':       (222, 0.22, 0.06),     # 먼 산 (대기 원근 — 푸르고 밝게)
    'far_wood':  (176, 0.20, -0.02),    # 먼 숲 띠
    'leaf':      (118, 0.40, -0.06),    # 앞 나무
    'leaf_dark': (148, 0.34, -0.14),    # 침엽수
    'meadow':    (96, 0.30, -0.08),     # 전장 바닥 풀 (채도 낮게 → 캐릭터가 뜸)
    'meadow_w':  (80, 0.32, -0.07),     # 바닥 풀 얼룩 (명도 같고 색상만 노랗게)
    'road':      (32, 0.26, -0.08),     # 흙길
    'roof':      (356, 0.48, -0.08),    # 탑 지붕 (전사 빨강과 같은 계열)
    'phys':      (220, 0.10, 0.24),     # 물리 타격 (흰빛)
    'die_white': (40, 0.14, 0.26),
    'die_black': (230, 0.14, -0.22),
    'die_gold':  (44, 0.72, 0.06),
    'pip_red':   (356, 0.70, -0.02),
}
for _k, _v in EXTRA.items():
    if _k not in RAMPS:
        RAMPS[_k] = palette.ramp(*_v)

REV = {}
for _m, _r in RAMPS.items():
    for _t, _c in enumerate(_r):
        REV.setdefault(_c, (_m, _t))


def C(m, t):
    return RAMPS[m][max(0, min(5, t))]


def ink(c):
    return tuple(round(a * 0.65 + b * 0.35) for a, b in zip(c, INK))


def darker(c, n=1):
    """램프 색을 n단 어둡게 (램프에 없는 색은 잉크 쪽으로)"""
    mt = REV.get(tuple(c[:3]))
    if mt is None:
        return ink(tuple(c[:3]))
    return C(mt[0], mt[1] - n)


# ---------------------------------------------------------------- 노이즈 (해시 기반, 시드 고정)
def hsh(x, y, s=0):
    n = (x * 374761393 + y * 668265263 + s * 1442695041) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffffff) / 16777216.0


def vnoise(x, y, sc, s=0, per=None):
    """값 노이즈 0~1. per = (가로 주기, 세로 주기) 격자 칸 수 (이음새 없는 타일용)"""
    fx, fy = x / sc, y / sc
    ix, iy = math.floor(fx), math.floor(fy)
    tx, ty = fx - ix, fy - iy
    tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)

    def g(i, j):
        if per:
            i %= per[0]; j %= per[1]
        return hsh(i, j, s)
    a = g(ix, iy) + (g(ix + 1, iy) - g(ix, iy)) * tx
    b = g(ix, iy + 1) + (g(ix + 1, iy + 1) - g(ix, iy + 1)) * tx
    return a + (b - a) * ty


def fbm(x, y, sc, s=0, octv=3, per=None):
    t, amp, tot = 0.0, 1.0, 0.0
    for o in range(octv):
        p = (per[0] * 2 ** o, per[1] * 2 ** o) if per else None
        t += vnoise(x, y, sc / 2 ** o, s + o * 17, p) * amp
        tot += amp; amp *= 0.5
    return t / tot


BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def bayer(x, y):
    return (BAYER[y & 3][x & 3] + 0.5) / 16


# ---------------------------------------------------------------- 레이어 도우미
def outline(img, skip_lit=False):
    """투명 칸 중 그림에 닿은 칸에 외곽선 (pxr과 같은 규칙: 왼쪽·위 = 램프 1, 오른쪽·아래 = 램프 0+잉크)"""
    W, H = img.size
    px = img.load()
    add = {}
    for y in range(H):
        for x in range(W):
            if px[x, y][3]:
                continue
            best = None
            for ox, oy, lit in ((1, 0, True), (0, 1, True), (-1, 0, False), (0, -1, False)):
                xx, yy = x + ox, y + oy
                if 0 <= xx < W and 0 <= yy < H and px[xx, yy][3]:
                    mt = REV.get(px[xx, yy][:3])
                    if mt is None:
                        c = ink(px[xx, yy][:3])
                    else:
                        c = C(mt[0], 1) if lit else ink(C(mt[0], 0))
                    if lit and skip_lit:
                        continue
                    if best is None or (not lit and best[1]):
                        best = (c, lit)
            if best:
                add[(x, y)] = best[0]
    for (x, y), c in add.items():
        px[x, y] = c + (255,)
    return img


def preview(img, scale=3, bg=(38, 34, 48)):
    b = Image.new('RGBA', img.size, bg + (255,))
    b.alpha_composite(img)
    return b.resize((img.width * scale, img.height * scale), Image.NEAREST)


def ensure(*parts):
    p = os.path.join(ROOT, *parts)
    os.makedirs(p, exist_ok=True)
    return p


os.makedirs(OUT, exist_ok=True)
