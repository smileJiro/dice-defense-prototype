"""ooze.py — 부패의 어미 · 작은 점액 스프라이트 + 소환 보드 점액 흔적 그림 (exp/ooze-mother)

pixelfx 리그는 사람·짐승 골격이라, 점액 덩어리(blob)는 같은 칠하기 규칙으로 여기서 직접 굽는다.
  - 몸 = 바닥이 납작한 타원 돔. 프레임마다 눌림·늘어남(squash/stretch)으로 동작을 만든다
  - 명암 = 구의 법선 · 빛은 왼쪽 위 앞 → 재질 4단 톤 (docs/art/pixel-style.md 2장)
  - 바깥 외곽선 = 잉크 #1a1424 1px · 반사 하이라이트 1px 흰색
  - 몸 안에 삼킨 투구·검·해골이 한 톤 어둡게 비침 (보스만) · 노란 눈 두 개가 표면을 떠다님
  - 오른쪽을 본다 (적은 게임에서 좌우 반전)

만드는 것 (art/px/):
  enemies/ooze.png        256 프레임 × 4 × 4 (idle · walk · attack · skill) — 발바닥 (128, 236)
  enemies/ooze_small.png  128 프레임 × 4 × 4 — 발바닥 (58, 118)
  portraits/ooze.png · portraits/ooze_small.png  (portraits.py와 같은 규칙으로 흉상)
  ui/hz_ooze.png          보드 칸(24×24) 위에 덮는 점액 흔적
  ui/hz_glob.png          전장 → 보드로 날아가는 점액 덩어리 (11×11)

다시 만들기:  python pixel-art/pipeline/ooze.py
"""
import math, os, random
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art', 'px')
INK = (0x1a, 0x14, 0x24, 255)
WHITE = (255, 255, 255, 255)
def hx(s): s = s.lstrip('#'); return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4)) + (255,)
OOZE = [hx(c) for c in ('#c8f080', '#7cc048', '#4a8a3a', '#2a4a30')]   # 신규 재질 ooze (밝음 → 어둠)
EYE = hx('#ffe08a'); PUPIL = hx('#2a1a10')
L = (-0.55, -0.62, 0.56); _n = math.sqrt(sum(v * v for v in L)); L = tuple(v / _n for v in L)


def tone(i):
    """빛 세기 → 4단 톤 번호 (0 = 가장 밝음)"""
    return 0 if i > 0.9 else 1 if i > 0.58 else 2 if i > 0.22 else 3


