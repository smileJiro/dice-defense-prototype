"""ui.py — DIFENCE 픽셀 UI 틀 (9-slice) 생성기

  python ui.py            → art/px/ui/*.png  +  art/px/ui/slices.json  +  out/ui_preview.png
  (아이콘은 ui_icons.py)

규칙 (docs/art/pixel-style.md 6장)
 · 패널 = ui_panel 램프, 테두리 = ui_ink 램프, 강조 = ui_gold · ui_teal · ui_red 램프만 (버튼 일부는 silver · steel_dark)
 · 빛은 왼쪽 위: 테두리 안쪽 1px — 위·왼쪽은 밝게, 아래·오른쪽은 어둡게 (베벨)
 · 모서리는 2px 깎아 둥글게 (반투명 없음). 버튼은 아래에 2px 두께(lip) — 누르면 그만큼 내려감
 · 틀 안쪽(가운데)은 단색 → CSS border-image 'fill'로 늘려도 깨지지 않음
 · 화면에는 정수배로만 (pixel-ui.js가 화면 배율 --uiz에 맞춰 아트 1px = 기기 픽셀 k개로)
"""
import json
import os
from PIL import Image
from palette import RAMPS

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'art', 'px', 'ui')

K = RAMPS['ui_ink']
P = RAMPS['ui_panel']
G = RAMPS['ui_gold']
T = RAMPS['ui_teal']
Rd = RAMPS['ui_red']
SV = RAMPS['silver']
SD = RAMPS['steel_dark']
BL = RAMPS['cloth_blue']
GM = RAMPS['gem_blue']
LF = RAMPS['life']
CLEAR = None


def new(w, h):
    return [[CLEAR] * w for _ in range(h)]


def to_img(g):
    h, w = len(g), len(g[0])
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    px = im.load()
    for y in range(h):
        for x in range(w):
            if g[y][x] is not None:
                px[x, y] = tuple(g[y][x]) + (255,)
    return im


def box(w, h, rings, fill, r=2, lip=0, lipc=None, top=0, open_bottom=False):
    """둥근 사각 틀.
    rings: 바깥→안 순서의 [(위·왼 색, 아래·오른 색)] — rings[0]은 외곽선(보통 ui_ink 0)
    lip: 아래 두께 줄 수 (버튼) · lipc: 두께 색 · top: 위를 비우는 줄 수 (눌린 버튼)
    open_bottom: 아래 테두리 없음 (탭)"""
    g = new(w, h)
    y0, y1 = top, h - 1
    fy1 = y1 - lip                       # 면(face)의 마지막 줄
    for y in range(y0, y1 + 1):
        for x in range(w):
            ly, ry, lx, rx = y - y0, y1 - y, x, w - 1 - x
            cs = [(lx, ly, 0), (rx, ly, 0), (lx, ry, 1), (rx, ry, 1)]
            if open_bottom:
                cs = cs[:2]
            cut = any(a + b < r for a, b, _ in cs)
            if cut:
                continue
            edge = [s for a, b, s in cs if a + b == r and a < r and b < r]
            if edge:
                g[y][x] = rings[0][edge[0]]
                continue
            if lip and y > fy1:              # 두께 줄
                g[y][x] = rings[0][1] if (y == y1 or x == 0 or x == w - 1) else lipc
                continue
            dt, dl, dr = y - y0, x, w - 1 - x
            db = 99 if open_bottom else (fy1 - y + (1 if lip else 0))
            d = min(dt, dl, db, dr)
            if d < len(rings):
                g[y][x] = rings[d][0] if (d == dt or d == dl) else rings[d][1]
            else:
                g[y][x] = fill
    return g


def put(g, x, y, c):
    if 0 <= y < len(g) and 0 <= x < len(g[0]):
        g[y][x] = c


# ------------------------------------------------------------------ 틀 정의
# 이름 → (그림, slice(위, 오른, 아래, 왼), 메모)
FR = {}


def add(name, g, sl, note=''):
    FR[name] = (g, sl, note)


def panel_like(name, w, h, rings, fill, sl, note='', r=2, deco=None):
    g = box(w, h, rings, fill, r=r)
    if deco:
        deco(g, w, h)
    add(name, g, sl, note)


