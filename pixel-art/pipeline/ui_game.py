"""ui_game.py — 게임다운 UI 그림 (나무 틀 · 돌 타일 · 큰 버튼 · 주사위 눈 · 리본 · 던전 바닥)

  python ui_game.py      → art/px/ui/<이름>.png  +  slices.json에 합침  +  out/ui_game_preview.png
  (기본 틀은 ui.py — 이 파일은 그 위에 '게임 화면' 느낌을 내는 그림만 더함)

규칙
 · 팔레트 램프만 (wood · stone · ui_gold · ui_ink · 직군 램프 · silver · steel_dark)
 · 빛은 왼쪽 위. 9-slice로 늘어나는 가장자리에는 점 무늬를 넣지 않음 (늘면 줄이 되므로) — 무늬는 모서리 조각 안에만
 · 가운데는 단색 (fill로 늘려도 깨지지 않음)
"""
import json
import os
from PIL import Image
from palette import RAMPS
from ui import new, to_img, box, put, nine, OUT, HERE

K = RAMPS['ui_ink']
G = RAMPS['ui_gold']
WD = RAMPS['wood']
ST = RAMPS['stone']
SV = RAMPS['silver']
SD = RAMPS['steel_dark']
FR = {}


def add(name, g, sl, note=''):
    FR[name] = (g, sl, note)


# ------------------------------------------------------------------ 나무 틀 (보드 · 주사위 독)
def wood_frame(W=32, H=32, B=8, inner=K[1], trim=G):
    """두꺼운 나무 테두리 B px + 금 꺾쇠 모서리 + 안쪽 홈. 가운데 = inner 단색"""
    g = new(W, H)
    for y in range(H):
        for x in range(W):
            d = min(x, y, W - 1 - x, H - 1 - y)
            tl = (x <= y and x < W - 1 - y) or (y < x and y < H - 1 - x)   # 왼쪽·위 가장자리 쪽
            if d == 0:
                c = K[0]
            elif d == 1:
                c = WD[4] if tl else WD[2]           # 바깥 베벨
            elif d < B - 2:
                # 나뭇결: 가장자리 방향을 따라가는 줄 (늘어나도 줄은 그대로 줄)
                horiz = min(y, H - 1 - y) < min(x, W - 1 - x)
                k = (d * 3) % 5
                c = [WD[3], WD[3], WD[2], WD[3], WD[2]][k] if True else WD[3]
            elif d == B - 2:
                c = WD[1] if tl else WD[4]           # 안쪽 베벨 (들어간 느낌: 위·왼 어둡게)
            elif d == B - 1:
                c = K[0]
            else:
                c = inner
            g[y][x] = c
    # 깎은 바깥 모서리
    for cx, cy in ((0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1)):
        g[cy][cx] = None
    # 금 꺾쇠 (모서리 조각 안 — 늘어나지 않음)
    for ox, oy, sx, sy in ((1, 1, 1, 1), (W - 2, 1, -1, 1), (1, H - 2, 1, -1), (W - 2, H - 2, -1, -1)):
        L = B - 1
        for i in range(L):
            for t in range(2):
                put(g, ox + sx * i, oy + sy * t, trim[3] if t == 0 else trim[2])
                put(g, ox + sx * t, oy + sy * i, trim[3] if t == 0 else trim[2])
        # 꺾쇠 끝 잉크
        put(g, ox + sx * L, oy, K[0]); put(g, ox + sx * L, oy + sy, K[0])
        put(g, ox, oy + sy * L, K[0]); put(g, ox + sx, oy + sy * L, K[0])
        put(g, ox, oy, trim[4]); put(g, ox + sx, oy + sy, trim[4])
        # 리벳
        rx, ry = ox + sx * 3, oy + sy * 3
        put(g, rx, ry, trim[4]); put(g, rx + sx, ry, trim[2]); put(g, rx, ry + sy, trim[2]); put(g, rx + sx, ry + sy, trim[1])
    return g