def blob(img, cx, ground, a, b, opt):
    """바닥이 납작한 돔 하나를 칠함. a·b = 가로·세로 반지름, opt: lean(앞으로 쏠림) · mouth(입 벌림 0~1) · inner(속 물건) · eyes · bulge"""
    W, H = img.size; px = img.load()
    cy = ground - b * 0.92
    lean = opt.get('lean', 0.0); bulge = opt.get('bulge', 0.0)
    body = set()
    for y in range(max(0, int(cy - b - 2)), min(H, ground + 1)):
        for x in range(max(0, int(cx - a * 1.6)), min(W, int(cx + a * 1.6))):
            dy = (y + 0.5 - cy) / b
            # 위로 갈수록 앞(오른쪽)으로 쏠림 · 아래는 넓게 퍼진 웅덩이
            sx = cx + lean * a * max(0.0, -dy) * 0.5
            sm = min(1.0, max(0.0, (dy - 0.25) / 0.75)); spread = 1.0 + 0.16 * sm * sm * (3 - 2 * sm) + bulge * max(0.0, 1 - abs(dy + 0.2) * 1.6)
            dx = (x + 0.5 - sx) / (a * spread)
            if dx * dx + dy * dy <= 1.0 and y <= ground:
                body.add((x, y))
    # 칠하기
    for (x, y) in body:
        dx = (x + 0.5 - cx) / a; dy = (y + 0.5 - cy) / b
        r2 = min(0.98, dx * dx + dy * dy); nz = math.sqrt(1 - r2)
        n = (dx, dy, nz); i = n[0] * L[0] + n[1] * L[1] + n[2] * L[2]
        if y >= ground - 2: i -= 0.25                    # 바닥 닿는 곳은 어둡게
        px[x, y] = OOZE[tone(i)]
    # 속에 비치는 물건 (한 톤 어둡게)
    for (ix, iy, shape) in opt.get('inner', []):
        X0, Y0, k = int(cx + ix * a), int(cy + iy * b), 1.6       # 1.6배로 키워서 (작으면 무엇인지 안 읽힘)
        base = set(shape_pixels(shape, 0, 0))
        pts = [(x, y) for y in range(Y0 - 16, Y0 + 17) for x in range(X0 - 18, X0 + 19) if (round((x - X0) / k), round((y - Y0) / k)) in base]
        for (x, y) in pts:
            if (x, y) in body and (x + 1, y) in body and (x - 1, y) in body and (x, y - 1) in body:
                c = px[x, y]; k = OOZE.index(c) if c in OOZE else 2
                px[x, y] = OOZE[min(3, k + 2)]
    # 거품 (밝은 고리)
    for (bx, by, br) in opt.get('bubbles', []):
        X, Y = int(cx + bx * a), int(cy + by * b)
        for t in range(16):
            x = X + round(br * math.cos(t / 16 * 2 * math.pi)); y = Y + round(br * math.sin(t / 16 * 2 * math.pi))
            if (x, y) in body: px[x, y] = OOZE[0]
    # 하이라이트 (왼쪽 위)
    hxp, hyp = int(cx - a * 0.42), int(cy - b * 0.55)
    for (x, y) in [(hxp, hyp), (hxp + 1, hyp), (hxp, hyp + 1), (hxp + 2, hyp - 1), (hxp - 1, hyp + 2)]:
        if (x, y) in body: px[x, y] = WHITE
    # 입 (앞쪽 위 — 꿀렁/뱉기)
    m = opt.get('mouth', 0)
    if m > 0:
        mx, my = cx + a * (0.42 + lean * 0.25), cy - b * 0.05
        ma, mb = a * 0.26 * (0.5 + m), b * 0.2 * m
        for (x, y) in list(body):
            ddx = (x + 0.5 - mx) / ma; ddy = (y + 0.5 - my) / max(0.8, mb)
            if ddx * ddx + ddy * ddy <= 1: px[x, y] = INK if ddy > -0.3 else OOZE[3]
    # 눈
    big = opt.get('big')
    for (ex, ey) in opt.get('eyes', []):
        X, Y = int(cx + ex * a), int(cy + ey * b)
        rx, ry = (3, 4) if big else (2, 3)          # 노란 눈알 + 잉크 테 + 세로 동공 (점액 표면을 떠다님)
        for y in range(Y - ry - 1, Y + ry + 2):
            for x in range(X - rx - 1, X + rx + 2):
                d = ((x - X) / (rx + 0.6)) ** 2 + ((y - Y) / (ry + 0.6)) ** 2
                if d <= 1.0: px[x, y] = EYE if d < 0.62 else INK
        for y in range(Y - (2 if big else 1), Y + (2 if big else 2)): px[X + 1, y] = PUPIL
        px[X - 1, Y - ry + 1] = WHITE
    return body