# 큰 패널 (보드·주사위 카드, 서랍 묶음)
panel_like('panel', 16, 16, [(K[0], K[0]), (P[3], K[2])], P[1], (4, 4, 4, 4), '어두운 패널')
panel_like('panel_light', 16, 16, [(K[0], K[0]), (P[4], P[2])], P[2], (4, 4, 4, 4), '밝은 패널')
# 카드 (상점·보상·초상) — 이중 테두리
panel_like('card', 16, 16, [(K[0], K[0]), (P[4], P[2]), (K[1], K[1])], P[1], (5, 5, 5, 5), '카드 (이중 틀)')
panel_like('card_gold', 16, 16, [(K[0], K[0]), (G[4], G[2]), (G[1], G[1])], P[1], (5, 5, 5, 5), '금테 카드 (선택·희귀)')
panel_like('card_teal', 16, 16, [(K[0], K[0]), (T[4], T[2]), (T[1], T[1])], P[1], (5, 5, 5, 5), '청록 테 카드')
panel_like('card_red', 16, 16, [(K[0], K[0]), (Rd[4], Rd[2]), (Rd[1], Rd[1])], P[1], (5, 5, 5, 5), '붉은 테 카드')
# 직군 색 카드 (결속 칩) — 전사 빨강 · 마법사 남보라 · 궁수 초록 · 성직자 금빛
for key, mat in (('war', 'cloth_red'), ('mage', 'cloth_violet'), ('arch', 'cloth_green'), ('cler', 'holy')):
    Rm = RAMPS[mat]
    panel_like('card_' + key, 16, 16, [(K[0], K[0]), (Rm[4], Rm[2]), (Rm[1], Rm[1])], P[1], (5, 5, 5, 5), '직군 카드 (' + key + ')')
# 보드 칸 테두리 (가운데 비움 — 칸 배경색·연출이 그대로 보이게): 1px 외곽선 + 안쪽 모서리 점
cell = new(6, 6)
for y in range(6):
    for x in range(6):
        if x in (0, 5) or y in (0, 5) or (x in (1, 4) and y in (1, 4)):
            cell[y][x] = K[0]
add('cell', cell, (2, 2, 2, 2), '보드 칸 테두리 (가운데 투명)')
# 알약 (상단 바 · 작은 값)
panel_like('pill', 12, 12, [(K[0], K[0]), (P[3], K[2])], K[2], (4, 4, 4, 4), '알약', r=3)
# 툴팁
panel_like('tooltip', 12, 12, [(K[0], K[0]), (K[4], K[3]), (K[1], K[1])], K[1], (4, 4, 4, 4), '툴팁')
# 칸 (안으로 들어간 홈) — 입력칸·바 홈·슬롯
panel_like('slot', 10, 10, [(K[0], P[3]), (K[1], K[2])], K[1], (3, 3, 3, 3), '홈 (입력·슬롯)', r=1)
panel_like('field', 10, 10, [(K[0], P[2]), (K[0], K[1])], K[0], (3, 3, 3, 3), '입력칸', r=1)


