"""pxr.py — DIFENCE 픽셀 렌더러 (모든 캐릭터·몬스터·소품을 같은 규칙으로 그림)

생각: 손으로 점을 찍으면 그림마다 명암·외곽선 규칙이 흔들린다. 그래서 형태를 '입체 도형'으로 놓고
      한 광원 · 한 팔레트 · 한 외곽선 규칙으로 '픽셀 단위로 직접' 칠한다 (안티에일리어싱 없음).

규칙 (docs/art/pixel-style.md 와 같음)
 · 광원: 왼쪽 위 앞 (L = (-0.55, -0.75, 0.62)), 모든 그림 동일
 · 명암: 재질 램프의 1~4단만 면에 씀. 5단(하이라이트)은 광택 재질(metal·gem·hair·glow)의 가장 밝은 곳에만
 · 외곽선: 바깥 실루엣 1px — 아래·오른쪽(그늘 쪽)은 램프 0, 위·왼쪽(빛 쪽)은 램프 1 (색이 있는 선택적 외곽선)
 · 파츠 경계: 위에 겹친 파츠의 가장자리 1px를 그 파츠 램프 1로 (안쪽 선), 빛 쪽 가장자리는 램프 2
 · 그림자: 위 파츠가 아래 파츠에 오른쪽 아래로 1~2px 그림자를 드리움 (한 단계 어둡게)
 · 발광 재질(emit): 그늘 없이 3~5단, 바깥 외곽선은 램프 2 (빛나 보이게)
 · 고립 점 정리: 같은 색 이웃이 하나도 없는 외곽선 점은 지움

좌표: 픽셀 중심 기준, x 오른쪽 +, y 아래 +.
"""
import math
from PIL import Image
from palette import RAMPS, INK

L = (-0.55, -0.75, 0.62)
_ln = math.sqrt(sum(c * c for c in L))
L = tuple(c / _ln for c in L)

GLOSS = {'steel', 'steel_dark', 'gold', 'bronze', 'silver', 'gem_red', 'gem_blue', 'gem_green', 'gem_purple',
         'hair_brown', 'hair_blond', 'hair_black', 'hair_white', 'hair_red', 'ice', 'bone'}


# ---------------------------------------------------------------- 2D 거리 함수
def _rot(px, py, cx, cy, a):
    if not a:
        return px - cx, py - cy
    c, s = math.cos(-a), math.sin(-a)
    dx, dy = px - cx, py - cy
    return dx * c - dy * s, dx * s + dy * c


class Shape:
    """도형 하나. sdf(x,y) < 0 이면 안쪽. th = 두께(법선이 얼마나 둥근지, 작을수록 둥글게 꺾임)
       flat = 0~1 (1이면 평평한 판 — 천·망토), mat = 재질 램프, z = 그리는 순서, part = 파츠 묶음 id
       emit = 발광, tone = 기본 명도 보정(-2~+2), clip = 다른 도형 안에서만 보이기 (함수)"""
    def __init__(self, mat, z=0, th=None, flat=0.0, emit=False, tone=0, part=None, gloss=None, clip=None, noline=False):
        self.mat, self.z, self.th, self.flat, self.emit, self.tone = mat, z, th, flat, emit, tone
        self.part = part
        self.gloss = (mat in GLOSS) if gloss is None else gloss
        self.clip = clip
        self.noline = noline

    def bbox(self):
        raise NotImplementedError

    def sdf(self, x, y):
        raise NotImplementedError


class Circle(Shape):
    def __init__(self, cx, cy, r, mat, **k):
        super().__init__(mat, **k); self.cx, self.cy, self.r = cx, cy, r
        if self.th is None: self.th = r

    def bbox(self):
        return self.cx - self.r, self.cy - self.r, self.cx + self.r, self.cy + self.r

    def sdf(self, x, y):
        return math.hypot(x - self.cx, y - self.cy) - self.r


