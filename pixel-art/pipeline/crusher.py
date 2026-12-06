"""crusher.py — 대지 분쇄자 스프라이트 + 소환 보드 균열·구멍 흔적 + 보스 주사위 그림 (exp/earth-crusher)

대지 분쇄자 = 골렘의 윗세대, 용암이 흐르는 바위 거인 (docs/drafts/monsters-bosses.md 4.3 · 7장)
  - 몸은 돌 골렘 시트(art/px/enemies/golem.png)의 자세를 그대로 쓰고 재질만 바꿈:
      잿빛 돌 4단 → 검붉은 현무암 4단 · 푸른 룬 → 용암 줄기 · 이끼 → 달아오른 불씨 껍질
  - 어깨 불씨 위에 뾰족한 바위 돌기 (골렘과 실루엣을 다르게)
  - 같은 잉크 외곽선 #1a1424 · 빛은 왼쪽 위 (골렘 시트가 이미 따름)

만드는 것 (art/px/):
  enemies/crusher.png     256 프레임 × 4 × 4 (idle · walk · attack · skill) — 골렘과 같은 발바닥
  portraits/crusher.png   흉상 128
  ui/hz_crack.png         보드 칸(24×24) 위 균열 — 칸 문양이 비치게 금만 그음
  ui/hz_hole.png          보드 칸(24×24)을 덮는 구멍 — 노드가 없어진 자리
  ui/die_red.png          보스 주사위 눈 1~6 (14×14 × 6 가로로)

다시 만들기:  python pixel-art/pipeline/crusher.py
"""
import os
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art', 'px')
def hx(s): s = s.lstrip('#'); return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4)) + (255,)
INK = hx('#1a1424')
BASALT = [hx(c) for c in ('#9a8478', '#6a5458', '#45343e', '#2a2030')]   # 현무암 (밝음 → 어둠)
LAVA = [hx(c) for c in ('#fff2b0', '#ffd060', '#ff8a2a', '#d8401c')]     # 용암 (밝음 → 어둠)
EMBER = [hx(c) for c in ('#ff9a3a', '#c8501c', '#7a2a1c', '#3c1820')]    # 불씨 껍질
RED = [hx(c) for c in ('#ff8a6a', '#d83a32', '#8a2228')]                # 보스 주사위
MAP = {  # 골렘 색 → 분쇄자 색
    '#bcb8c8': BASALT[0], '#8c889c': BASALT[1], '#5e5a70': BASALT[2], '#3a3848': BASALT[3],
    '#ffffff': LAVA[0], '#c8f4ff': LAVA[1], '#bff4ff': LAVA[1], '#6fd0ff': LAVA[2], '#3a8ae0': LAVA[3],
    '#76aa64': EMBER[0], '#46794a': EMBER[1], '#2a5238': EMBER[2], '#183226': EMBER[3],
}
def key(p): return '#%02x%02x%02x' % p[:3]


def body_sheet():
    src = Image.open(os.path.join(ROOT, 'enemies', 'golem.png')).convert('RGBA')
    out = Image.new('RGBA', src.size, (0, 0, 0, 0)); sp, op = src.load(), out.load(); W, H = src.size
    for y in range(H):
        for x in range(W):
            p = sp[x, y]
            if p[3] == 0: continue
            op[x, y] = MAP.get(key(p), p)
    # 어깨 돌기: 불씨 껍질 덩어리마다 그 꼭대기 위로 바위 뿔 (프레임마다 같은 규칙이라 자세를 따라감)
    F = 256
    for fy in range(0, H, F):
        for fx in range(0, W, F):
            ember = [(x, y) for y in range(fy, fy + F) for x in range(fx, fx + F) if sp[x, y][3] and key(sp[x, y]) in ('#76aa64', '#46794a')]
            seen = set()
            for (x, y) in sorted(ember, key=lambda q: q[1]):
                if any(abs(x - a) < 7 and abs(y - b) < 7 for (a, b) in seen): continue
                seen.add((x, y)); spike(op, x, y - 1)
    return out