def shape_pixels(kind, X, Y):
    """몸 안에 비치는 물건의 실루엣 (작은 점 집합)"""
    pts = []
    if kind == 'helm':      # 투구: 반원 + 얼굴 틈
        for y in range(-5, 3):
            for x in range(-6, 7):
                if x * x / 36 + (y + 1) ** 2 / 25 <= 1 and not (y in (0, 1) and -3 <= x <= 3): pts.append((X + x, Y + y))
    elif kind == 'sword':   # 비스듬한 칼
        for t in range(-9, 10): pts += [(X + t, Y + t // 2), (X + t, Y + t // 2 + 1)]
        pts += [(X - 6 + d, Y - 6 + d) for d in range(0, 5)]
    elif kind == 'skull':
        for y in range(-4, 4):
            for x in range(-4, 5):
                if x * x / 16 + y * y / 14 <= 1 and not ((x in (-2, 2)) and y in (-1, 0)): pts.append((X + x, Y + y))
    return pts


def outline(img):
    W, H = img.size; px = img.load(); edge = []
    for y in range(H):
        for x in range(W):
            if px[x, y][3] == 0 and any(0 <= x + dx < W and 0 <= y + dy < H and px[x + dx, y + dy][3] > 0 and px[x + dx, y + dy] != INK
                                        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                edge.append((x, y))
    for p in edge: px[p] = INK


def drips(img, body, ground, rnd, n):
    """옆구리에서 흘러내리는 방울"""
    px = img.load(); xs = sorted({x for (x, y) in body})
    for _ in range(n):
        x = rnd.choice(xs[2:-2]); ys = [y for (xx, y) in body if xx == x]; y0 = max(ys) - rnd.randint(4, 12)
        for k in range(rnd.randint(2, 4)):
            if (x, y0 + k) not in body and y0 + k < ground: px[x, y0 + k] = OOZE[2]


# ---- 동작 (프레임마다 a·b 배율, 위치, 앞쏠림, 입) ----
def poses():
    idle = [dict(sa=1.00, sb=1.00), dict(sa=1.04, sb=0.95), dict(sa=1.07, sb=0.92), dict(sa=1.03, sb=0.97)]
    walk = [dict(sa=1.14, sb=0.84), dict(sa=0.92, sb=1.10, hop=6), dict(sa=0.96, sb=1.04, hop=9, dx=3), dict(sa=1.16, sb=0.82, dx=5)]
    attack = [dict(sa=0.90, sb=1.16, lean=-0.3), dict(sa=0.94, sb=1.12, lean=0.6, dx=4), dict(sa=1.25, sb=0.78, lean=0.9, dx=10), dict(sa=1.08, sb=0.92, dx=4)]
    skill = [dict(sa=1.05, sb=1.02, mouth=0.2, bulge=0.05), dict(sa=1.12, sb=1.05, mouth=0.5, bulge=0.15), dict(sa=1.18, sb=1.06, mouth=0.8, bulge=0.22),
             dict(sa=0.98, sb=1.10, mouth=1.0, lean=0.5, glob=True)]
    return [idle, walk, attack, skill]


def sheet(F, foot, A, B, boss):
    rows = poses(); out = Image.new('RGBA', (F * 4, F * 4), (0, 0, 0, 0))
    for r, row in enumerate(rows):
        for c, p in enumerate(row):
            fr = Image.new('RGBA', (F, F), (0, 0, 0, 0)); rnd = random.Random(r * 10 + c)
            a, b = A * p['sa'], B * p['sb']; cx = foot[0] + p.get('dx', 0); g = foot[1] - p.get('hop', 0)
            wob = math.sin((c + r) * 1.7)
            opt = dict(lean=p.get('lean', 0) + 0.15, mouth=p.get('mouth', 0), bulge=p.get('bulge', 0), big=boss)
            if boss:
                opt['inner'] = [(-0.35 + wob * 0.03, 0.15, 'helm'), (0.05, 0.45, 'sword'), (-0.1 + wob * 0.04, -0.35, 'skull')]
                opt['bubbles'] = [(-0.55, 0.1, 2), (0.3 + wob * 0.05, -0.55, 1), (0.5, 0.35, 2)]
                opt['eyes'] = [(0.1 + wob * 0.04, -0.5), (0.5 + wob * 0.03, -0.4 + wob * 0.03)]
            else:
                opt['bubbles'] = [(-0.4, 0.2, 1)]
                opt['eyes'] = [(0.28 + wob * 0.05, -0.35)]
            body = blob(fr, cx, g, a, b, opt)
            drips(fr, body, g, rnd, 3 if boss else 1)
            if p.get('glob'):   # 뱉는 순간: 입 앞에 떨어져 나가는 덩어리
                gx, gy = int(cx + a * 1.05), int(g - b * 1.25)
                blob(fr, gx, gy, a * 0.18, b * 0.16, dict(eyes=[]))
            if p.get('hop'):    # 뛰어오를 때 바닥에 남은 점액 웅덩이
                pxl = fr.load()
                for x in range(int(cx - a * 0.6), int(cx + a * 0.6)): pxl[x, foot[1]] = OOZE[3]; pxl[x, foot[1] - 1] = OOZE[2]
            outline(fr)
            out.paste(fr, (c * F, r * F), fr)
    return out


def portrait(sheet_img, F):
    """portraits.py와 같은 규칙: 대기 첫 프레임, 머리 꼭대기 4px 위부터 128(보스) · 64"""
    fr = sheet_img.crop((0, 0, F, F)); a = fr.getchannel('A')
    S, cx = (64, 58) if F == 128 else (128, 128)
    top = min(y for y in range(F) for x in range(cx - 14, cx + 14) if a.getpixel((x, y)) > 0)
    y0 = max(0, top - 4); return fr.crop((cx - S // 2, y0, cx + S // 2, y0 + S))


def hazard_tile():
    """보드 칸(24×24) 위에 덮는 점액: 가운데 웅덩이 + 가장자리로 흘러내림 + 거품. 칸 문양이 가장자리로 조금 비치게 다 덮지 않음"""
    im = Image.new('RGBA', (24, 24), (0, 0, 0, 0)); px = im.load(); body = set()
    for y in range(24):
        for x in range(24):
            dx, dy = (x + 0.5 - 12) / 9.5, (y + 0.5 - 11) / 8.5
            wav = 0.08 * math.sin(x * 1.3) + 0.06 * math.cos(y * 1.7)
            if dx * dx + dy * dy <= 1 + wav: body.add((x, y))
    for (x, y0, n) in [(6, 18, 4), (15, 18, 5), (19, 15, 4), (10, 19, 3)]:   # 흘러내림
        for k in range(n):
            if y0 + k < 23: body.add((x, y0 + k)); body.add((x + 1, y0 + k - 1))
    for (x, y) in body:
        dx, dy = (x + 0.5 - 12) / 9.5, (y + 0.5 - 11) / 8.5
        nz = math.sqrt(max(0.02, 1 - min(0.98, dx * dx + dy * dy)))
        px[x, y] = OOZE[tone(dx * L[0] + dy * L[1] + nz * L[2] - 0.05)]
    for (x, y) in [(7, 6), (8, 6), (7, 7)]: px[x, y] = WHITE
    for (bx, by) in [(15, 9), (9, 13)]:
        for (x, y) in [(bx, by - 1), (bx - 1, by), (bx + 1, by), (bx, by + 1)]: px[x, y] = OOZE[0]
    outline(im); return im


def glob_sprite():
    im = Image.new('RGBA', (11, 11), (0, 0, 0, 0)); px = im.load()
    for y in range(11):
        for x in range(11):
            dx, dy = (x + 0.5 - 5.5) / 4.3, (y + 0.5 - 5.5) / 4.0
            if dx * dx + dy * dy <= 1:
                nz = math.sqrt(max(0.02, 1 - dx * dx - dy * dy)); px[x, y] = OOZE[tone(dx * L[0] + dy * L[1] + nz * L[2])]
    px[3, 3] = WHITE; px[4, 3] = WHITE
    outline(im); return im


if __name__ == '__main__':
    for d in ('enemies', 'portraits', 'ui'): os.makedirs(os.path.join(ROOT, d), exist_ok=True)
    big = sheet(256, (130, 236), 44, 34, True);   big.save(os.path.join(ROOT, 'enemies', 'ooze.png'))
    small = sheet(128, (58, 118), 17, 13, False); small.save(os.path.join(ROOT, 'enemies', 'ooze_small.png'))
    portrait(big, 256).save(os.path.join(ROOT, 'portraits', 'ooze.png'))
    portrait(small, 128).save(os.path.join(ROOT, 'portraits', 'ooze_small.png'))
    hazard_tile().save(os.path.join(ROOT, 'ui', 'hz_ooze.png'))
    glob_sprite().save(os.path.join(ROOT, 'ui', 'hz_glob.png'))
    print('ok')