def hud_deco(g, w, h):
    # 위쪽 금 줄 + 양 끝 금 리벳
    for x in range(3, w - 3):
        put(g, x, 1, G[4] if x < w // 2 else G[3])
    for x in (2, w - 3):
        put(g, x, 2, G[3])


panel_like('hud', 16, 16, [(K[0], K[0]), (P[3], K[2]), (K[0], K[0])], K[1], (5, 5, 5, 5), 'HUD 판 (금 윗줄)', deco=hud_deco)


def modal_deco(g, w, h):
    # 네 모서리 금 장식 (3px 리벳 + 꺾쇠)
    for cx, cy, sx, sy in ((4, 4, 1, 1), (w - 5, 4, -1, 1), (4, h - 5, 1, -1), (w - 5, h - 5, -1, -1)):
        put(g, cx, cy, G[4]); put(g, cx + sx, cy, G[3]); put(g, cx, cy + sy, G[3]); put(g, cx + sx, cy + sy, G[2])
        put(g, cx + 2 * sx, cy, G[2]); put(g, cx, cy + 2 * sy, G[2])


def modal_deco_col(g, w, h, Rm):
    for cx, cy, sx, sy in ((4, 4, 1, 1), (w - 5, 4, -1, 1), (4, h - 5, 1, -1), (w - 5, h - 5, -1, -1)):
        put(g, cx, cy, Rm[5]); put(g, cx + sx, cy, Rm[4]); put(g, cx, cy + sy, Rm[4]); put(g, cx + sx, cy + sy, Rm[3])
        put(g, cx + 2 * sx, cy, Rm[3]); put(g, cx, cy + 2 * sy, Rm[3])


panel_like('modal', 24, 24, [(K[0], K[0]), (G[4], G[2]), (G[2], G[1]), (K[0], K[0])], P[1], (8, 8, 8, 8),
           '창 (금테 + 모서리 장식)', deco=modal_deco)
panel_like('modal_teal', 24, 24, [(K[0], K[0]), (T[4], T[2]), (T[2], T[1]), (K[0], K[0])], P[1], (8, 8, 8, 8),
           '창 (청록 — 상점)', deco=lambda g, w, h: modal_deco_col(g, w, h, T))
panel_like('modal_purple', 24, 24, [(K[0], K[0]), (RAMPS['dark'][4], RAMPS['dark'][2]), (RAMPS['dark'][2], RAMPS['dark'][1]), (K[0], K[0])],
           P[1], (8, 8, 8, 8), '창 (보라 — 보상)', deco=lambda g, w, h: modal_deco_col(g, w, h, RAMPS['dark']))


# ------------------------------------------------------------------ 버튼
# 상태: n 보통 · h 마우스 · p 눌림(면이 2px 내려감) · d 잠김
def button_set(name, face, hi, lo, lip, h_face, h_hi, p_face, p_hi, p_lo, d=None, note=''):
    W, H, LIP = 14, 16, 2
    rings = lambda a, b: [(K[0], K[0]), (a, b)]
    add(name, box(W, H, rings(hi, lo), face, lip=LIP, lipc=lip), (4, 4, 6, 4), note)
    add(name + '_h', box(W, H, rings(h_hi, lo), h_face, lip=LIP, lipc=lip), (4, 4, 6, 4), note + ' (마우스)')
    add(name + '_p', box(W, H, rings(p_lo, p_hi), p_face, top=LIP), (4, 4, 6, 4), note + ' (눌림)')
    if d:
        add(name + '_d', box(W, H, rings(d[1], d[2]), d[0], lip=LIP, lipc=d[3]), (4, 4, 6, 4), note + ' (잠김)')


DIS = (P[1], P[2], K[2], K[1])
button_set('btn', P[3], P[4], P[2], K[2], K[4], K[5], P[2], P[3], K[2], DIS, '기본 버튼')
button_set('btn_gold', G[3], G[4], G[2], G[1], G[4], G[5], G[2], G[3], G[1], DIS, '주 버튼 (금)')
button_set('btn_teal', T[3], T[4], T[2], T[1], T[4], T[5], T[2], T[3], T[1], DIS, '주 버튼 (청록)')
button_set('btn_red', Rd[3], Rd[4], Rd[2], Rd[1], Rd[4], Rd[5], Rd[2], Rd[3], Rd[1], DIS, '위험·전투 버튼 (빨강)')
button_set('btn_ivory', SV[4], SV[5], SV[3], SV[2], SV[5], SV[5], SV[3], SV[4], SV[2], DIS, '행 주사위 (흰)')
button_set('btn_dark', SD[2], SD[3], SD[1], SD[0], SD[3], SD[4], SD[1], SD[2], SD[0], DIS, '열 주사위 (검정)')
# 아주 작은 버튼·키 모양 (kbd)
add('key', box(8, 9, [(K[0], K[0]), (P[4], P[2])], P[3], r=1, lip=1, lipc=K[2]), (3, 3, 4, 3), '키캡 (kbd)')

# 탭 (아래가 열린 틀)
add('tab', box(12, 10, [(K[0], K[0]), (P[2], K[2])], P[1], open_bottom=True), (4, 4, 0, 4), '탭 (꺼짐)')
add('tab_on', box(12, 10, [(K[0], K[0]), (T[4], T[2]), (P[3], P[2])], P[2], open_bottom=True), (5, 5, 0, 5), '탭 (켜짐, 청록 윗줄)')

# ------------------------------------------------------------------ 바 (가로로 늘림 — 1px 폭 세로 띠)
def strip(colors):
    g = [[c] for c in colors]
    return g


def bar_fill(Rm):
    # 6줄: 하이라이트 · 밝음 · 기본 · 기본 · 그림자 · 깊은 그림자
    return strip([Rm[5], Rm[4], Rm[3], Rm[3], Rm[2], Rm[1]])


add('bar_hp', bar_fill(RAMPS['gem_red']), (0, 0, 0, 0), '체력 바 (빨강)')
add('bar_ally', bar_fill(RAMPS['cloth_blue']), (0, 0, 0, 0), '아군 바 (파랑)')
add('bar_enemy', bar_fill(RAMPS['cloth_red']), (0, 0, 0, 0), '적군 바 (빨강)')
add('bar_mana', bar_fill(GM), (0, 0, 0, 0), '마나 바 (파랑 보석)')
add('bar_xp', bar_fill(G), (0, 0, 0, 0), '경험·골드 바 (금)')
add('bar_life', bar_fill(LF), (0, 0, 0, 0), '회복 바 (초록)')
add('bar_trough', box(8, 8, [(K[0], K[0]), (K[0], P[2])], K[1], r=1), (2, 2, 2, 2), '바 홈')

# 슬라이더 손잡이 (range thumb)
add('thumb', box(8, 12, [(K[0], K[0]), (G[5], G[2])], G[3], r=1, lip=1, lipc=G[1]), (0, 0, 0, 0), '슬라이더 손잡이')
# 체크·점 (결속 단계 점)
def dot(Rm, on=True):
    g = new(6, 6)
    for y in range(6):
        for x in range(6):
            if (x in (0, 5) and y in (0, 5)):
                continue
            edge = x in (0, 5) or y in (0, 5)
            if edge:
                g[y][x] = K[0]
            else:
                g[y][x] = (Rm[4] if (x, y) == (1, 1) or (x == 2 and y == 1) or (x == 1 and y == 2) else Rm[3] if x + y < 6 else Rm[2]) if on else (K[2] if x + y < 6 else K[1])
    return g


add('dot_on', dot(G), (0, 0, 0, 0), '단계 점 (켜짐)')
add('dot_off', dot(G, False), (0, 0, 0, 0), '단계 점 (꺼짐)')

# 배경 무늬 (8×8 타일 — 아주 옅은 점)
bg = new(8, 8)
for y in range(8):
    for x in range(8):
        bg[y][x] = K[1]
for x, y in ((1, 1), (5, 5)):
    bg[y][x] = K[2]
add('bg', bg, (0, 0, 0, 0), '배경 타일')

# 구분선 (가로 4×3: 어둠 · 밝음 줄 — repeat-x)
add('rule', strip([K[0], P[2], K[1]]), (0, 0, 0, 0), '구분선')


def save():
    os.makedirs(OUT, exist_ok=True)
    meta = {}
    for name, (g, sl, note) in FR.items():
        im = to_img(g)
        im.save(os.path.join(OUT, name + '.png'))
        meta[name] = {'w': im.width, 'h': im.height, 'slice': sl, 'note': note}
    with open(os.path.join(OUT, 'slices.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    # 미리보기: 각 틀을 64×40 크기로 늘려(9-slice) 4배로
    S = 4
    names = list(FR)
    cols = 6
    cw, ch = 60, 40
    prev = Image.new('RGBA', (cols * (cw + 6) + 6, ((len(names) + cols - 1) // cols) * (ch + 6) + 6), K[2] + (255,))
    for i, n in enumerate(names):
        g, sl, _ = FR[n]
        im = to_img(g)
        tile = nine(im, sl, cw, ch) if any(sl) else im.resize((cw, ch), Image.NEAREST)
        prev.alpha_composite(tile, (6 + (i % cols) * (cw + 6), 6 + (i // cols) * (ch + 6)))
    prev = prev.resize((prev.width * S, prev.height * S), Image.NEAREST)
    os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
    prev.save(os.path.join(HERE, 'out', 'ui_preview.png'))
    print(len(FR), 'frames →', OUT)


def nine(im, sl, W, H):
    t, r, b, l = sl
    w, h = im.size
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    xs = [(0, l, 0, l), (l, w - r, l, W - r), (w - r, w, W - r, W)]
    ys = [(0, t, 0, t), (t, h - b, t, H - b), (h - b, h, H - b, H)]
    for sx0, sx1, dx0, dx1 in xs:
        for sy0, sy1, dy0, dy1 in ys:
            if sx1 <= sx0 or sy1 <= sy0 or dx1 <= dx0 or dy1 <= dy0:
                continue
            part = im.crop((sx0, sy0, sx1, sy1)).resize((dx1 - dx0, dy1 - dy0), Image.NEAREST)
            out.alpha_composite(part, (dx0, dy0))
    return out


if __name__ == '__main__':
    save()
