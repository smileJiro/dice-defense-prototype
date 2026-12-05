"""world.py — 전장 배경 (512×384 아트 px) · 바깥 채움 타일 (64×64) · 칸 타일 (44×44 ×4)

실행: python world.py   →  art/px/world/battlefield.png · battlefield_ext.png · cell.png
                          + pixel-art/pipeline/out/ 에 3배 미리보기

구도 (docs/art/pixel-style.md: 전장 512×384, 칸 44 px, 11열×5줄)
 · 칸 영역 x 14..498, y 140..360 — 채도 낮은 풀밭 (격자선은 그리지 않음, 명도 차를 작게 → 캐릭터가 뜸)
 · 위쪽 풍경: 하늘 띠 → 먼 산 두 겹 → 먼 숲 띠 → 왼쪽 요새(우리가 지키는 성: 둥근 탑 · 성문 · 네모 탑 · 깃발)
             → 오른쪽 숲과 숲 틈에서 나오는 흙길 (적이 오는 쪽)
 · 아래 y 360..384: 풀 가장자리 + 흙 절벽 (바깥 채움 타일로 자연스럽게 이어짐)
광원은 왼쪽 위 (캐릭터와 같음). 색은 전부 palette / world_px 램프.
"""
import math, os
from PIL import Image
import world_px as wp
from world_px import C, hsh, vnoise, fbm, bayer, darker, RAMPS, REV
from pxr import Canvas, Circle, Ellipse, Box, Poly, Union, Capsule

W, H = 512, 384
FX0, FX1, FY0, FY1 = 14, 498, 140, 360
GROUND_TOP = 112


def put(px, x, y, c):
    if 0 <= x < W and 0 <= y < H:
        px[x, y] = tuple(c[:3]) + (255,)


def band(y, edges, base=3):
    """y에 따라 단계가 바뀌는 띠 (경계 4px은 Bayer 디더)"""
    return lambda x: base + sum(1 for b in edges if y >= b or (b - 4 <= y < b and (y - (b - 4)) / 4 > bayer(x, y)))


# ---------------------------------------------------------------- 하늘 · 구름
def draw_sky(px):
    for y in range(0, 110):
        tf = band(y, (18, 44))  # 4px 디더 경계
        for x in range(W):
            px[x, y] = C('sky', tf(x)) + (255,)


def draw_clouds(img):
    cv = Canvas(W, 44)
    clouds = [(150, 18, 1.0, 1), (318, 12, 0.8, 2), (430, 24, 1.15, 3), (64, 8, 0.6, 4)]
    for cx, cy, k, s in clouds:
        parts = []
        n = 5
        for i in range(n):
            ox = (i - (n - 1) / 2) * 9 * k + (hsh(i, s, 5) - 0.5) * 4
            r = (6 + 5 * math.sin(math.pi * (i + 0.5) / n) + hsh(i, s, 6) * 2) * k
            parts.append(Circle(cx + ox, cy - r * 0.35, r, 'cloud'))
        base = cy + 4 * k
        cv.add(Union(parts, 'cloud', smooth=4, tone=1, th=6, clip=(lambda b: (lambda x, y: y <= b))(base)))
    im = cv.render(outline=False, inner=False, shadows=False)
    img.alpha_composite(im, (0, 0))


# ---------------------------------------------------------------- 먼 산 두 겹
def mountains(px, peaks, mat, tones, seed, snow=False):
    for x in range(W):
        best, pk = 1e9, None
        for (mx, my, k) in peaks:
            jag = (fbm(x, my, 9, seed, 2) - 0.5) * 6
            ry = my + abs(x - mx) * k + jag
            if ry < best:
                best, pk = ry, (mx, my, k)
        top = int(round(best))
        for y in range(max(0, top), 112):
            mx, my, k = pk
            # 능선 아래로 내려가는 갈라짐 선 (왼쪽 = 빛, 오른쪽 = 그늘)
            split = mx + (y - my) * 0.25 + (fbm(mx, y, 6, seed + 3, 2) - 0.5) * 8
            lit = x < split
            t = tones[1] if lit else tones[0]
            # 골짜기 줄무늬 (빛 쪽에만 가끔)
            # 빛 쪽 비탈에 그늘진 골짜기 하나 (능선과 평행한 가는 선)
            if lit and abs((x - mx) + (y - my) * 0.55 + 10) < 1.2 and y > my + 8:
                t = tones[0]
            if snow and y < my + 7 + (fbm(x, 0, 4, seed + 9, 1) - 0.5) * 4:
                px[x, y] = C('cloud', 5 if lit else 3) + (255,)
                continue
            px[x, y] = C(mat, t) + (255,)