add('frame_wood', wood_frame(), (10, 10, 10, 10), '나무 틀 + 금 꺾쇠 (보드 · 주사위 독)')
add('frame_wood_s', wood_frame(20, 20, 6), (7, 7, 7, 7), '작은 나무 틀 (트레이 · 대기석)')


# ------------------------------------------------------------------ 돌 타일 (보드 칸)
def tile(face, rim=None, lit=False, dim=False, W=24, H=24):
    """깎은 돌 타일: 잉크 외곽 · 2px 볼록 베벨 · 1px 홈 · 가운데 face 단색.
    rim: 홈 안쪽 1px 색 (직군 · 강조) · lit: 밝은 돌 · dim: 쓴 칸(어둡고 금 간 느낌)"""
    S = ST if not dim else [ST[0], ST[0], ST[1], ST[1], ST[2], ST[2]]
    hi, mid, lo = (S[5], S[4], S[2]) if lit else (S[4], S[3], S[1])
    g = box(W, H, [(K[0], K[0]), (hi, lo), (mid, lo), (lo, mid)], face, r=2)
    if rim:
        for y in range(4, H - 4):
            for x in range(4, W - 4):
                if x in (4, W - 5) or y in (4, H - 5):
                    g[y][x] = rim
    # 모서리 조각 안 작은 흠집 (늘어나지 않는 곳)
    put(g, 3, 2, S[5] if not dim else S[3])
    put(g, W - 3, H - 4, K[0])
    if dim:
        # 금: 왼쪽 위 모서리에서 짧게
        for i, (x, y) in enumerate(((4, 5), (5, 5), (5, 4))):
            put(g, x, y, K[0])
    return g


FACE = ST[2]
add('tile', tile(FACE), (6, 6, 6, 6), '돌 타일 (보드 칸)')
TYPES = {'war': 'cloth_red', 'mage': 'cloth_violet', 'arch': 'cloth_green', 'cler': 'holy'}
for k, mat in TYPES.items():
    Rm = RAMPS[mat]
    add('tile_' + k, tile(FACE, rim=Rm[2]), (6, 6, 6, 6), '돌 타일 · 직군 홈 (' + k + ')')
    add('tile_' + k + '_on', tile(ST[3], rim=Rm[3], lit=True), (6, 6, 6, 6), '밝힌 돌 타일 (' + k + ' — 커서 줄)')
add('tile_cross', tile(G[3], rim=G[5], lit=True), (6, 6, 6, 6), '고른 칸 (금빛)')
add('tile_spent', tile(ST[1], dim=True), (6, 6, 6, 6), '쓴 칸 (어둡게)')


# ------------------------------------------------------------------ 큰 버튼 (주사위 굴리기 · 강화)
def plaque(face, hi, lo, lip, W=24, H=28, LIP=4, pressed=False, rivet=G):
    """두꺼운 판 버튼: 잉크 외곽 · 2px 베벨 · 아래 두께 LIP (누르면 내려감) · 위 모서리 리벳"""
    if pressed:
        g = box(W, H, [(K[0], K[0]), (lo, hi), (face, face)], face, r=3, top=LIP - 1, lip=1, lipc=lip)
        top = LIP - 1
    else:
        g = box(W, H, [(K[0], K[0]), (hi, lo), (hi, face)], face, r=3, lip=LIP, lipc=lip)
        top = 0
        # 두께 아래쪽 한 줄 더 어둡게
        for x in range(2, W - 2):
            if g[H - 2][x] == lip:
                g[H - 2][x] = K[0] if x in (2, W - 3) else lip
    for rx in (4, W - 5):
        ry = top + 4
        put(g, rx, ry, rivet[4]); put(g, rx + 1, ry, rivet[2]); put(g, rx, ry + 1, rivet[2]); put(g, rx + 1, ry + 1, rivet[1])
    return g