class Ellipse(Shape):
    def __init__(self, cx, cy, rx, ry, mat, rot=0.0, **k):
        super().__init__(mat, **k); self.cx, self.cy, self.rx, self.ry, self.rot = cx, cy, rx, ry, rot
        if self.th is None: self.th = min(rx, ry)

    def bbox(self):
        r = max(self.rx, self.ry)
        return self.cx - r, self.cy - r, self.cx + r, self.cy + r

    def sdf(self, x, y):
        dx, dy = _rot(x, y, self.cx, self.cy, self.rot)
        k = math.hypot(dx / self.rx, dy / self.ry)
        return (k - 1) * min(self.rx, self.ry)


class Capsule(Shape):
    """선분 a→b, 반지름 ra→rb (가늘어지는 팔다리 · 무기 자루)"""
    def __init__(self, ax, ay, bx, by, ra, rb, mat, **k):
        super().__init__(mat, **k); self.a, self.b, self.ra, self.rb = (ax, ay), (bx, by), ra, rb
        if self.th is None: self.th = max(ra, rb)

    def bbox(self):
        r = max(self.ra, self.rb)
        return min(self.a[0], self.b[0]) - r, min(self.a[1], self.b[1]) - r, max(self.a[0], self.b[0]) + r, max(self.a[1], self.b[1]) + r

    def sdf(self, x, y):
        ax, ay = self.a; bx, by = self.b
        pax, pay, bax, bay = x - ax, y - ay, bx - ax, by - ay
        dd = bax * bax + bay * bay
        h = 0 if dd == 0 else max(0.0, min(1.0, (pax * bax + pay * bay) / dd))
        return math.hypot(pax - bax * h, pay - bay * h) - (self.ra + (self.rb - self.ra) * h)


class Box(Shape):
    """가운데 (cx,cy), 반폭 hw · 반높이 hh, 회전 rot(라디안), 모서리 둥글기 rr"""
    def __init__(self, cx, cy, hw, hh, mat, rot=0.0, rr=0.0, **k):
        super().__init__(mat, **k); self.cx, self.cy, self.hw, self.hh, self.rot, self.rr = cx, cy, hw, hh, rot, rr
        if self.th is None: self.th = min(hw, hh)

    def bbox(self):
        r = math.hypot(self.hw, self.hh)
        return self.cx - r, self.cy - r, self.cx + r, self.cy + r

    def sdf(self, x, y):
        dx, dy = _rot(x, y, self.cx, self.cy, self.rot)
        qx, qy = abs(dx) - self.hw + self.rr, abs(dy) - self.hh + self.rr
        return math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - self.rr


class Poly(Shape):
    """다각형 (점 목록, 오목해도 됨)"""
    def __init__(self, pts, mat, **k):
        super().__init__(mat, **k); self.pts = [tuple(p) for p in pts]
        if self.th is None:
            xs = [p[0] for p in self.pts]; ys = [p[1] for p in self.pts]
            self.th = max(2.0, min(max(xs) - min(xs), max(ys) - min(ys)) / 2)

    def bbox(self):
        xs = [p[0] for p in self.pts]; ys = [p[1] for p in self.pts]
        return min(xs), min(ys), max(xs), max(ys)

    def sdf(self, x, y):
        pts = self.pts; n = len(pts)
        d = float('inf'); inside = False
        j = n - 1
        for i in range(n):
            ax, ay = pts[j]; bx, by = pts[i]
            ex, ey = bx - ax, by - ay
            wx, wy = x - ax, y - ay
            ee = ex * ex + ey * ey
            h = 0 if ee == 0 else max(0.0, min(1.0, (wx * ex + wy * ey) / ee))
            d = min(d, math.hypot(wx - ex * h, wy - ey * h))
            if (ay > y) != (by > y):
                xi = ax + (y - ay) * (bx - ax) / (by - ay)
                if x < xi:
                    inside = not inside
            j = i
        return -d if inside else d


class Union(Shape):
    """여러 도형을 한 덩어리로 (법선이 이어져 보이게) — 예: 망토, 머리카락 뭉치"""
    def __init__(self, shapes, mat, smooth=2.0, **k):
        super().__init__(mat, **k); self.shapes = shapes; self.k = smooth
        if self.th is None: self.th = max(s.th for s in shapes)

    def bbox(self):
        bs = [s.bbox() for s in self.shapes]
        return min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs)

    def sdf(self, x, y):
        k = self.k
        d = None
        for s in self.shapes:
            e = s.sdf(x, y)
            if d is None: d = e
            elif k <= 0: d = min(d, e)
            else:
                h = max(k - abs(d - e), 0) / k
                d = min(d, e) - h * h * k * 0.25
        return d


