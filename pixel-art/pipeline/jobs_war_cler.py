"""jobs_war_cler.py — 전사 · 성직자 계열 14직업 스프라이트 시트 (128×128 × 4프레임 × 4동작)

공용 코어(palette · pxr · rig)는 고치지 않는다. 이 파일에서만:
  · 필요한 재질 램프를 런타임에 추가 (palette.ramp — RGB 손찍기 없음)
  · 리그에 없는 장식(깃털 장식 · 털 망토 · 사슬 · 저울 · 부적 · 잎 왕관 · 목도리 등)을 pxr 도형으로 그림
  · rig.frame 을 그대로 옮긴 frame2 에 장식 훅을 붙이고, 칼이 얼굴을 가로지르지 않게 공격 자세만 조정

실행: python jobs_war_cler.py [id ...]   → art/px/units/<id>.png (+ out/wc_<id>_x3.png 확인용)
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import palette  # noqa: E402
import pxr  # noqa: E402
import rig  # noqa: E402
from pxr import Canvas, Circle, Ellipse, Capsule, Box, Poly, Union, Cut, sheet, preview  # noqa: E402
from rig import walk, dirv, D, pose  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUTDIR = os.path.join(ROOT, 'art', 'px', 'units')
CHK = os.path.join(HERE, 'out')

# ---------------------------------------------------------------- 추가 재질 (같은 램프 규칙)
for _k, _v in {
    'cloth_gray': (226, 0.10, -0.10),     # 심판관 회색 법의
    'cloth_ash': (230, 0.12, -0.20),      # 심판관 두건 (어두운 회청)
    'fur': (30, 0.34, -0.10),             # 털 망토
    'leaf': (104, 0.55, -0.02),           # 잎 · 덩굴
    'paper': (48, 0.32, 0.20),            # 부적 종이
    'wind': (186, 0.40, 0.22),            # 검성 바람 (흰 바람 오라)
    'cloth_plum': (290, 0.36, -0.14),     # 퇴마사 법의
    'hair_dark': (18, 0.30, -0.30),       # 짙은 흑갈색 머리 (전사·성직자 공통 얼굴)
}.items():
    if _k not in palette.RAMPS:
        palette.RAMPS[_k] = palette.ramp(*_v)
pxr.GLOSS.add('fur')


# ---------------------------------------------------------------- 동작 (리그 자세 + 얼굴 가림 방지 조정)
def anims2(style):
    A = rig.anims(style)
    # 공통 원칙: 칼을 든 손이 얼굴(머리 원) 안으로 들어오지 않게 — 뒤로 낮게 젖힘 → 얼굴 앞 위로 → 앞 아래로 베기 → 회수
    if style in ('melee', 'dual'):
        A['attack'] = [pose(lean=-8, nsh=-60, nel=40, fsh=20, fel=-40, nhip=14, fhip=-14, bob=1, wg=-50, wback=1),
                       pose(lean=2, nsh=112, nel=-8, fsh=10, fel=-30, nhip=18, fhip=-18, dx=3, wg=40),
                       pose(lean=14, nsh=82, nel=-4, fsh=-20, fel=-30, nhip=24, nkn=-14, fhip=-24, dx=6, bob=2, wg=-28),
                       pose(lean=4, nsh=40, nel=-30, fsh=-10, nhip=10, fhip=-10, dx=2, wg=60)]
        A['skill'] = [pose(lean=-12, nsh=-64, nel=44, fsh=10, fel=-50, nhip=16, nkn=-20, fhip=-16, fkn=-20, bob=4, glow=1, wg=-50, wback=1),
                      pose(lean=-4, nsh=116, nel=-6, fsh=20, fel=-40, nhip=10, fhip=-10, bob=-3, glow=2, wg=44),
                      pose(lean=16, nsh=72, nel=-8, fsh=-10, fel=-30, nhip=26, nkn=-16, fhip=-26, dx=7, bob=3, glow=3, wg=-30),
                      pose(lean=6, nsh=40, nel=-30, fsh=0, nhip=10, fhip=-10, dx=3, glow=1, wg=60)]
        if style == 'dual':
            for f in A['attack'] + A['skill']:
                f['fsh'] = f['nsh'] - 25; f['fel'] = f['nel']; f['fwg'] = f['wg']
    elif style == 'heavy':
        A['attack'] = [pose(lean=-12, nsh=-56, nel=40, fsh=-46, fel=40, nhip=16, nkn=-12, fhip=-16, bob=2, wg=-56, wback=1),
                       pose(lean=-2, nsh=112, nel=-8, fsh=104, fel=-8, bob=-1, wg=40),
                       pose(lean=18, nsh=70, nel=-10, fsh=64, fel=-10, nhip=26, nkn=-18, fhip=-26, dx=7, bob=4, wg=-30),
                       pose(lean=8, nsh=40, nel=-20, fsh=34, fel=-20, nhip=12, fhip=-12, dx=3, bob=1, wg=30)]
        A['skill'] = [pose(lean=-14, nsh=-60, nel=44, fsh=-50, fel=44, nhip=20, nkn=-24, fhip=-20, fkn=-24, bob=5, glow=1, wg=-56, wback=1),
                      pose(lean=0, nsh=116, nel=-6, fsh=108, fel=-6, bob=-4, glow=2, wg=44),
                      pose(lean=20, nsh=60, nel=-6, fsh=56, fel=-6, nhip=28, nkn=-20, fhip=-28, dx=8, bob=5, glow=3, wg=-36),
                      pose(lean=8, nsh=40, nel=-20, fsh=34, fel=-20, nhip=12, fhip=-12, dx=3, glow=1, wg=30)]
    return A


# ---------------------------------------------------------------- 추가 장식
def headband(cv, J, p, fi, spec, mat='cloth_red'):
    """이마 띠 + 뒤로 날리는 두 끈 (전사 기본)"""
    hx, hy = J['head']
    sw = (fi % 2) * 1.5 + p.get('dx', 0) * 0.4
    cv.add(Cut(Capsule(hx - 16, hy - 8, hx + 14, hy - 11, 2.6, 2.6, mat), Circle(hx + 22, hy + 2, 9, mat), z=53, part='hband', th=2))
    cv.add(Union([Capsule(hx - 16, hy - 8, hx - 24 - sw, hy - 4, 2.2, 1.6, mat), Capsule(hx - 16, hy - 7, hx - 22 - sw * 0.6, hy + 2, 2.0, 1.4, mat)], mat, smooth=1, z=52.8, part='hband_t', th=2, tone=-1))


def plume(cv, J, p, fi, spec, mat='cloth_red'):
    """투구 위 깃털 장식 (뒤로 흐름, 걸을 때 살짝 흔들림)"""
    hx, hy = J['head']
    sw = (fi % 2) * 1.5 + p.get('dx', 0) * 0.3
    cv.add(Union([Capsule(hx - 1, hy - 19, hx - 10, hy - 23 - sw * 0.3, 3.2, 3.6, mat),
                  Capsule(hx - 10, hy - 23 - sw * 0.3, hx - 20 - sw, hy - 16, 3.6, 2.0, mat),
                  Capsule(hx - 20 - sw, hy - 16, hx - 23 - sw, hy - 8, 2.0, 1.2, mat)], mat, smooth=3, z=53.5, part='plume', th=3))


def crest(cv, J, p, fi, spec, mat='cloth_blue'):
    """통투구 위 말총 볏: 정수리에 곧게 선 부채꼴 + 뒤로 떨어지는 꼬리"""
    hx, hy = J['head']
    sw = (fi % 2) * 1.2 + p.get('dx', 0) * 0.3
    cv.add(Poly([(hx + 9, hy - 16), (hx + 6, hy - 24), (hx - 2, hy - 29), (hx - 12, hy - 27), (hx - 19 - sw, hy - 20), (hx - 16, hy - 15), (hx - 4, hy - 17)],
                mat, z=53.6, part='crest', th=3))
    cv.add(Union([Capsule(hx - 17 - sw, hy - 19, hx - 22 - sw, hy - 8, 3.0, 2.2, mat), Capsule(hx - 22 - sw, hy - 8, hx - 21 - sw * 1.4, hy + 2, 2.2, 1.2, mat)],
                 mat, smooth=2, z=53.5, part='crest_t', th=2, tone=-1))


def visor(cv, J, p, fi, spec):
    """통투구 앞면: 눈 틈 두 줄 + 숨구멍 + 이마 금테 (수호기사)"""
    hx, hy = J['head']
    cv.add(Box(hx + 9, hy - 0.5, 8, 1.3, 'ui_ink', z=55.5, part='slit1', th=1, noline=True))
    cv.add(Box(hx + 9, hy + 3.5, 8, 1.0, 'ui_ink', z=55.5, part='slit2', th=1, noline=True))
    for k in range(3):
        cv.dot(hx + 7 + k * 3, hy + 9, ('ui_ink', 1))
        cv.dot(hx + 7 + k * 3, hy + 11, ('ui_ink', 1))
    cv.add(Box(hx + 12, hy + 1.5, 1.5, 13, 'steel', z=55.6, part='vridge', th=1.5))
    cv.add(Capsule(hx - 15, hy - 9, hx + 15, hy - 10, 1.8, 1.8, 'gold', z=55.4, part='hbrow'))


def crown_spikes(cv, J, p, fi, spec, mat='gold'):
    """뿔 투구 위 금관 테 (전쟁군주)"""
    hx, hy = J['head']
    cv.add(Capsule(hx - 15, hy - 11, hx + 13, hy - 13, 2.0, 2.0, mat, z=55.5, part='crown_band'))
    for k, ox in enumerate((-9, -2, 5)):
        cv.add(Poly([(hx + ox - 3, hy - 12.5 - k * 0.3), (hx + ox, hy - 20 - k * 0.3), (hx + ox + 3, hy - 13 - k * 0.3)], mat, z=55.4, part='crown_sp%d' % k, th=2))
    cv.add(Circle(hx + 4, hy - 12.5, 1.6, 'gem_red', z=55.8, emit=True, part='crown_gem'))


def fur_mantle(cv, J, p, fi, spec, mat='fur'):
    """털 망토: 목 뒤 털 깃(머리 뒤로 삐죽) + 먼 어깨 털 + (견갑이 없으면) 가까운 어깨 털. 아래 가장자리는 톱니 술"""
    nx, ny = J['neck']
    b = spec.get('bulk', 1)
    has_paul = any(a[0] == 'pauldrons' for a in spec.get('armor', []))

    def tuft(cx, cy, rx, ry, z, tone, part):
        sh = [Ellipse(cx, cy, rx, ry, mat)]
        for k in range(4):
            ox = cx - rx + 1.5 + k * (2 * rx - 3) / 3
            sh.append(Poly([(ox - 2.2, cy + ry * 0.4), (ox + 0.6, cy + ry + 2.5 + (k % 2) * 1.5), (ox + 2.2, cy + ry * 0.4)], mat))
        cv.add(Union(sh, mat, smooth=1.2, z=z, tone=tone, part=part, th=3))
    # 목 뒤 털 깃 (머리 뒤 아래로 보임)
    cv.add(Union([Ellipse(nx - 7, ny + 1, 10 * b, 6, mat), Circle(nx - 14 * b, ny + 3, 4.5, mat)], mat, smooth=2, z=48, part='furc', th=4, tone=-1))
    tuft(J['fsh'][0] - 2, J['fsh'][1] - 0.5, 7 * b, 4.5, 15.5, -1, 'furf')
    if not has_paul:
        tuft(J['nsh'][0] + 0.5, J['nsh'][1] - 1, 7.5 * b, 5, 61.5, 0, 'furn')


def bracers(cv, J, p, fi, spec, mat='leather_dark'):
    for side, z, t in (('f', 14.8, -1), ('n', 60.8, 0)):
        el, ha = J[side + 'el'], J[side + 'ha']
        a = (el[0] * 0.35 + ha[0] * 0.65, el[1] * 0.35 + ha[1] * 0.65)
        cv.add(Capsule(*a, *ha, 3.9 * spec.get('bulk', 1), 3.6 * spec.get('bulk', 1), mat, z=z, tone=t, part=side + 'bracer', th=3))


def war_paint(cv, J, p, fi, spec, mat='cloth_red'):
    hx, hy = J['head']
    ex, ey = int(round(hx + 9)), int(round(hy + 1))
    for dy in range(4):
        cv.dot(ex + 2, ey + dy + 1, (mat, 2))
    cv.dot(ex - 3, ey - 3, (mat, 2)); cv.dot(ex - 2, ey - 3, (mat, 2))


def scar_x(cv, J, p, fi, spec):
    """가슴 X 상처 띠 대신 가죽 멜빵 (맨몸 상체 정보량)"""
    nx, ny = J['neck']; hx, hy = J['hip']
    cv.add(Capsule(nx - 7, ny + 4, hx + 8, hy - 6, 1.7, 1.7, 'leather_dark', z=35, part='strap'))


def tabard_cross(cv, J, p, fi, spec, mat='gold', big=True):
    nx, ny = J['neck']; hx, hy = J['hip']
    cx, cy = (nx + hx) / 2 + 2, (ny + hy) / 2 + 5
    cv.add(Box(cx, cy + 1, 1.5, 8 if big else 5, mat, z=35.5, part='tcross', th=1.5))
    cv.add(Box(cx, cy - 3, 5 if big else 3.5, 1.5, mat, z=35.6, part='tcross', th=1.5))


def sun_emblem(cv, J, p, fi, spec, mat='gold'):
    """가슴 태양 문장 (심판관 계열)"""
    nx, ny = J['neck']; hx, hy = J['hip']
    cx, cy = (nx + hx) / 2 + 3, (ny + hy) / 2 - 1
    for k in range(8):
        a = k * 45
        cv.add(Capsule(*walk((cx, cy), a, 2.5), *walk((cx, cy), a, 5.2), 0.9, 0.6, mat, z=35.4, part='sunray'))
    cv.add(Circle(cx, cy, 2.6, mat, z=35.6, part='sun', gloss=True))


def scales_emblem(cv, J, p, fi, spec, mat='gold'):
    """허리에 매단 작은 저울 (심판관 상징)"""
    hx, hy = J['hip']
    bx, by = hx - 9, hy - 3
    cv.add(Capsule(bx, by, bx, by + 7, 0.7, 0.7, mat, z=37, part='scl_post', noline=True))
    cv.add(Capsule(bx - 5, by + 2, bx + 5, by + 2, 0.8, 0.8, mat, z=37.1, part='scl_beam'))
    for sx in (-5, 5):
        cv.add(Ellipse(bx + sx, by + 7, 2.6, 1.3, mat, z=37.2, part='scl_pan%d' % sx, th=1))
        cv.add(Capsule(bx + sx, by + 2.5, bx + sx - 2, by + 6.5, 0.4, 0.4, mat, z=37.05, part='scl_s', noline=True))
        cv.add(Capsule(bx + sx, by + 2.5, bx + sx + 2, by + 6.5, 0.4, 0.4, mat, z=37.05, part='scl_s', noline=True))


def chest_chain(cv, J, p, fi, spec, mat='steel_dark'):
    """어깨에서 허리로 감긴 사슬 (고리 번갈아)"""
    nx, ny = J['neck']; hx, hy = J['hip']
    a, b = (nx + 7, ny + 3), (hx - 9, hy - 3)
    n = 7
    for i in range(n + 1):
        t = i / n
        x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
        if i % 2 == 0:
            cv.add(Ellipse(x, y, 2.2, 1.5, mat, rot=0.8, z=36 + i * 0.01, part='chain%d' % i, th=1, gloss=True))
        else:
            cv.add(Ellipse(x, y, 1.0, 1.9, mat, rot=0.8, z=36.2 + i * 0.01, part='chain%d' % i, th=1, gloss=True))


def hanging_talismans(cv, J, p, fi, spec, mat='paper'):
    hx, hy = J['hip']
    sw = (fi % 2) - 0.5
    for k, ox in enumerate((-10, 8)):
        x, y = hx + ox + sw, hy - 2 + k
        cv.add(Box(x, y + 6, 2.4, 5.5, mat, rot=0.08 * sw, z=37 + k * 0.1, part='tal%d' % k, th=1.5, flat=0.6))
        cv.dot(x, y + 4, ('gem_red', 2)); cv.dot(x, y + 6, ('gem_red', 2)); cv.dot(x - 1, y + 5, ('gem_red', 2)); cv.dot(x + 1, y + 5, ('gem_red', 2))


def beads(cv, J, p, fi, spec, mat='wood'):
    """목에 건 염주 (퇴마사)"""
    nx, ny = J['neck']
    for i in range(9):
        a = -60 + i * 15
        x = nx + 1 + math.sin(D(a)) * 9
        y = ny + 2 + math.cos(D(a)) * 6
        cv.add(Circle(x, y, 1.4, mat, z=38 + i * 0.01, part='bead%d' % i, th=1, gloss=True))
    cv.add(Circle(nx + 2, ny + 9, 2.0, 'gold', z=38.5, part='bead_c', gloss=True))


def leaf_crown(cv, J, p, fi, spec, mat='leaf'):
    """잎 왕관 + 흰 꽃 + 가지 뿔 (생명술사)"""
    hx, hy = J['head']
    # 가지 (뒤로 뻗은 나뭇가지 두 갈래)
    cv.add(Union([Capsule(hx - 6, hy - 14, hx - 11, hy - 26, 1.8, 1.2, 'wood'), Capsule(hx - 10, hy - 23, hx - 18, hy - 28, 1.2, 0.9, 'wood'),
                  Capsule(hx - 11, hy - 26, hx - 9, hy - 33, 1.1, 0.8, 'wood')], 'wood', smooth=1.5, z=51.5, part='twig', th=1.5))
    cv.add(Union([Capsule(hx + 4, hy - 15, hx + 7, hy - 25, 1.6, 1.1, 'wood'), Capsule(hx + 6, hy - 22, hx + 12, hy - 27, 1.1, 0.8, 'wood')], 'wood', smooth=1.5, z=51.6, part='twig2', th=1.5))
    for k, (ox, oy, r) in enumerate(((-14, -9, 0.5), (-9, -13, 0.2), (-2, -15, 0.0), (5, -15, -0.2), (11, -12, -0.5))):
        cv.add(Ellipse(hx + ox, hy + oy, 3.6, 2.2, mat, rot=r, z=55 + k * 0.01, part='lc%d' % k, th=2))
    for ox, oy in ((-11, -28), (-9, -34), (12, -28)):
        cv.add(Ellipse(hx + ox, hy + oy, 2.4, 1.6, mat, rot=0.6, z=51.7, part='tleaf', th=1.5))
    fx, fy = hx + 1, hy - 15
    for k in range(5):
        cv.add(Circle(*walk((fx, fy), k * 72, 1.8), 1.5, 'cloth_white', z=56, part='flower', th=1))
    cv.dot(fx, fy, ('gold', 4))


def robe_vines(cv, J, p, fi, spec, mat='leaf'):
    """법의 앞자락을 타고 오르는 덩굴 + 잎"""
    nx, ny = J['neck']; hx, hy = J['hip']
    bot = max(J['nft'][1], J['fft'][1]) - 5
    pts = []
    for i in range(9):
        t = i / 8
        y = bot + (ny + 6 - bot) * t
        x = hx + 10 - 8 * t + math.sin(t * 9) * 3
        pts.append((x, y))
    segs = [Capsule(*pts[i], *pts[i + 1], 1.0, 1.0, mat) for i in range(8)]
    cv.add(Union(segs, mat, smooth=1, z=33, part='vine', th=1))
    for i in (1, 3, 5, 7):
        x, y = pts[i]
        s = 1 if i % 4 == 1 else -1
        cv.add(Ellipse(x + 3 * s, y - 1, 2.6, 1.5, mat, rot=-0.6 * s, z=33.2, part='vleaf%d' % i, th=1.5))


def leaf_mantle(cv, J, p, fi, spec, mat='leaf'):
    """어깨 잎 망토 (생명술사 — 치유사 숄 계승)"""
    nx, ny = J['neck']
    for k, (ox, oy, r) in enumerate(((-12, 5, 0.9), (-7, 7, 0.4), (-1, 8, 0.0), (5, 7, -0.4), (10, 5, -0.9), (-4, 4, 0.2), (3, 4, -0.2))):
        cv.add(Ellipse(nx + ox, ny + oy, 2.6, 4.4, mat, rot=r, z=48.5 + k * 0.01, part='lm%d' % k, th=2))


def stole(cv, J, p, fi, spec, mat='cloth_green', trim=None):
    """목에 두른 영대 (치유사 계열 — 앞으로 길게 내려옴)"""
    nx, ny = J['neck']; hx, hy = J['hip']
    bot = hy + 12
    cv.add(Poly([(nx + 1, ny + 3), (nx + 6, ny + 3), (hx + 8, bot), (hx + 3, bot)], mat, z=33.5, part='stole', th=2, flat=0.5))
    cv.add(Poly([(nx - 9, ny + 3), (nx - 4, ny + 3), (hx - 6, bot - 2), (hx - 10, bot - 3)], mat, z=33.4, part='stole_b', th=2, flat=0.5, tone=-1))
    if trim:
        cv.add(Box(hx + 5.5, bot - 3, 2.4, 1.0, trim, z=33.7, part='stole_t'))
        cv.add(Box((nx + hx) / 2 + 4, (ny + bot) / 2 - 2, 1.0, 2.2, trim, z=33.7, part='stole_c'))
        cv.add(Box((nx + hx) / 2 + 4, (ny + bot) / 2 - 2.5, 2.2, 1.0, trim, z=33.75, part='stole_c2'))


def rope_belt(cv, J, p, fi, spec, mat='cloth_ochre'):
    hx, hy = J['hip']
    cv.add(Capsule(hx - 10, hy - 5, hx + 11, hy - 6, 1.5, 1.5, mat, z=36, part='rope'))
    cv.add(Capsule(hx + 6, hy - 5, hx + 7, hy + 5, 1.1, 0.9, mat, z=36.1, part='rope2'))
    cv.add(Circle(hx + 7, hy + 6, 1.4, mat, z=36.2, part='rope3'))


def scarf_flow(cv, J, p, fi, spec, mat='cloth_red'):
    """검성 목도리: 목에 감고 두 가닥이 뒤로 나부낌 (가만히 있을 땐 처지고, 움직일수록 수평으로)"""
    nx, ny = J['neck']
    wave = fi * 1.6
    sway = p.get('glow', 0) * 2.5 + abs(p.get('dx', 0)) * 1.2 + (2 if p.get('wg') is not None else 0)
    droop = max(5.0, 18 - sway * 1.6)
    cv.add(Union([Capsule(nx - 7, ny + 2, nx + 8, ny + 2, 3.4, 3.4, mat), Circle(nx - 6, ny + 4, 3.6, mat)], mat, smooth=1.5, z=49, part='scarf', th=3))
    for k, (ln, off) in enumerate(((22, 0), (17, 3))):
        L = ln + sway * 1.2
        pts = []
        for i in range(7):
            t = i / 6
            pts.append((nx - 7 - L * t, ny + 4 + off + droop * t * t + math.sin(wave + t * 5 + k * 1.3) * 2.2 * t))
        segs = [Capsule(*pts[i], *pts[i + 1], 3.0 - i * 0.3, 3.0 - (i + 1) * 0.3, mat) for i in range(6)]
        cv.add(Union(segs, mat, smooth=1.5, z=4 + k * 0.1, part='scarf_t%d' % k, th=2, flat=0.4, tone=-k))


def big_cape(cv, J, p, fi, spec, mat='cloth_crimson', trim='gold'):
    """3차 전사용 큰 망토: 어깨 폭으로 넓게 퍼지고 발목까지, 걸음·동작에 따라 뒤로 나부낌"""
    neck, hip = J['neck'], J['hip']
    sway = {0: 0, 1: 3, 2: 6, 3: 4}.get(p.get('glow', 0), 0) + p['dx'] * 0.8 + (fi % 2) * 1.5
    bot = hip[1] + 24
    pts = [(neck[0] - 8, neck[1] + 1), (neck[0] + 5, neck[1] + 2), (hip[0] - 1, bot - 2), (hip[0] - 10 - sway * 0.6, bot + 1),
           (hip[0] - 22 - sway, bot - 2), (hip[0] - 25 - sway, bot - 12), (neck[0] - 16, neck[1] + 10)]
    cv.add(Poly(pts, mat, z=5, part='cape', th=8, flat=0.45, tone=-1))
    # 주름 두 줄
    for k, ox in enumerate((-9, -16)):
        cv.add(Capsule(neck[0] + ox * 0.4 - 2, neck[1] + 8, hip[0] + ox - sway * (0.4 + k * 0.3), bot - 3, 1.0, 1.4, mat, z=5.2, tone=-2, part='cfold%d' % k, noline=True))
    if trim:
        cv.add(Union([Capsule(hip[0] - 1, bot - 2, hip[0] - 10 - sway * 0.6, bot + 1, 1.5, 1.5, trim), Capsule(hip[0] - 10 - sway * 0.6, bot + 1, hip[0] - 22 - sway, bot - 2, 1.5, 1.5, trim),
                      Capsule(hip[0] - 22 - sway, bot - 2, hip[0] - 25 - sway, bot - 12, 1.5, 1.5, trim)], trim, smooth=1, z=5.5, part='cape_t', th=1.5))


def halo(cv, J, p, fi, spec, mat='holy'):
    hx, hy = J['head']
    cv.add(Cut(Ellipse(hx - 4, hy - 4, 21, 21, mat), Ellipse(hx - 4, hy - 4, 18.6, 18.6, mat), z=4.5, emit=True, part='halo', th=1))


def back_banner(cv, J, p, fi, spec, mat='cloth_crimson'):
    """등에 꽂은 군기 (전쟁군주)"""
    nx, ny = J['neck']
    sw = (fi % 2) * 1.5 + p.get('dx', 0) * 0.4
    px_ = nx - 12
    cv.add(Capsule(px_, ny + 18, px_ + 1, ny - 46, 1.4, 1.2, 'wood', z=3, part='pole'))
    cv.add(Circle(px_ + 1, ny - 47, 2.2, 'gold', z=3.2, part='finial', gloss=True))
    cv.add(Poly([(px_ + 1, ny - 44), (px_ - 15 - sw, ny - 42), (px_ - 17 - sw, ny - 24), (px_ - 8 - sw * 0.5, ny - 27), (px_ + 1, ny - 22)], mat, z=2.5, part='flag', th=3, flat=0.5))
    cv.add(Capsule(px_ + 1, ny - 44, px_ - 15 - sw, ny - 42, 1.0, 1.0, 'gold', z=2.7, part='flag_t'))
    cv.add(Circle(px_ - 7 - sw * 0.6, ny - 34, 2.2, 'gold', z=2.8, part='flag_em'))


EXTRA = dict(bigcape=big_cape, headband=headband, visor=visor, plume=plume, crest=crest, crown_spikes=crown_spikes, fur=fur_mantle, bracers=bracers, paint=war_paint,
             strap=scar_x, tcross=tabard_cross, sun=sun_emblem, scales=scales_emblem, chain=chest_chain,
             talismans=hanging_talismans, beads=beads, leaf_crown=leaf_crown, vines=robe_vines, leaf_mantle=leaf_mantle,
             stole=stole, rope=rope_belt, scarf=scarf_flow, halo=halo, banner=back_banner)


def run_extras(cv, J, p, fi, spec, key):
    for e in spec.get(key, []):
        name, kw = (e, {}) if isinstance(e, str) else (e[0], e[1])
        EXTRA[name](cv, J, p, fi, spec, **kw)


# ---------------------------------------------------------------- 추가 손 물건
def held2(cv, J, side, item, p, fi):
    """손 물건. wback 자세(뒤로 젖혀 든 무기)면 무기를 머리 뒤 층(z-16)으로 내려 얼굴을 가리지 않게 함"""
    n0 = len(cv.shapes)
    _held2(cv, J, side, item, p, fi)
    if p.get('wback') and side == 'n':
        for sh_ in cv.shapes[n0:]:
            sh_.z -= 16


def _held2(cv, J, side, item, p, fi):
    if not item:
        return
    typ = item['type']
    if typ not in ('bigaxe', 'katana', 'flail', 'talisman', 'sunstaff', 'branch', 'morningstar'):
        if typ == 'staff' and item.get('top') == 'none':
            item = dict(item, top='plain')
        rig.held(cv, J, side, item, p)
        if typ in ('sword', 'greatsword', 'mace', 'hammer', 'axe', 'greataxe', 'spear'):
            g = p.get('wg' if side == 'n' else 'fwg')
            aa = item.get('rest', 150) if g is None else J[side + 'fa'] + g
            J[side + 'tip'] = walk(J[side + 'ha'], aa, item.get('len', 26) * 0.8)
        return
    ha = J[side + 'ha']; fa = J[side + 'fa']
    z = 62 if side == 'n' else 16
    t = 0 if side == 'n' else -1
    grip = p.get('wg' if side == 'n' else 'fwg')
    a = item.get('rest', 150) if grip is None else (fa + grip)
    m = item.get('mat', 'steel')
    if typ == 'bigaxe':                                    # 반달 날 큰 도끼 (광전사 · 전쟁군주)
        L = item.get('len', 32); s_ = item.get('size', 1.0)
        b0 = walk(ha, a + 180, 10); tip = walk(ha, a, L)
        cv.add(Capsule(*b0, *tip, 2.0, 1.9, item.get('haft', 'wood'), z=z - 0.5, tone=t, part=side + 'haft'))
        hd = walk(ha, a, L - 6)
        ux, uy = dirv(a); vx, vy = dirv(a - 90)            # u = 자루 방향, v = 날 쪽(앞)
        P = lambda u, v: (hd[0] + ux * u * s_ + vx * v * s_, hd[1] + uy * u * s_ + vy * v * s_)
        blade = [P(4, 1), P(9, 6), P(12, 12), P(10, 15), P(4, 15.5), P(0, 14.5), P(-4, 15.5), P(-10, 15), P(-12, 12), P(-9, 6), P(-4, 1)]
        cv.add(Poly(blade, m, z=z, tone=t, part=side + 'axe', th=4, gloss=True))
        cv.add(Poly([P(2.5, -1), P(1, -8), P(-1, -8), P(-2.5, -1)], m, z=z - 0.1, tone=t, part=side + 'axeb', th=2, gloss=True))
        cv.add(Box(*P(0, 0), 3.2 * s_, 4.4 * s_, item.get('trim', 'bronze'), rot=-D(a), rr=1, z=z + 0.2, tone=t, part=side + 'axec', th=2))
        J[side + 'tip'] = P(0, 19)
    elif typ == 'katana':
        L = item.get('len', 34)
        base = walk(ha, a, 4)
        nx, ny = dirv(a + 90)
        bend = item.get('curve', 2.4)
        pts_r, pts_l = [], []
        for i in range(7):
            tt = i / 6
            c = walk(ha, a, 4 + (L - 4) * tt)
            off = bend * (tt * tt)                         # 칼등 쪽으로 살짝 휨
            w = 1.9 * (1 - 0.35 * tt)
            pts_r.append((c[0] + nx * (w - off), c[1] + ny * (w - off)))
            pts_l.append((c[0] - nx * (w + off), c[1] - ny * (w + off)))
        tipc = walk(ha, a, L + 2.5)
        tipc = (tipc[0] - nx * bend * 1.2, tipc[1] - ny * bend * 1.2)
        cv.add(Poly(pts_r + [tipc] + pts_l[::-1], m, z=z, tone=t, part=side + 'kblade', th=1.6, gloss=True))
        cv.add(Ellipse(*base, 2.0, 3.6, item.get('trim', 'gold'), rot=-D(a), z=z + 0.5, tone=t, part=side + 'tsuba', th=1.5))
        b0 = walk(ha, a + 180, 7)
        cv.add(Capsule(*b0, *base, 1.7, 1.7, item.get('hilt', 'cloth_red'), z=z - 0.5, tone=t, part=side + 'kgrip'))
        cv.add(Circle(*walk(b0, a + 180, 0.8), 1.6, item.get('trim', 'gold'), z=z - 0.4, tone=t, part=side + 'kpom'))
    elif typ == 'flail':
        hd = walk(ha, a, 11)
        b0 = walk(ha, a + 180, 4)
        cv.add(Capsule(*b0, *hd, 1.9, 1.7, item.get('haft', 'wood'), z=z - 0.5, tone=t, part=side + 'fhaft'))
        cv.add(Box(*walk(ha, a, 9), 2.4, 2.6, item.get('trim', 'gold'), rot=-D(a), z=z, tone=t, part=side + 'fcap'))
        # 사슬 방향: 쉴 땐 아래로, 휘두를 땐 손목 방향보다 뒤로 끌림
        if grip is None:
            ca = 8 + math.sin(fi * 1.6) * 6
        else:
            ca = a - item.get('lag', 40)
        cl = item.get('chain', 12)
        prev = walk(ha, a, 11.5)
        for i in range(4):
            q = walk(hd, ca, cl * (i + 1) / 4)
            cv.add(Ellipse(*q, 1.6 if i % 2 == 0 else 1.0, 1.0 if i % 2 == 0 else 1.6, 'steel_dark', rot=-D(ca), z=z + 0.1, tone=t, part=side + 'fch%d' % i, th=1, gloss=True))
            prev = q
        bc = walk(hd, ca, cl + 4.5)
        cv.add(Circle(*bc, 4.6, m, z=z + 0.3, tone=t, part=side + 'fball', gloss=True))
        for k in range(6):
            sx, sy = dirv(k * 60 + fi * 15)
            cv.add(Poly([(bc[0] + sx * 3.8 + sy * 1.6, bc[1] + sy * 3.8 - sx * 1.6), (bc[0] + sx * 7.2, bc[1] + sy * 7.2), (bc[0] + sx * 3.8 - sy * 1.6, bc[1] + sy * 3.8 + sx * 1.6)],
                        m, z=z + 0.2, tone=t, part=side + 'fsp%d' % k, th=1.5))
        J[side + 'tip'] = bc
    elif typ == 'morningstar':
        L = item.get('len', 26)
        b0 = walk(ha, a + 180, 5); tip = walk(ha, a, L)
        cv.add(Capsule(*b0, *tip, 1.9, 1.9, item.get('haft', 'gold'), z=z - 0.5, tone=t, part=side + 'haft'))
        cv.add(Circle(*tip, 5.6, m, z=z, tone=t, part=side + 'head', gloss=True))
        for k in range(8):
            sx, sy = dirv(a + k * 45)
            cv.add(Poly([(tip[0] + sx * 4.5 + sy * 1.8, tip[1] + sy * 4.5 - sx * 1.8), (tip[0] + sx * 9, tip[1] + sy * 9), (tip[0] + sx * 4.5 - sy * 1.8, tip[1] + sy * 4.5 + sx * 1.8)],
                        m, z=z - 0.1, tone=t, part=side + 'msp%d' % k, th=1.5))
        J[side + 'tip'] = tip
    elif typ in ('sunstaff', 'branch'):
        a2 = item.get('rest', 172) if grip is None else a
        L = item.get('len', 44)
        b0 = walk(ha, a2 + 180, 16); tip = walk(ha, a2, L - 16)
        if typ == 'sunstaff':                              # 금 지팡이 끝 태양 (심판관·대주교)
            cv.add(Capsule(*b0, *tip, 2, 1.8, item.get('haft', 'gold'), z=z - 0.5, tone=t, part=side + 'haft'))
            oc = walk(tip, a2, 6)
            for k in range(8):
                ln = 9 if k % 2 == 0 else 6.5
                cv.add(Poly([walk(oc, a2 + k * 45 + 90, 2.4), walk(oc, a2 + k * 45, ln), walk(oc, a2 + k * 45 - 90, 2.4)], item.get('trim', 'gold'), z=z + 0.5, tone=t, part=side + 'ray%d' % k, th=1.5))
            cv.add(Circle(*oc, item.get('orb_r', 4.2), item.get('orb', 'holy'), z=z + 0.8, emit=True, part=side + 'orb', tone=p.get('glow', 0) // 2))
        else:                                              # 갈라진 나뭇가지 지팡이 + 새싹 (생명술사)
            nx, ny = dirv(a2 + 90)
            cv.add(Capsule(*b0, *tip, 2.2, 1.8, 'wood', z=z - 0.5, tone=t, part=side + 'haft'))
            f1 = walk((tip[0] + nx * 5, tip[1] + ny * 5), a2, 9); f2 = walk((tip[0] - nx * 6, tip[1] - ny * 6), a2, 8)
            cv.add(Union([Capsule(*tip, *f1, 1.7, 1.1, 'wood'), Capsule(*tip, *f2, 1.7, 1.1, 'wood')], 'wood', smooth=1, z=z - 0.4, tone=t, part=side + 'fork', th=1.5))
            for q, r in ((f1, 0.5), (f2, -0.5)):
                cv.add(Ellipse(q[0], q[1], 3.2, 1.8, 'leaf', rot=r, z=z + 0.3, tone=t, part=side + 'sprout', th=1.5))
            oc = walk(tip, a2, 5)
            cv.add(Circle(*oc, item.get('orb_r', 4.4), item.get('orb', 'life'), z=z + 0.8, emit=True, part=side + 'orb', tone=p.get('glow', 0) // 2))
        J[side + 'tip'] = oc
    elif typ == 'talisman':                                # 손에 쥔 부적 세 장 (부채꼴)
        c = walk(ha, fa, 1)
        for k, ang in enumerate((-25, 5, 35)):
            aa = (a if grip is not None else 160) + ang
            q = walk(c, aa, 6)
            cv.add(Box(q[0], q[1], 2.2, 5.0, 'paper', rot=-D(aa), z=z + 5 + k * 0.1, tone=t, part=side + 'tl%d' % k, th=1.5, flat=0.6))
            cv.dot(*walk(c, aa, 6), ('gem_red', 2)); cv.dot(*walk(c, aa, 8), ('gem_red', 2))


# ---------------------------------------------------------------- 한 프레임 (rig.frame + 장식 훅)
def frame2(spec, p, fi=0, anim='idle'):
    cv = Canvas(128, 128)
    J = rig.skeleton(p, spec)
    run_extras(cv, J, p, fi, spec, 'back')
    if spec.get('cape'):
        rig.cape(cv, J, spec['cape'], p, trim=spec.get('cape_trim'), long=spec.get('cape_long', False))
    rig.body(cv, J, spec, p)
    for a in spec.get('armor', []):
        rig.armor(cv, J, a[0], a[1], a[2] if len(a) > 2 else None, spec)
    run_extras(cv, J, p, fi, spec, 'mid')
    rig.hair(cv, J, spec.get('hair'), spec.get('hair_mat', 'hair_brown'))
    hg = spec.get('headgear')
    if hg:
        rig.headgear(cv, J, hg[0], hg[1], hg[2] if len(hg) > 2 else None, hg[3] if len(hg) > 3 else None)
    run_extras(cv, J, p, fi, spec, 'head')
    held2(cv, J, 'n', spec.get('main'), p, fi)
    held2(cv, J, 'f', spec.get('off'), p, fi)
    run_extras(cv, J, p, fi, spec, 'front')
    g = p.get('glow', 0)
    em = spec.get('magic')
    if g and em:
        tip = J.get('ntip') or J['nha']
        if g >= 2:
            melee = spec.get('style') in ('melee', 'heavy', 'dual')
            rig.glow_orb(cv, tip[0], tip[1], (1.5 + g * 0.8) if melee else (2 + g * 1.6), em, z=95)
        for k in range(g + 1):
            ang = fi * 47 + k * 120
            rig.sparkle(cv, tip[0] + math.cos(D(ang)) * (7 + g * 2), tip[1] + math.sin(D(ang)) * (7 + g * 2), em, big=(k == 0 and g == 3))
    if spec.get('tier', 1) >= 3 and spec.get('aura'):
        for k in range(3):
            yy = 116 - ((fi * 9 + k * 23) % 60)
            xx = 62 + math.sin(D(fi * 60 + k * 130)) * 22
            rig.sparkle(cv, xx, yy, spec['aura'], big=(k == fi % 3))
    return cv.render()


def build(spec):
    A = anims2(spec.get('style', 'melee'))
    return [[frame2(spec, p, i, name) for i, p in enumerate(A[name])] for name in ('idle', 'walk', 'attack', 'skill')]


# ---------------------------------------------------------------- 직업 사양
WAR = dict(skin='skin', hair='spiky', hair_mat='hair_dark', top='cloth_red', pants='leather', boots='leather_dark', angry=True)
CLER = dict(skin='skin_tan', hair='short', hair_mat='hair_dark', top='cloth_white', pants='cloth_white', boots='leather', style='heal', magic='holy')


def S(base, **k):
    d = dict(base); d.update(k); return d


JOBS = {
    # ------------------------------------------------ 전사 계열 (빨강·강철 + 금)
    'war': S(WAR, tier=1, style='melee',
             armor=[('vest', 'leather'), ('belt', 'leather_dark', 'bronze')],
             head=['headband'],
             main=dict(type='sword', mat='steel', trim='bronze', len=26),
             off=dict(type='shield', mat='wood', rim='steel')),
    'knight': S(WAR, tier=2, style='melee', bulk=1.08,
                armor=[('chain', 'steel_dark'), ('plate', 'steel', 'gold'), ('belt', 'leather_dark', 'gold'), ('pauldrons', 'steel')],
                hair=None, headgear=('helm', 'steel'), head=['plume'],
                main=dict(type='sword', mat='steel', len=30),
                off=dict(type='kite', mat='cloth_red', rim='steel', emblem='gold'), magic='holy'),
    'berserker': S(WAR, tier=2, style='heavy', top='skin', long_sleeve=False, sleeve='skin', bulk=1.15, pants='leather_dark',
                   armor=[('belt', 'leather_dark', 'bronze')], mid=['strap', 'fur', 'bracers'], head=['paint'],
                   main=dict(type='bigaxe', mat='steel', len=32), magic='fire'),
    'paladin': S(WAR, tier=3, aura='holy', style='melee', bulk=1.1, top='cloth_white',
                 armor=[('chain', 'silver'), ('plate', 'silver', 'gold'), ('tabard', 'cloth_white', None), ('belt', 'leather_dark', 'gold'), ('pauldrons', 'silver', 'gold')],
                 mid=[('tcross', {})], hair=None, headgear=('helm', 'silver', 'gold'), head=[('plume', dict(mat='cloth_white'))],
                 cape='cloth_crimson', cape_trim='gold', cape_long=True,
                 main=dict(type='mace', mat='gold', haft='silver', len=24),
                 off=dict(type='tower', mat='silver', rim='gold', emblem='gold'), magic='holy'),
    'guardian': S(WAR, tier=3, aura='ice', style='melee', bulk=1.2, top='cloth_navy',
                  armor=[('chain', 'steel_dark'), ('plate', 'steel_dark', 'gold'), ('tabard', 'cloth_blue', 'gold'), ('belt', 'leather_dark', 'gold'), ('pauldrons', 'steel_dark', 'gold')],
                  hair=None, mid=['fur'], headgear=('greathelm', 'steel_dark'), visor=True, head=[('crest', dict(mat='cloth_blue')), 'visor'],
                  cape='cloth_navy', cape_trim='gold',
                  main=dict(type='sword', mat='steel', len=28),
                  off=dict(type='tower', mat='cloth_blue', rim='steel_dark', emblem='gold'), magic='ice'),
    'swordsaint': S(WAR, tier=3, aura='wind', style='dual', top='cloth_white', sleeve='cloth_white', pants='cloth_navy', boots='leather_dark',
                    long_sleeve=False, armor=[('vest', 'cloth_crimson', 'gold'), ('belt', 'cloth_red', 'gold')], mid=['bracers'], head=['paint'],
                    back=[('scarf', dict(mat='cloth_red'))],
                    main=dict(type='katana', mat='silver', len=38), off=dict(type='katana', mat='silver', len=34), magic='wind'),
    'warlord': S(WAR, tier=3, aura='fire', style='heavy', bulk=1.2, top='cloth_crimson',
                 armor=[('chain', 'steel_dark'), ('plate', 'steel_dark', 'gold'), ('belt', 'leather_dark', 'gold'), ('pauldrons', 'gold', 'gold')],
                 hair=None, mid=['fur'], headgear=('horned', 'steel_dark', 'bone'), head=['crown_spikes'], back=['bigcape'],
                 main=dict(type='bigaxe', mat='steel', haft='leather_dark', trim='gold', len=36, size=1.2), magic='fire'),
    # ------------------------------------------------ 성직자 계열 (흰색 + 금 · 신성빛)
    'cler': S(CLER, tier=1, armor=[('robe', 'cloth_white')], mid=['rope'],
              main=dict(type='staff', orb='holy', top='none', orb_r=3.4, len=40)),
    'healer': S(CLER, tier=2, magic='life', hair='bob', armor=[('robe', 'cloth_white', 'gold')], mid=[('stole', dict(mat='cloth_green', trim='gold')), 'rope'],
                headgear=('circlet', 'gold', None, 'gem_green'),
                main=dict(type='staff', orb='life', top='ring', trim='gold'), off=dict(type='tome', mat='cloth_green')),
    'judge': S(CLER, tier=2, top='cloth_gray', pants='cloth_gray', armor=[('robe', 'cloth_gray', 'gold')], mid=['sun', 'chain', 'scales'],
               headgear=('hood', 'cloth_ash'), style='melee',
               main=dict(type='flail', mat='gold', trim='gold', haft='leather_dark')),
    'archbishop': S(CLER, tier=3, aura='holy', armor=[('robe', 'cloth_white', 'gold')], mid=[('stole', dict(mat='cloth_green', trim='gold')), 'sun'],
                    headgear=('mitre', 'cloth_white', 'gold'), back=['halo'],
                    cape='cloth_white', cape_trim='gold', cape_long=True,
                    main=dict(type='staff', orb='holy', top='cross', trim='gold', haft='gold', len=48)),
    'lifebinder': S(CLER, tier=3, aura='life', magic='life', top='cloth_white', hair='long', armor=[('robe', 'cloth_white', 'cloth_forest')],
                    mid=[('stole', dict(mat='cloth_green')), 'vines', 'leaf_mantle'], head=['leaf_crown'],
                    cape='cloth_forest', cape_trim='leaf', cape_long=True,
                    main=dict(type='branch', orb='life', len=46)),
    'crusader': S(CLER, tier=3, aura='holy', style='melee', bulk=1.1, top='cloth_gray', pants='cloth_gray', boots='steel_dark',
                  armor=[('chain', 'steel_dark'), ('plate', 'steel', 'gold'), ('tabard', 'cloth_white', None), ('belt', 'leather_dark', 'gold'), ('pauldrons', 'steel', 'gold')],
                  mid=[('tcross', dict(mat='cloth_red')), 'chain'], headgear=('greathelm', 'steel', 'gold'), visor=True,
                  cape='cloth_crimson', cape_trim='gold',
                  main=dict(type='morningstar', mat='gold', haft='steel_dark'),
                  off=dict(type='kite', mat='cloth_white', rim='gold', emblem='cloth_red')),
    'exorcist': S(CLER, tier=3, aura='dark', magic='dark', top='cloth_plum', pants='cloth_plum', armor=[('robe', 'cloth_plum', 'gold')],
                  mid=['beads', 'talismans'], headgear=('hood', 'cloth_ash'),
                  cape='cloth_black', cape_trim='gold', cape_long=True,
                  main=dict(type='staff', orb='dark', top='ring', trim='gold', haft='leather_dark'), off=dict(type='talisman')),
}


def render(ids):
    os.makedirs(OUTDIR, exist_ok=True); os.makedirs(CHK, exist_ok=True)
    res = {}
    for jid in ids:
        rows = build(JOBS[jid])
        sh = sheet(rows)
        sh.save(os.path.join(OUTDIR, jid + '.png'))
        preview(sh, 3, bg=(52, 62, 40)).save(os.path.join(CHK, 'wc_%s_x3.png' % jid))
        res[jid] = rows
        print('ok', jid)
    return res


def contact(res=None):
    from PIL import Image
    order = list(JOBS)
    ims = []
    for jid in order:
        im = Image.open(os.path.join(OUTDIR, jid + '.png')).crop((0, 0, 128, 128))
        ims.append(im)
    out = Image.new('RGBA', (128 * 7, 128 * 2), (0, 0, 0, 0))
    for k, im in enumerate(ims):
        out.paste(im, ((k % 7) * 128, (k // 7) * 128))
    out = out.resize((out.width * 2, out.height * 2), Image.NEAREST)
    out.save(os.path.join(OUTDIR, '_war_cler_preview.png'))
    preview(Image.open(os.path.join(OUTDIR, '_war_cler_preview.png')), 1, bg=(52, 62, 40)).save(os.path.join(CHK, 'wc_contact.png'))


if __name__ == '__main__':
    ids = sys.argv[1:] or list(JOBS)
    if ids == ['contact']:
        contact()
    else:
        render(ids)
        if not sys.argv[1:]:
            contact()