def plaque_set(name, R, note, rivet=G):
    face, hi, lo, lip = R[3], R[4], R[2], R[1]
    add(name, plaque(face, hi, lo, lip, rivet=rivet), (8, 8, 12, 8), note)
    add(name + '_h', plaque(R[4], R[5], R[3], lip, rivet=rivet), (8, 8, 12, 8), note + ' (마우스)')
    add(name + '_p', plaque(R[2], R[3], R[1], lip, pressed=True, rivet=rivet), (8, 8, 12, 8), note + ' (눌림)')
    DS = ST
    add(name + '_d', plaque(DS[1], DS[2], DS[0], K[0], rivet=SD), (8, 8, 12, 8), note + ' (잠김)')


plaque_set('plq_ivory', [SV[0], SV[2], SV[3], SV[4], SV[5], RAMPS['cloth_white'][5]], '판 버튼 · 흰 (행 주사위)')
plaque_set('plq_dark', [SD[0], SD[1], SD[2], SD[3], SD[4], SD[5]], '판 버튼 · 검정 (열 주사위)', rivet=SV)
plaque_set('plq_gold', G, '판 버튼 · 금 (강화)')
plaque_set('plq_red', RAMPS['ui_red'], '판 버튼 · 빨강 (전투)')


# ------------------------------------------------------------------ 주사위 눈 (보드 머리글)
PIPS = {1: [(1, 1)], 2: [(0, 0), (2, 2)], 3: [(0, 0), (1, 1), (2, 2)], 4: [(0, 0), (2, 0), (0, 2), (2, 2)],
        5: [(0, 0), (2, 0), (1, 1), (0, 2), (2, 2)], 6: [(0, 0), (2, 0), (0, 1), (2, 1), (0, 2), (2, 2)]}


def die(n, white=True, lit=False):
    W = H = 15
    if white:
        face, hi, lo, lip, pip = (SV[5], RAMPS['cloth_white'][5], SV[3], SV[2], K[0])
        if lit:
            face, hi, lo = G[5], RAMPS['cloth_white'][5], G[4]
    else:
        face, hi, lo, lip, pip = (SD[2], SD[3], SD[1], SD[0], SV[5])
        if lit:
            face, hi, lo, pip = SD[3], SD[4], SD[2], G[4]
    g = box(W, H, [(K[0], K[0]), (hi, lo)], face, r=3, lip=2, lipc=lip)
    for px, py in PIPS[n]:
        x0, y0 = 3 + px * 3, 2 + py * 3
        for dx in (0, 1):
            for dy in (0, 1):
                put(g, x0 + dx, y0 + dy, pip)
        if n == 1:   # 1은 큰 빨간 점
            for dx in (-1, 0, 1, 2):
                for dy in (-1, 0, 1, 2):
                    if abs(dx - .5) + abs(dy - .5) <= 2:
                        put(g, x0 + dx, y0 + dy, RAMPS['gem_red'][3] if white else RAMPS['gem_red'][4])
    return g


for n in range(1, 7):
    add('die_w%d' % n, die(n, True), (0, 0, 0, 0), '흰 주사위 눈 %d (행)' % n)
    add('die_b%d' % n, die(n, False), (0, 0, 0, 0), '검은 주사위 눈 %d (열)' % n)
    add('die_w%d_on' % n, die(n, True, True), (0, 0, 0, 0), '흰 주사위 눈 %d (켜짐)' % n)
    add('die_b%d_on' % n, die(n, False, True), (0, 0, 0, 0), '검은 주사위 눈 %d (켜짐)' % n)