class Cut(Shape):
    """a에서 b를 뺀 모양 (투구 눈구멍 · 활 안쪽 등)"""
    def __init__(self, a, b, mat=None, **k):
        super().__init__(mat or a.mat, **k); self.a, self.b = a, b
        if self.th is None: self.th = a.th

    def bbox(self):
        return self.a.bbox()

    def sdf(self, x, y):
        return max(self.a.sdf(x, y), -self.b.sdf(x, y))


# ---------------------------------------------------------------- 캔버스
class Canvas:
    def __init__(self, w=128, h=128):
        self.w, self.h = w, h
        self.shapes = []
        self.decals = []   # (x, y, color 또는 (mat, tone), z) — 얼굴 눈 같은 직접 찍는 점

    def add(self, s):
        self.shapes.append(s); return s

    def dot(self, x, y, c, z=999):
        """직접 찍는 점 (눈·반짝임). c = (mat, tone) 또는 RGB"""
        self.decals.append((int(round(x)), int(round(y)), c, z))

    # ------------------------------------------------------------ 칠하기
    def render(self, outline=True, shadows=True, inner=True):
        W, H = self.w, self.h
        zbuf = [[-1e9] * W for _ in range(H)]
        sid = [[-1] * W for _ in range(H)]
        order = sorted(range(len(self.shapes)), key=lambda i: self.shapes[i].z)
        # 1) 가장 위에 보이는 도형 고르기
        for i in order:
            s = self.shapes[i]
            x0, y0, x1, y1 = s.bbox()
            for y in range(max(0, int(y0) - 1), min(H, int(math.ceil(y1)) + 2)):
                for x in range(max(0, int(x0) - 1), min(W, int(math.ceil(x1)) + 2)):
                    if s.z < zbuf[y][x]:
                        continue
                    if s.sdf(x, y) < 0 and (s.clip is None or s.clip(x, y)):
                        zbuf[y][x] = s.z; sid[y][x] = i
        # 2) 명암 (도형별 법선)
        tone = [[None] * W for _ in range(H)]
        for y in range(H):
            for x in range(W):
                i = sid[y][x]
                if i < 0:
                    continue
                s = self.shapes[i]
                tone[y][x] = self._shade(s, x, y)
        part = lambda i: (self.shapes[i].part if self.shapes[i].part is not None else ('#', i))
        # 3) 드롭 섀도: 빛 쪽(왼쪽 위)에 더 위 파츠가 있으면 한 단계 어둡게
        if shadows:
            out = [row[:] for row in tone]
            for y in range(H):
                for x in range(W):
                    i = sid[y][x]
                    if i < 0 or self.shapes[i].emit:
                        continue
                    for ox, oy in ((-1, -1), (-1, -2), (-2, -1)):
                        xx, yy = x + ox, y + oy
                        if 0 <= xx < W and 0 <= yy < H:
                            j = sid[yy][xx]
                            if j >= 0 and part(j) != part(i) and self.shapes[j].z > self.shapes[i].z and not self.shapes[j].emit:
                                out[y][x] = max(1, tone[y][x] - 1); break
            tone = out
        # 4) 파츠 경계 안쪽 선: 위 파츠의 가장자리
        if inner:
            out = [row[:] for row in tone]
            for y in range(H):
                for x in range(W):
                    i = sid[y][x]
                    if i < 0 or self.shapes[i].noline:
                        continue
                    s = self.shapes[i]
                    for ox, oy in ((1, 0), (0, 1), (-1, 0), (0, -1)):
                        xx, yy = x + ox, y + oy
                        if 0 <= xx < W and 0 <= yy < H:
                            j = sid[yy][xx]
                            if j >= 0 and part(j) != part(i) and self.shapes[j].z < s.z:
                                lit = (ox, oy) in ((-1, 0), (0, -1))
                                if s.emit:
                                    out[y][x] = 3 if lit else 2
                                else:
                                    out[y][x] = min(tone[y][x], 2 if lit else 1)
                                break
            tone = out
        # 5) 색 입히기
        img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        px = img.load()
        for y in range(H):
            for x in range(W):
                i = sid[y][x]
                if i >= 0:
                    px[x, y] = RAMPS[self.shapes[i].mat][tone[y][x]] + (255,)
        # 6) 바깥 외곽선 (색 있는 선택적 외곽선)
        if outline:
            add = {}
            for y in range(H):
                for x in range(W):
                    if sid[y][x] >= 0:
                        continue
                    best = None
                    for ox, oy, lit in ((1, 0, True), (0, 1, True), (-1, 0, False), (0, -1, False)):
                        xx, yy = x + ox, y + oy
                        if 0 <= xx < W and 0 <= yy < H and sid[yy][xx] >= 0:
                            j = sid[yy][xx]
                            s = self.shapes[j]
                            # 빛 쪽(이 점의 오른쪽·아래에 그림 = 그림의 왼쪽·위 가장자리)은 램프 1, 그늘 쪽은 램프 0
                            c = RAMPS[s.mat][2] if s.emit else (RAMPS[s.mat][1] if lit else _ink(RAMPS[s.mat][0]))
                            if best is None or (not lit and best[1]):
                                best = (c, lit)
                    if best:
                        add[(x, y)] = best[0]
            # 고립 점 정리: 대각선으로만 붙은 외곽선 모서리 하나짜리는 그대로 둠, 아무것도 안 닿는 점은 생기지 않음
            for (x, y), c in add.items():
                px[x, y] = c + (255,)
        # 7) 직접 찍는 점
        for x, y, c, z in self.decals:
            if 0 <= x < W and 0 <= y < H:
                if isinstance(c[0], str):
                    c = RAMPS[c[0]][c[1]]
                px[x, y] = tuple(c[:3]) + (255,)
        return img

    def _shade(self, s, x, y):
        e = 0.6
        d = s.sdf(x, y)
        gx = s.sdf(x + e, y) - s.sdf(x - e, y)
        gy = s.sdf(x, y + e) - s.sdf(x, y - e)
        gl = math.hypot(gx, gy) or 1.0
        gx, gy = gx / gl, gy / gl
        depth = max(0.0, -d)
        t = max(0.8, s.th)
        hz = min(1.0, depth / t)
        hz = math.sqrt(max(0.0, 1 - (1 - hz) ** 2))        # 둥근 단면
        hz = hz + (1 - hz) * s.flat                          # 평평한 판이면 앞을 봄
        nx, ny, nz = gx * (1 - hz), gy * (1 - hz), hz + 0.15
        nl = math.sqrt(nx * nx + ny * ny + nz * nz)
        v = (nx * L[0] + ny * L[1] + nz * L[2]) / nl          # -1 ~ 1
        if s.emit:
            t3 = 5 if v > 0.72 else 4 if v > 0.25 else 3
            return max(3, min(5, t3 + s.tone))
        if v > 0.86 and s.gloss:
            t4 = 5
        elif v > 0.62:
            t4 = 4
        elif v > 0.22:
            t4 = 3
        elif v > -0.25:
            t4 = 2
        else:
            t4 = 1
        return max(1, min(5, t4 + s.tone))


def _ink(c):
    """램프 0 색을 공통 잉크 쪽으로 조금 끌어당김 (어두운 배경에서도 실루엣이 서게)"""
    return tuple(round(a * 0.65 + b * 0.35) for a, b in zip(c, INK))


# ---------------------------------------------------------------- 시트 · 미리보기
def sheet(frames, cols=4):
    """frames: [[img,...] per row] → 한 장 (가로 프레임 · 세로 동작)"""
    rows = len(frames)
    w, h = frames[0][0].size
    out = Image.new('RGBA', (w * cols, h * rows), (0, 0, 0, 0))
    for r, row in enumerate(frames):
        for c, im in enumerate(row):
            out.paste(im, (c * w, r * h))
    return out


def preview(img, scale=3, bg=(38, 34, 48)):
    """확인용: 배경 깔고 정수배 확대"""
    b = Image.new('RGBA', img.size, bg + (255,))
    b.alpha_composite(img)
    return b.resize((img.width * scale, img.height * scale), Image.NEAREST)