def spike(px, x, y):
    """위로 솟은 바위 뿔 (높이 5) — 왼쪽 밝게, 오른쪽 어둡게, 잉크 외곽"""
    for k in range(5):
        half = max(0, 2 - k // 2)
        for dx in range(-half, half + 1):
            px[x + dx, y - k] = BASALT[1] if dx < 0 else BASALT[2]
        px[x - half - 1, y - k] = INK; px[x + half + 1, y - k] = INK
    px[x, y - 5] = INK; px[x - 1, y - 2] = BASALT[0]


def portrait(sheet_img, F=256):
    fr = sheet_img.crop((0, 0, F, F)); a = fr.getchannel('A'); S, cx = 128, 128
    top = min(y for y in range(F) for x in range(cx - 14, cx + 14) if a.getpixel((x, y)) > 0)
    y0 = max(0, top - 4); return fr.crop((cx - S // 2, y0, cx + S // 2, y0 + S))


def crack_tile():
    """칸 가운데에서 갈라져 나가는 금 — 잉크 선 + 속에 용암 1px. 칸 문양이 비치게 금만"""
    im = Image.new('RGBA', (24, 24), (0, 0, 0, 0)); px = im.load(); core = []
    paths = [  # 가운데(12,12)에서 칸 가장자리까지 꺾이며 뻗는 금 (꼭짓점 목록)
        [(12, 12), (15, 10), (17, 10), (20, 6), (22, 5)],
        [(12, 12), (9, 10), (7, 7), (4, 6), (1, 3)],
        [(12, 12), (11, 15), (13, 18), (12, 22)],
        [(12, 12), (16, 14), (19, 17), (22, 18)],
        [(12, 12), (8, 14), (4, 15), (1, 18)],
        [(17, 10), (17, 6), (15, 2)], [(11, 15), (8, 19)]]
    for pts in paths:
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            n = max(abs(x1 - x0), abs(y1 - y0))
            for k in range(n + 1):
                core.append((round(x0 + (x1 - x0) * k / n), round(y0 + (y1 - y0) * k / n)))
    for (x, y) in core:
        for (ax, ay) in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= ax < 24 and 0 <= ay < 24: px[ax, ay] = INK
    for (x, y) in core:
        d = abs(x - 12) + abs(y - 12)
        px[x, y] = LAVA[0] if d < 2 else LAVA[1] if d < 5 else LAVA[2] if d < 10 else LAVA[3]
    return im


def hole_tile():
    """노드가 사라진 구덩이: 돌 테두리 + 안쪽은 어둠으로 꺼짐 + 바닥에 불씨 두 점"""
    im = Image.new('RGBA', (24, 24), (0, 0, 0, 0)); px = im.load()
    for y in range(24):
        for x in range(24):
            dx, dy = (x + 0.5 - 12) / 11.5, (y + 0.5 - 12.5) / 10.5; d = dx * dx + dy * dy
            if d > 1: continue
            if d > 0.62:  # 테두리 돌 (왼쪽 위 밝게)
                lit = -dx - dy
                px[x, y] = BASALT[0] if lit > 0.9 else BASALT[1] if lit > 0.1 else BASALT[2] if lit > -0.8 else BASALT[3]
            else:         # 구덩이 속 (위쪽 벽은 그림자, 아래로 갈수록 깊음)
                px[x, y] = BASALT[3] if dy < -0.35 else INK
    for (x, y) in ((10, 15), (14, 16), (11, 16)): px[x, y] = LAVA[3]
    px[10, 15] = LAVA[2]
    for (x, y) in ((5, 6), (18, 5), (20, 14), (3, 15)): px[x, y] = INK   # 테두리 금
    for y in range(24):   # 바깥 잉크 외곽선
        for x in range(24):
            if px[x, y][3] == 0 and any(0 <= x + a < 24 and 0 <= y + b < 24 and px[x + a, y + b][3] and px[x + a, y + b] != INK for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                px[x, y] = INK
    return im


PIPS = {1: [(1, 1)], 2: [(0, 0), (2, 2)], 3: [(0, 0), (1, 1), (2, 2)], 4: [(0, 0), (2, 0), (0, 2), (2, 2)],
        5: [(0, 0), (2, 0), (1, 1), (0, 2), (2, 2)], 6: [(0, 0), (0, 1), (0, 2), (2, 0), (2, 1), (2, 2)]}
def die_strip():
    S = 14; im = Image.new('RGBA', (S * 6, S), (0, 0, 0, 0)); px = im.load()
    for n in range(1, 7):
        ox = (n - 1) * S
        for y in range(S):
            for x in range(S):
                corner = (x in (0, S - 1) and y in (0, 1, S - 2, S - 1)) or (y in (0, S - 1) and x in (1, S - 2))
                if corner: continue
                edge = x in (0, S - 1) or y in (0, S - 1) or (x in (1, S - 2) and y in (1, S - 2))
                px[ox + x, y] = INK if edge else RED[0] if (x <= 2 or y <= 2) and x + y < 12 else RED[2] if (x >= S - 3 or y >= S - 3) else RED[1]
        for (a, b) in PIPS[n]:
            x, y = 3 + a * 3, 3 + b * 3
            for (u, v) in ((0, 0), (1, 0), (0, 1), (1, 1)): px[ox + x + u, y + v] = (255, 244, 230, 255)
    return im


if __name__ == '__main__':
    for d in ('enemies', 'portraits', 'ui'): os.makedirs(os.path.join(ROOT, d), exist_ok=True)
    big = body_sheet(); big.save(os.path.join(ROOT, 'enemies', 'crusher.png'))
    portrait(big).save(os.path.join(ROOT, 'portraits', 'crusher.png'))
    crack_tile().save(os.path.join(ROOT, 'ui', 'hz_crack.png'))
    hole_tile().save(os.path.join(ROOT, 'ui', 'hz_hole.png'))
    die_strip().save(os.path.join(ROOT, 'ui', 'die_red.png'))
    print('ok')