# ------------------------------------------------------------------ 리본 (제목 띠)
def ribbon(R, W=40, H=15):
    """가운데 천 띠 (금 테) + 양 끝 갈라진 꼬리 (꼬리는 slice 안 — 늘지 않음)"""
    g = new(W, H)
    T = 7          # 꼬리 폭
    for y in range(H):
        for x in range(W):
            if x < T or x >= W - T:
                # 꼬리: 띠보다 한 단 아래, 끝에 V 홈
                xx = x if x < T else W - 1 - x
                if y < 3 or y > H - 1:
                    continue
                notch = abs(y - (H + 2) // 2)
                if xx < 3 - min(notch, 3) + 0:
                    continue
                if y == 3 or y == H - 1 or xx == 3 - min(notch, 3):
                    g[y][x] = K[0]
                else:
                    g[y][x] = R[1] if y > H - 4 else R[2]
            else:
                if y > H - 3:
                    continue
                if y == 0 or y == H - 3 or x == T or x == W - 1 - T:
                    g[y][x] = K[0]
                elif y == 1:
                    g[y][x] = G[4]
                elif y == H - 4:
                    g[y][x] = G[2]
                elif y == 2:
                    g[y][x] = R[4]
                elif y >= H - 6:
                    g[y][x] = R[2]
                else:
                    g[y][x] = R[3]
    # 꼬리가 띠 뒤로 접힌 그늘
    for x in (T - 1, W - T):
        for y in range(H - 4, H - 1):
            if g[y][x] is not None:
                g[y][x] = K[0]
    return g


add('ribbon', ribbon(RAMPS['cloth_red']), (3, 10, 5, 10), '리본 (제목 띠 · 빨강)')
add('ribbon_teal', ribbon(RAMPS['cloth_teal']), (3, 10, 5, 10), '리본 (청록)')


# ------------------------------------------------------------------ 쇠판 (HUD 값 · 작은 판)
def iron_plate(W=16, H=16):
    g = box(W, H, [(K[0], K[0]), (SD[4], SD[1]), (SD[3], SD[1])], SD[2], r=2)
    for x, y in ((3, 3), (W - 4, 3), (3, H - 4), (W - 4, H - 4)):
        put(g, x, y, SV[5]); put(g, x + 1, y + 1, K[0])
    return g


add('plate_iron', iron_plate(), (5, 5, 5, 5), '쇠판 + 네 귀 리벳 (HUD 값)')


# ------------------------------------------------------------------ 던전 바닥 (배경)
def dungeon(W=32, H=32):
    g = new(W, H)
    base, top, dark = K[1], K[2], K[0]
    for y in range(H):
        row = y // 8
        off = 8 if row % 2 else 0
        for x in range(W):
            xx = (x + off) % 16
            yy = y % 8
            if yy == 7 or xx == 15:
                c = dark
            elif yy == 0 or xx == 0:
                c = top
            else:
                c = base
            g[y][x] = c
    # 벽돌 몇 개에 흠집 (타일 안 — 반복돼도 자연스러운 정도)
    for x, y in ((5, 3), (6, 3), (21, 12), (27, 27), (11, 20), (12, 21)):
        g[y][x] = K[0]
    for x, y in ((3, 2), (18, 10), (24, 25)):
        g[y][x] = K[2]
    return g


add('bg_dungeon', dungeon(), (0, 0, 0, 0), '던전 벽돌 배경 (32×32 반복)')


# ------------------------------------------------------------------ 저장
def save():
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, 'slices.json')
    meta = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
    for name, (g, sl, note) in FR.items():
        im = to_img(g)
        im.save(os.path.join(OUT, name + '.png'))
        meta[name] = {'w': im.width, 'h': im.height, 'slice': sl, 'note': note}
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    S, cols, cw, ch = 4, 7, 64, 48
    names = list(FR)
    prev = Image.new('RGBA', (cols * (cw + 6) + 6, ((len(names) + cols - 1) // cols) * (ch + 6) + 6), K[2] + (255,))
    for i, n in enumerate(names):
        g, sl, _ = FR[n]
        im = to_img(g)
        t = nine(im, sl, cw, ch) if any(sl) else im
        prev.alpha_composite(t, (6 + (i % cols) * (cw + 6), 6 + (i // cols) * (ch + 6)))
    prev = prev.resize((prev.width * S, prev.height * S), Image.NEAREST)
    os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
    prev.save(os.path.join(HERE, 'out', 'ui_game_preview.png'))
    print(len(FR), 'game UI pieces →', OUT)


if __name__ == '__main__':
    save()