def draw_far_wood(px):
    """먼 숲 띠: 둥근 나무 꼭대기가 이어진 실루엣, 꼭대기 왼쪽 위만 밝게"""
    bumps = []
    x = -4
    i = 0
    while x < W + 8:
        r = 4 + hsh(i, 1, 21) * 4
        bumps.append((x, 82 + (hsh(i, 2, 21) - 0.5) * 6 - r * 0.4, r))
        x += r * 1.3; i += 1
    for y in range(60, 112):
        for x in range(W):
            inside = y >= 84
            lit = False
            for bx, by, r in bumps:
                if abs(x - bx) > r + 1:
                    continue
                d = math.hypot(x - bx, y - by)
                if d <= r:
                    inside = True
                    if (x - bx) * 0.7 + (y - by) < -r * 0.35:
                        lit = True
            if inside:
                t = 3 if lit else 2
                if y > 92 and hsh(x, 0, 22) > 0.86 and (y + x) % 3:
                    t = 1
                px[x, y] = C('far_wood', t) + (255,)


# ---------------------------------------------------------------- 바닥 (풀밭)
def road_dist(x, y):
    pts = [(452, 96), (460, 108), (476, 122), (500, 134), (520, 140)]
    best = 1e9
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        ex, ey = bx - ax, by - ay
        h = max(0, min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)))
        d = math.hypot(x - ax - ex * h, y - ay - ey * h)
        best = min(best, d)
    return best


def ground_cell(x, y):
    """(재질, 단계) — 풀밭 바탕. 명도는 거의 같고(3단) 색상만 살짝 다른 두 풀 램프로 얼룩 → 낮은 대비"""
    n = fbm(x, y, 40, 3, 3)
    m, t = ('meadow_w', 3) if n > 0.56 else ('meadow', 3)
    # 그늘진 풀 무더기: 작게, 드물게
    if fbm(x, y, 9, 4, 2) > 0.78 and n < 0.46:
        t = 2
    # 밟힌 흙자리: 둥글고 작게, 오른쪽(적이 오는 쪽)에 더 많이
    thr = 0.835 - 0.06 * max(0.0, (x - 320) / 192)
    d = fbm(x + 1000, y * 1.6, 18, 9, 2)
    if d > thr and y > 116:
        # 오른쪽 아래 가장자리는 한 단계 어둡게 (패인 느낌)
        dn = fbm(x + 1002, (y + 2) * 1.6, 18, 9, 2)
        return ('road', 2 if fbm(x + 999, y * 1.6, 18, 9, 2) <= thr or dn <= thr else 3)
    # 길
    rw = 3 + (y - 96) * 0.18
    rd = road_dist(x, y)
    if y < 146 and rd < rw + (vnoise(x, y, 3, 31) - 0.5) * 2:
        return ('road', 3 if rd < rw - 1.5 else 2)
    return (m, t)


def draw_ground(px):
    for y in range(GROUND_TOP - 16, FY1):
        for x in range(W):
            if y < GROUND_TOP and road_dist(x, y) > 3 + (y - 96) * 0.18 + 1:
                continue
            m, t = ground_cell(x, y)
            # 칸 영역 위쪽(먼 쪽)은 조금 어둡게 이어 붙임
            if m.startswith('meadow') and y < 134 + vnoise(x, 0, 5, 33) * 6:
                t = 2
            px[x, y] = C(m, t) + (255,)
    # 풀 · 자갈 · 꽃 (드물게, 낮은 대비)
    for gy in range(GROUND_TOP, FY1 - 2, 8):
        for gx in range(0, W, 9):
            r = hsh(gx, gy, 41)
            x = gx + int(hsh(gx, gy, 42) * 8)
            y = gy + int(hsh(gx, gy, 43) * 7)
            if y >= FY1 - 2:
                continue
            m, t = ground_cell(x, y)
            dens = 0.42 if y < FY0 else 0.30
            if m.startswith('meadow') and r < dens:
                tt = t + 1
                v = int(hsh(gx, gy, 44) * 3)
                pts = [((0, -1), tt), ((-1, 0), tt)] if v == 0 else \
                      [((0, -1), tt), ((1, -2), tt), ((-1, 0), tt)] if v == 1 else \
                      [((-1, -1), tt), ((1, -1), tt), ((0, 0), tt)]
                for (ox, oy), c in pts:
                    put(px, x + ox, y + oy, C(m, c))
                put(px, x + 1, y + 1, C(m, t - 1))
            elif r > 0.985:
                put(px, x, y, C('stone', 4)); put(px, x + 1, y, C('stone', 3))
                put(px, x, y + 1, C('stone', 2)); put(px, x + 1, y + 1, C(m, max(1, t - 1)))
            elif 0.955 < r < 0.97 and m.startswith('meadow') and x < 330:
                c = C('holy', 4) if hsh(gx, gy, 45) < 0.5 else C('cloth_white', 4)
                put(px, x, y, c)
                if hsh(gx, gy, 46) < 0.6:
                    put(px, x + 2, y + 1, c)


def draw_edge(img):
    """아래 가장자리: 풀 턱 + 흙 절벽 + 돌"""
    px = img.load()
    for y in range(FY1, H):
        for x in range(W):
            lip = FY1 + 1 + int(vnoise(x, 0, 3, 51) * 2.5)
            if y < lip:
                px[x, y] = C('meadow', 4 if y == FY1 and hsh(x, y, 52) > 0.35 else 3) + (255,)
                continue
            dy = y - lip
            st = fbm(x * 0.5, y * 2, 6, 53, 2)
            t = 3 if st > 0.58 else 2
            if dy < 2:
                t = 1                                   # 풀 턱 아래 그늘
            elif dy > 13:
                t = 1 if (dy - 13) / 6 > bayer(x, y) else t
            if dy > 18:
                t = 0 if (dy - 18) / 5 > bayer(x, y) else 1
            px[x, y] = C('dirt', t) + (255,)
        # 늘어진 풀 끝
    for x in range(0, W, 3):
        if hsh(x, 1, 54) < 0.4:
            lip = FY1 + 1 + int(vnoise(x, 0, 3, 51) * 2.5)
            for k in range(1 + int(hsh(x, 2, 54) * 3)):
                put(px, x, lip + k, C('meadow', 3 - (k > 1)))
    # 절벽 속 돌
    cv = Canvas(W, 30)
    i = 0
    x = 6
    while x < W:
        r = 3 + hsh(i, 0, 55) * 3
        cv.add(Ellipse(x, 14 + hsh(i, 1, 55) * 8, r * 1.4, r, 'stone_warm', tone=-1 if hsh(i, 2, 55) < 0.5 else 0))
        x += 22 + hsh(i, 3, 55) * 40; i += 1
    rocks = cv.render()
    img.alpha_composite(rocks, (0, FY1 + 2))
    # 바닥으로 내려갈수록 어둡게: 돌도 아래쪽은 덮음
    for y in range(H - 5, H):
        for x in range(W):
            c = px[x, y]
            mt = REV.get(c[:3])
            if mt and mt[0] != 'dirt' and (y - (H - 5)) / 5 > bayer(x, y):
                px[x, y] = C('dirt', 1 if y < H - 2 else 0) + (255,)


# ---------------------------------------------------------------- 나무 (pxr — 캐릭터와 같은 명암 · 외곽선 규칙)
def tree_round(cv, cx, base, k, tid, z):
    part = 'tree%d' % tid
    cv.add(Box(cx, base - 5 * k, 1.6 * k, 6 * k, 'wood', z=z, part=part, flat=0.3))
    cv.add(Box(cx, base - 0.5, 3 * k, 1, 'wood', z=z, part=part, tone=-1))
    R = 9 * k
    cy = base - 10 * k - R
    clumps = [(0, 0, 1.0), (-0.75, 0.35, 0.7), (0.75, 0.4, 0.72), (-0.3, -0.6, 0.66), (0.35, -0.45, 0.6), (0, 0.6, 0.7)]
    for i, (ox, oy, rr) in enumerate(clumps):
        cv.add(Circle(cx + ox * R + (hsh(tid, i, 61) - 0.5) * 2, cy + oy * R, R * rr, 'leaf', z=z + 1 + oy, part=part,
                      th=R * rr * 0.9))


def tree_pine(cv, cx, base, k, tid, z):
    part = 'pine%d' % tid
    cv.add(Box(cx, base - 3 * k, 1.4 * k, 4 * k, 'wood', z=z, part=part, tone=-1))
    tiers = 3
    for i in range(tiers):
        w = (11 - i * 2.6) * k
        yb = base - 5 * k - i * 9 * k
        yt = yb - 15 * k
        cv.add(Poly([(cx, yt), (cx + w, yb), (cx + w * 0.4, yb - 1.5 * k), (cx - w * 0.4, yb - 1.5 * k), (cx - w, yb)],
                    'leaf_dark', z=z + 1 + (tiers - i) * 0.1, part=part, th=w * 0.7))


def draw_forest(img):
    Y0 = 36
    cv = Canvas(W, GROUND_TOP + 30 - Y0)
    # 뒷줄 침엽수
    x, i = 136, 0
    while x < W + 10:
        if not (436 < x < 470):
            k = 0.85 + hsh(i, 0, 62) * 0.45
            tree_pine(cv, x, 118 - Y0 + hsh(i, 1, 62) * 4, k, i, 2 + hsh(i, 2, 62))
        x += 11 + hsh(i, 3, 62) * 9; i += 1
    # 앞줄 활엽수
    x, i = 146, 100
    while x < W + 12:
        if not (432 < x < 474):
            k = 0.85 + hsh(i, 0, 63) * 0.35
            tree_round(cv, x, 128 - Y0 + hsh(i, 1, 63) * 6, k, i, 10 + hsh(i, 2, 63) * 3)
        x += 20 + hsh(i, 3, 63) * 12; i += 1
    im = cv.render()
    img.alpha_composite(im, (0, Y0))
    return im, Y0


# ---------------------------------------------------------------- 요새 (픽셀 단위로 직접)
def cyl_tone(u):
    u = max(-0.999, min(0.999, u))
    v = -0.55 * u + 0.62 * math.sqrt(1 - u * u)
    return 4 if v > 0.62 else 3 if v > 0.22 else 2 if v > -0.25 else 1


def brick(x, y, base, bw=8, bh=5, s=0, hl=True):
    row = y // bh
    xx = x + (row % 2) * (bw // 2)
    if y % bh == bh - 1 or xx % bw == bw - 1:
        return base - 1
    r = hsh(xx // bw, row, 70 + s)
    if r < 0.14:
        return base - 1
    if hl and y % bh == 0 and r > 0.55 and xx % bw < bw - 3:
        return base + 1
    return base


def draw_fort(layer):
    px = layer.load()
    M = 'stone_warm'
    # ---- 성벽 (x 0..141)
    WT = 66
    for y in range(WT - 6, 138):
        for x in range(0, 142):
            if y < WT:
                if x % 10 < 6:
                    t = 4 if (x % 10 == 0 or y == WT - 6) else 2 if x % 10 == 5 else 3
                    px[x, y] = C(M, t) + (255,)
                continue
            if y < WT + 2:
                t = 4
            elif y == WT + 2:
                t = 1
            else:
                base = 3 if y < 120 else 2 if y < 131 else 2
                if y >= 116 - vnoise(x, 0, 4, 34) * 6:
                    base = 2
                if y >= 131:
                    t = brick(x, y, 2, 12, 7, 3, hl=False)
                else:
                    t = brick(x, y, base)
                if y > 112 and fbm(x, y, 7, 71, 2) > 0.72:
                    px[x, y] = C('leaf', 2 if hsh(x, y, 72) < 0.6 else 3) + (255,)
                    continue
            px[x, y] = C(M, t) + (255,)
    # ---- 성문 탑 (x 60..106) — 앞으로 튀어나옴: 오른쪽 벽에 그림자
    GT, GX0, GX1 = 52, 60, 106
    for y in range(GT - 6, 138):
        for x in range(GX0, GX1 + 1):
            if y < GT:
                if (x - GX0) % 9 < 6:
                    q = (x - GX0) % 9
                    t = 4 if (q == 0 or y == GT - 6) else 2 if q == 5 else 3
                    px[x, y] = C('stone', t) + (255,)
                else:
                    px[x, y] = (0, 0, 0, 0)
                continue
            if y < GT + 2:
                t = 4
            elif y == GT + 2:
                t = 1
            else:
                t = brick(x - GX0, y, 3 if y < 122 else 2, 9, 5, 5)
                if x == GX0:
                    t = 4 if y < 122 else 3
                if x == GX1:
                    t = 2
            px[x, y] = C('stone', t) + (255,)
    for y in range(GT + 2, 138):
        for x in range(GX1 + 1, GX1 + 4):
            if y < GT + 2 + (x - GX1):
                continue
            px[x, y] = darker(px[x, y]) + (255,)
    # 성문 아치 (가운데 83, 반폭 11, 꼭대기 87)
    ax, ay, ar = 83, 98, 11
    for y in range(ay - ar - 5, 138):
        for x in range(ax - ar - 5, ax + ar + 6):
            dx, dy = x - ax, y - ay
            d = math.hypot(dx, min(0, dy))
            inner = (dy >= 0 and abs(dx) < ar) or (dy < 0 and d < ar)
            ring = (not inner) and ((dy >= 0 and abs(dx) < ar + 4 and y < ay + 3) or (dy < 0 and d < ar + 4))
            if inner:
                # 안쪽 어둠 + 올린 쇠창살 + 열린 나무 문짝
                depth = (y - (ay - ar)) / (138 - (ay - ar))
                t = 0 if depth < 0.55 else 1
                if y >= 132:
                    t = 2 if (x + y) % 5 else 1
                c = C('stone', t)
                if y < ay - 2 and ((x - ax) % 4 == 0 or (y - (ay - ar)) % 4 == 0):
                    c = C('steel_dark', 2 if (x - ax) % 4 == 0 else 1)
                if ay - 3 <= y <= ay - 1 and (x - ax) % 4 == 0:
                    c = C('steel_dark', 3 if y < ay - 1 else 2)
                if abs(dx) >= ar - 4 and y > ay - 1:
                    side = dx < 0
                    c = C('wood', (2 if side else 1) if (y % 6) else 1)
                    if abs(dx) == ar - 4:
                        c = C('wood', 1)
                px[x, y] = c + (255,)
            elif ring:
                a = math.atan2(dy, dx) if dy < 0 else (math.pi if dx < 0 else 0)
                seg = int((a + math.pi) / math.pi * 7)
                edge = abs(((a + math.pi) / math.pi * 7) - round((a + math.pi) / math.pi * 7)) < 0.12 and dy < 0
                lit = dx < 0 or dy < -ar * 0.7
                t = (4 if lit else 3) if not edge else 2
                if dy < 0 and abs(dx) <= 2 and d >= ar:
                    t = 4 if dx <= 0 else 3                          # 쐐기돌
                if (dy < 0 and d >= ar + 3) or (dy >= 0 and abs(dx) >= ar + 3):
                    t = 2
                px[x, y] = C('stone', t) + (255,)
    # 방패 문장 (금 테 · 빨강)
    sx, sy = 83, 70
    for y in range(sy - 5, sy + 7):
        for x in range(sx - 5, sx + 6):
            dx, dy = x - sx, y - sy
            hw = 5 if dy < 2 else 5 - (dy - 1)
            if abs(dx) > hw or hw <= 0:
                continue
            edge = abs(dx) == hw or dy == -5 or (dy >= 2 and abs(dx) >= hw - 1)
            if edge:
                c = C('gold', 4 if (dx < 0 or dy == -5) else 2)
            else:
                c = C('cloth_red', 4 if dx < 0 else 3)
                if dx == 0 or dy == 0:
                    c = C('gold', 4 if dx <= 0 and dy <= 0 else 3)
            px[x, y] = c + (255,)
    # 화살 구멍
    for (wx, wy, hh) in ((70, 60, 7), (96, 60, 7), (22, 72, 8), (32, 104, 7), (128, 64, 7)):
        for y in range(wy, wy + hh):
            px[wx, y] = C('stone', 0) + (255,)
            px[wx + 1, y] = C('stone', 1) + (255,)
        px[wx, wy + hh] = C('stone', 4) + (255,); px[wx + 1, wy + hh] = C('stone', 4) + (255,)
    # ---- 네모 탑 (x 116..141)
    TX0, TX1, TT = 116, 141, 44
    for y in range(TT - 6, 138):
        for x in range(TX0, TX1 + 1):
            if y < TT:
                q = (x - TX0) % 9
                if q < 6:
                    t = 4 if (q == 0 or y == TT - 6) else 2 if q == 5 else 3
                    px[x, y] = C(M, t) + (255,)
                else:
                    px[x, y] = (0, 0, 0, 0)
                continue
            if y < TT + 2:
                t = 4
            elif y == TT + 2:
                t = 1
            else:
                t = brick(x - TX0, y, 3 if y < 122 else 2, 8, 5, 9)
                if x == TX0:
                    t = 4 if y < 122 else 3
                if x >= TX1 - 2:
                    t = brick(x, y, 2, 8, 5, 9, hl=False)
            px[x, y] = C(M, t) + (255,)
    # ---- 둥근 탑 (가운데 26, 반지름 19)
    cx, r = 26, 19
    for y in range(46, 138):
        for x in range(cx - r, cx + r + 1):
            u = (x - cx) / (r + 0.5)
            base = cyl_tone(u)
            if y > 116 + vnoise(x, 0, 4, 35) * 8 and base > 1:
                base -= 1
            a = math.asin(max(-1, min(1, u)))
            col = (a + math.pi / 2) * r / 7.0
            row = y // 5
            col += (row % 2) * 0.5
            frac = col - math.floor(col)
            t = base
            if y % 5 == 4 or frac < 0.12:
                t = base - 1
            elif hsh(int(col), row, 73) < 0.13:
                t = base - 1
            elif y % 5 == 0 and hsh(int(col), row, 73) > 0.6 and base < 4 and frac < 0.6:
                t = base + 1
            if y in (46, 47):
                t = 1 if y == 46 else 2                                  # 내민 돌 아래 그늘
            if y > 114 and fbm(x, y, 7, 74, 2) > 0.74:
                px[x, y] = C('leaf', 2 if base < 3 else 3) + (255,)
                continue
            px[x, y] = C(M, max(1, t)) + (255,)
    # 내민 난간 (반지름 22) + 총안
    R2 = 22
    for y in range(32, 46):
        for x in range(cx - R2, cx + R2 + 1):
            u = (x - cx) / (R2 + 0.5)
            a = math.asin(max(-1, min(1, u)))
            q = ((a + math.pi / 2) * R2 / 6.0) % 2
            if y < 38 and q >= 1.25:
                continue
            base = cyl_tone(u)
            if y < 38:
                t = base + (1 if y == 32 and base < 4 else 0)
                if q < 0.2:
                    t = min(4, base + 1)
                if q > 1.05:
                    t = base - 1
            elif y in (38, 39):
                t = min(4, base + 1) if y == 38 else base
            elif y >= 43:
                t = base - 1 if (x - cx) % 4 else base - 2               # 받침돌 줄
            else:
                t = brick(x, y, base, 7, 4, 11)
            px[x, y] = C(M, max(1, t)) + (255,)
    # 원뿔 지붕
    apex, rb, RR = 8, 33, 24
    for y in range(apex, rb + 1):
        hw = (y - apex) / (rb - apex) * RR
        for x in range(int(cx - hw), int(cx + hw) + 1):
            if hw < 0.5:
                u = 0
            else:
                u = (x - cx) / (hw + 0.5)
            if abs(u) > 1:
                continue
            base = cyl_tone(u * 0.95)
            sh = (y - apex) % 4
            off = 2 if ((y - apex) // 4) % 2 else 0
            t = base
            if sh == 3:
                t = base - 1
            elif (x + off) % 4 == 0 and sh > 0:
                t = base - 1
            if y == rb:
                t = 1
            px[x, y] = C('roof', max(1, min(4, t))) + (255,)
    # 깃대 + 깃발
    for y in range(0, apex + 1):
        px[cx, y] = C('wood', 3) + (255,)
    px[cx, 0] = C('gold', 4) + (255,)
    for y in range(1, 9):
        for x in range(cx + 1, cx + 14):
            k = x - cx
            wave = round(math.sin(k * 0.55) * 1.2)
            top = 1 + wave
            bot = 7 + wave - (k > 10) * (k - 10) * (1 if y > 4 else 0)
            if top <= y <= bot:
                t = 4 if y <= top + 1 else 3 if y < bot else 2
                if wave > 0 and y > top + 1:
                    t = max(2, t - 1)
                c = C('cloth_red', t)
                if k == 5 and top + 2 <= y <= top + 4 or (k in (4, 6) and y == top + 3):
                    c = C('gold', 4)
                px[x, y] = c + (255,)
    # ---- 걸개 깃발 (성벽 · 네모 탑)
    for bx in (50, 128):
        by0, by1 = 70 if bx == 50 else 52, 100 if bx == 50 else 84
        for x in range(bx - 5, bx + 6):
            px[x, by0 - 1] = C('wood', 4 if x < bx else 3) + (255,)
        for y in range(by0, by1 + 5):
            for x in range(bx - 4, bx + 5):
                dx = x - bx
                if y > by1 and abs(dx) < (y - by1) + 0:
                    continue                                              # 제비꼬리
                if dx in (-4, 4):
                    c = C('gold', 4 if dx < 0 else 2)
                elif y in (by0, by0 + 1):
                    c = C('gold', 4 if y == by0 else 3)
                else:
                    c = C('cloth_red', 4 if dx == -3 else 2 if dx == 3 else 3)
                    em = abs(dx) + abs(y - (by0 + 12))
                    if em <= 2:
                        c = C('gold', 4 if (dx <= 0 and y <= by0 + 12) else 3) if em in (2,) or (dx == 0 and y == by0 + 12) else C('cloth_crimson', 3)
                px[x, y] = c + (255,)
    # ---- 횃불 두 개 (성문 양옆) + 벽에 비친 빛
    for tx in (66, 100):
        ty = 98
        for y in range(ty - 7, ty + 6):
            for x in range(tx - 6, tx + 7):
                if math.hypot(x - tx, (y - ty + 3) * 1.2) < 6.5 and px[x, y][3]:
                    mt = REV.get(px[x, y][:3])
                    if mt and mt[0] in ('stone', 'stone_warm') and mt[1] < 4:
                        px[x, y] = C(mt[0], mt[1] + 1) + (255,)
        for y in range(ty, ty + 5):
            px[tx, y] = C('steel_dark', 2) + (255,)
        px[tx - 1, ty] = C('steel_dark', 3) + (255,); px[tx + 1, ty] = C('steel_dark', 1) + (255,)
        flame = [(0, -1, 5), (0, -2, 5), (-1, -1, 4), (1, -1, 3), (0, -3, 4), (-1, -2, 4), (1, -2, 3), (0, -4, 3), (-1, -3, 3)]
        for ox, oy, t in flame:
            px[tx + ox, ty + oy] = C('fire', t) + (255,)


def contact_shadow(px, objmask, ground):
    """물체 아래·오른쪽 바닥을 한 단계 어둡게 (빛이 왼쪽 위)"""
    out = []
    for y in range(GROUND_TOP, FY0 + 8):
        for x in range(W):
            if objmask(x, y) or not ground(x, y):
                continue
            for k in ((1, 1), (2, 1), (3, 2), (2, 2), (4, 3), (1, 2), (3, 1)):
                if objmask(x - k[0], y - k[1]):
                    out.append((x, y)); break
    for x, y in out:
        px[x, y] = darker(px[x, y]) + (255,)


def battlefield():
    img = Image.new('RGBA', (W, H), (0, 0, 0, 255))
    px = img.load()
    draw_sky(px)
    draw_clouds(img)
    mountains(px, [(40, 40, 0.75), (130, 30, 0.62), (230, 44, 0.7), (330, 26, 0.58), (440, 38, 0.7), (520, 30, 0.6)],
              'far', (3, 4), 81, snow=True)
    mountains(px, [(-10, 56, 0.55), (90, 60, 0.5), (190, 54, 0.6), (290, 62, 0.45), (380, 52, 0.55), (490, 58, 0.5)],
              'far', (2, 3), 83)
    draw_far_wood(px)
    draw_ground(px)
    # 문 앞 돌바닥
    for y in range(134, 146):
        for x in range(60, 108):
            e = ((x - 83) / 24) ** 2 + ((y - 134) / 10) ** 2
            if e < 1 - (vnoise(x, y, 3, 91) * 0.25):
                row = (y - 134) // 4
                xx = x + (row % 2) * 3
                t = 2 if (y - 134) % 4 == 3 or xx % 6 == 5 else 3
                if t == 3 and (y - 134) % 4 == 0 and hsh(xx // 6, row, 92) > 0.5:
                    t = 4
                px[x, y] = C('stone_warm', t) + (255,)
    forest, fy0 = draw_forest(img)
    fort = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    draw_fort(fort)
    wp.outline(fort)
    img.alpha_composite(fort)
    fpx, tpx = fort.load(), forest.load()

    def objmask(x, y):
        if not (0 <= x < W and 0 <= y < H):
            return False
        if fpx[x, y][3] and y >= 120:
            return True
        yy = y - fy0
        return 0 <= yy < forest.height and tpx[x, yy][3] > 0 and y >= 116

    contact_shadow(px, objmask, lambda x, y: REV.get(px[x, y][:3], ('', 0))[0] in ('meadow', 'meadow_w', 'road', 'stone_warm'))
    draw_edge(img)
    return img


# ---------------------------------------------------------------- 바깥 채움 타일 (64×64, 가로·세로 이음새 없음)
def ext_tile():
    """어두운 풀밭 (메도 1~2단). 화면에서는 더 어둡게 덮어 쓰므로 대비를 낮게, 반복이 티 나지 않게 작은 무늬만"""
    N = 64
    img = Image.new('RGBA', (N, N))
    px = img.load()
    for y in range(N):
        for x in range(N):
            n = fbm(x, y, 16, 101, 3, per=(4, 4))
            m = 'meadow_w' if fbm(x, y, 32, 105, 2, per=(2, 2)) > 0.55 else 'meadow'
            q = fbm(x, y, 4, 103, 2, per=(16, 16))
            t = 2 if (q > 0.74 and n > 0.45) else 0 if (q < 0.2 and n < 0.5) else 1
            if fbm(x, y, 8, 106, 2, per=(8, 8)) > 0.76:
                m, t = 'road', 1
            px[x, y] = C(m, t) + (255,)
    for i in range(26):
        x, y = int(hsh(i, 0, 104) * N), int(hsh(i, 1, 104) * N)
        m, t = REV.get(px[x, y][:3], ('meadow', 1))
        if hsh(i, 2, 104) < 0.75 and m != 'road':
            pts = ((0, -1), (-1, 0)) if hsh(i, 3, 104) < 0.5 else ((0, -1), (1, -2), (-1, 0))
            for ox, oy in pts:
                px[(x + ox) % N, (y + oy) % N] = C(m, t + 1) + (255,)
            px[(x + 1) % N, (y + 1) % N] = C(m, 0) + (255,)
        elif m == 'road' or hsh(i, 2, 104) > 0.9:
            px[x, y] = C('stone_warm', 2) + (255,); px[(x + 1) % N, y] = C('stone_warm', 1) + (255,)
            px[x, (y + 1) % N] = C('road', 0) + (255,); px[(x + 1) % N, (y + 1) % N] = C('road', 0) + (255,)
    return img


# ---------------------------------------------------------------- 칸 타일 (44×44 × 4: 보통 · 호버 · 놓을 곳 · 위험)
def cells():
    S = 44
    out = Image.new('RGBA', (S * 4, S), (0, 0, 0, 0))
    px = out.load()

    def P(f, x, y, c, a=255):
        px[f * S + x, y] = tuple(c[:3]) + (a,)

    def frame(f, inset, c_lit, c_dark, a=255, dash=0):
        lo, hi = inset, S - 1 - inset
        for i in range(lo, hi + 1):
            if dash and (i // dash) % 2:
                continue
            P(f, i, lo, c_lit, a); P(f, lo, i, c_lit, a)
            P(f, i, hi, c_dark, a); P(f, hi, i, c_dark, a)

    def corners(f, inset, L, c, c2=None):
        lo, hi = inset, S - 1 - inset
        for k in range(L):
            for (x, y) in ((lo + k, lo), (lo, lo + k), (hi - k, lo), (hi, lo + k),
                           (lo + k, hi), (lo, hi - k), (hi - k, hi), (hi, hi - k)):
                P(f, x, y, c if (c2 is None or (x <= S // 2 and y <= S // 2)) else c2)

    def fill(f, inset, c, a):
        for y in range(inset, S - inset):
            for x in range(inset, S - inset):
                if px[f * S + x, y][3] == 0:
                    P(f, x, y, c, a)

    sh = wp.palette.SHADOW
    # 0 보통: 아주 옅은 1px 안쪽 틀 (그림자색 반투명 — 바닥 그림자와 같은 방식)
    frame(0, 1, sh, sh, 56)
    corners(0, 1, 3, sh)
    for y in range(S):
        for x in range(S):
            if px[x, y][3] == 255:
                px[x, y] = sh + (92,)
    # 1 호버: 금색 모서리 + 밝은 틀 + 아주 옅은 채움
    frame(1, 1, C('ui_gold', 4), C('ui_gold', 3))
    corners(1, 1, 7, C('ui_gold', 5), C('ui_gold', 4))
    corners(1, 2, 0, C('ui_gold', 4))
    fill(1, 2, C('ui_gold', 4), 28)
    # 2 놓을 곳: 청록 두 겹 틀 + 채움
    frame(2, 1, C('ui_teal', 4), C('ui_teal', 3))
    frame(2, 2, C('ui_teal', 3), C('ui_teal', 2), 170)
    corners(2, 1, 8, C('ui_teal', 5))
    fill(2, 3, C('ui_teal', 3), 52)
    # 3 위험: 빨강 틀 + 사선 빗금 (반투명)
    frame(3, 1, C('ui_red', 4), C('ui_red', 3))
    frame(3, 2, C('ui_red', 3), C('ui_red', 2), 170)
    corners(3, 1, 8, C('ui_red', 5))
    for y in range(3, S - 3):
        for x in range(3, S - 3):
            if px[3 * S + x, y][3] == 0:
                if (x + y) % 8 in (0, 1):
                    P(3, x, y, C('ui_red', 3), 70)
                else:
                    P(3, x, y, C('ui_red', 2), 34)
    return out


def main():
    dst = wp.ensure('art', 'px', 'world')
    bf = battlefield()
    bf.save(os.path.join(dst, 'battlefield.png'))
    wp.preview(bf, 3).save(os.path.join(wp.OUT, 'world_battlefield_x3.png'))
    ext = ext_tile()
    ext.save(os.path.join(dst, 'battlefield_ext.png'))
    tiled = Image.new('RGBA', (64 * 4, 64 * 3))
    for i in range(4):
        for j in range(3):
            tiled.paste(ext, (i * 64, j * 64))
    wp.preview(tiled, 3).save(os.path.join(wp.OUT, 'world_ext_tiled_x3.png'))
    ce = cells()
    ce.save(os.path.join(dst, 'cell.png'))
    # 확인용: 전장 위에 칸 타일 · 기사 스프라이트 얹기
    chk = bf.copy()
    for c in range(11):
        for r in range(5):
            f = 0
            if (c, r) == (2, 1): f = 1
            if (c, r) == (3, 1): f = 2
            if (c, r) == (9, 3): f = 3
            chk.alpha_composite(ce.crop((f * 44, 0, f * 44 + 44, 44)), (FX0 + c * 44, FY0 + r * 44))
    ref = os.path.join(wp.HERE, 'out', 'ref_knight.png')
    if os.path.exists(ref):
        kn = Image.open(ref).convert('RGBA').crop((0, 0, 128, 128))
        for (c, r) in ((0, 0), (1, 2), (4, 4), (2, 1)):
            chk.alpha_composite(kn, (FX0 + c * 44 + 22 - 62, FY0 + r * 44 + 40 - 118))
        mon = kn.transpose(Image.FLIP_LEFT_RIGHT)
        for (c, r) in ((9, 1), (10, 3)):
            chk.alpha_composite(mon, (FX0 + c * 44 + 22 - 66, FY0 + r * 44 + 40 - 118))
    wp.preview(chk, 2).save(os.path.join(wp.OUT, 'world_check_x2.png'))
    wp.preview(ce, 4, bg=RAMPS['meadow'][3]).save(os.path.join(wp.OUT, 'world_cells_x4.png'))
    print('world ok')


if __name__ == '__main__':
    main()
