"""rig.py — 사람형 캐릭터 골격 · 자세 · 장비 (모든 직업이 같은 골격 · 같은 동작 → 일관성)

캔버스 128×128, 오른쪽을 봄 (게임에서 왼쪽을 볼 땐 좌우 반전).
비율: 키 약 88px (머리 지름 32px ≈ 2.6등신), 발바닥 y=118, 머리 꼭대기 y≈30. 위쪽 30px는 무기·모자·이펙트 여유.

각도 규칙: 0° = 아래로 곧게, + = 앞(오른쪽)으로 회전. 팔·다리는 (어깨→팔꿈치) 각도와 팔꿈치 굽힘.
층(z): 망토 5 · 먼 다리 12 · 먼 팔 14 · 먼 손 물건 16 · 다리(가까운) 22 · 몸통 30 · 갑옷 32~36 · 머리 50 · 머리카락 52 · 투구 54 · 가까운 팔 60 · 손 물건 62 · 손 64
먼 쪽(뒤쪽) 팔·다리는 tone -1 (한 단계 어둡게) — 깊이감.
"""
import math
from pxr import Canvas, Circle, Ellipse, Capsule, Box, Poly, Union, Cut

D = math.radians


def dirv(a):
    """각도(도) → 단위 벡터 (0° = 아래, + = 앞)"""
    r = D(a)
    return math.sin(r), math.cos(r)


def walk(p, a, l):
    dx, dy = dirv(a)
    return p[0] + dx * l, p[1] + dy * l


# ---------------------------------------------------------------- 자세
BASE = dict(bob=0, lean=0, head=0,
            nsh=10, nel=-30, fsh=-8, fel=-25,          # 가까운 팔 / 먼 팔
            nhip=6, nkn=-4, fhip=-6, fkn=-4,           # 가까운 다리 / 먼 다리
             glow=0, dx=0)


def pose(**k):
    p = dict(BASE); p.update(k); return p


def anims(style):
    """동작 4종 × 4프레임. style: melee · heavy · dual · bow · xbow · caster · heal · unarmed
    팔: 위팔 각도 sh, 아래팔 = sh - el (el 음수 = 앞으로 굽힘). 무기: wg 가 있으면 칼날 각도 = 아래팔 + wg, 없으면 쉬는 각도(rest)"""
    idle = [pose(bob=0), pose(bob=1, nsh=8, fsh=-6), pose(bob=1, nsh=8, fsh=-6), pose(bob=0)]
    walk_ = [pose(nhip=26, nkn=-6, fhip=-22, fkn=-28, nsh=-14, fsh=14, bob=0),
             pose(nhip=6, nkn=-30, fhip=2, fkn=-2, nsh=0, fsh=0, bob=-2),
             pose(nhip=-22, nkn=-28, fhip=26, fkn=-6, nsh=18, fsh=-16, bob=0),
             pose(nhip=2, nkn=-2, fhip=6, fkn=-30, nsh=0, fsh=0, bob=-2)]
    if style in ('melee', 'dual', 'unarmed'):
        atk = [pose(lean=-8, nsh=-150, nel=-30, fsh=20, fel=-40, nhip=14, fhip=-14, bob=1, wg=-40),
               pose(lean=4, nsh=150, nel=-10, fsh=-10, nhip=18, fhip=-18, dx=3, wg=-10),
               pose(lean=14, nsh=82, nel=-4, fsh=-36, nhip=24, nkn=-14, fhip=-24, dx=6, bob=2, wg=-28),
               pose(lean=4, nsh=40, nel=-30, fsh=-10, nhip=10, fhip=-10, dx=2, wg=60)]
        skl = [pose(lean=-12, nsh=-160, nel=-20, fsh=-60, fel=-50, nhip=16, nkn=-20, fhip=-16, fkn=-20, bob=4, glow=1, wg=-30),
               pose(lean=-4, nsh=172, nel=0, fsh=150, fel=-20, nhip=10, fhip=-10, bob=-3, glow=2, wg=0),
               pose(lean=16, nsh=72, nel=-8, fsh=40, fel=-20, nhip=26, nkn=-16, fhip=-26, dx=7, bob=3, glow=3, wg=-30),
               pose(lean=6, nsh=40, nel=-30, fsh=0, nhip=10, fhip=-10, dx=3, glow=1, wg=60)]
        if style == 'dual':
            for f in atk + skl:
                f['fsh'] = f['nsh'] - 25; f['fel'] = f['nel']; f['fwg'] = f['wg']
    elif style == 'heavy':
        atk = [pose(lean=-12, nsh=-150, nel=-30, fsh=-140, fel=-30, nhip=16, nkn=-12, fhip=-16, bob=2, wg=-40),
               pose(lean=-2, nsh=170, nel=-6, fsh=176, fel=-6, bob=-1, wg=-6),
               pose(lean=18, nsh=70, nel=-10, fsh=64, fel=-10, nhip=26, nkn=-18, fhip=-26, dx=7, bob=4, wg=-30),
               pose(lean=8, nsh=40, nel=-20, fsh=34, fel=-20, nhip=12, fhip=-12, dx=3, bob=1, wg=50)]
        skl = [pose(lean=-14, nsh=-150, nel=-40, fsh=-140, fel=-40, nhip=20, nkn=-24, fhip=-20, fkn=-24, bob=5, glow=1, wg=-40),
               pose(lean=0, nsh=176, nel=-4, fsh=180, fel=-4, bob=-4, glow=2, wg=0),
               pose(lean=20, nsh=60, nel=-6, fsh=56, fel=-6, nhip=28, nkn=-20, fhip=-28, dx=8, bob=5, glow=3, wg=-36),
               pose(lean=8, nsh=40, nel=-20, fsh=34, fel=-20, nhip=12, fhip=-12, dx=3, glow=1, wg=50)]
    elif style in ('bow', 'xbow'):
        hold = dict(nsh=84, nel=-4, fsh=70, fel=150)          # 겨눔: 앞팔 쭉 · 뒷팔 당김(아래팔이 뒤로)
        atk = [pose(lean=-2, nsh=60, nel=-20, fsh=40, fel=60, nhip=12, fhip=-12, draw=0),
               pose(lean=-4, **hold, nhip=14, fhip=-14, draw=1),
               pose(lean=-8, nsh=86, nel=-4, fsh=60, fel=100, nhip=14, fhip=-14, dx=-2, draw=0, shot=1),
               pose(lean=-2, nsh=50, nel=-20, fsh=30, fel=-20, nhip=10, fhip=-10, draw=0)]
        skl = [pose(lean=-8, nsh=120, nel=-4, fsh=104, fel=150, nhip=18, nkn=-16, fhip=-18, fkn=-16, bob=3, glow=1, draw=1),
               pose(lean=-12, nsh=132, nel=-4, fsh=116, fel=156, nhip=18, fhip=-18, bob=1, glow=2, draw=1),
               pose(lean=-14, nsh=128, nel=-4, fsh=100, fel=100, nhip=18, fhip=-18, dx=-3, glow=3, draw=0, shot=1),
               pose(lean=-4, nsh=60, nel=-20, fsh=40, fel=-20, nhip=10, fhip=-10, glow=1, draw=0)]
        for f in idle + walk_: f.setdefault('draw', 0)
    else:  # caster · heal (지팡이 · 책)
        atk = [pose(lean=-4, nsh=-40, nel=-60, fsh=30, fel=-60, nhip=10, fhip=-10, glow=1),
               pose(lean=4, nsh=60, nel=-20, fsh=50, fel=-60, nhip=12, fhip=-12, glow=2, wg=70),
               pose(lean=10, nsh=92, nel=-4, fsh=60, fel=-60, nhip=16, fhip=-16, dx=3, glow=3, wg=60),
               pose(lean=2, nsh=40, nel=-30, fsh=20, fel=-40, nhip=8, fhip=-8, glow=1)]
        skl = [pose(lean=-6, nsh=-30, nel=-80, fsh=-40, fel=-80, nhip=12, nkn=-14, fhip=-12, fkn=-14, bob=3, glow=1),
               pose(lean=-8, nsh=160, nel=-4, fsh=150, fel=-10, bob=-3, glow=2, wg=10),
               pose(lean=6, nsh=150, nel=-4, fsh=140, fel=-6, bob=-4, glow=3, wg=10),
               pose(lean=0, nsh=20, nel=-30, fsh=-10, fel=-30, glow=1)]
    return {'idle': idle, 'walk': walk_, 'attack': atk, 'skill': skl}


# ---------------------------------------------------------------- 골격 위치 계산
def skeleton(p, spec):
    sc = spec.get('scale', 1.0)
    hip = (62 + p['dx'], 88 + p['bob'] * 1.0)
    tl = 21 * sc
    neck = walk(hip, 180 - p['lean'], tl)                      # 몸통은 위로
    hd = walk(neck, 180 - p['lean'] - p['head'] * 0.5, 15)
    head = (hd[0] + 2, hd[1])
    lr = D(p['lean'])
    nsh = (neck[0] + 3 * math.cos(lr) + 1, neck[1] + 4)
    fsh = (neck[0] - 5 * math.cos(lr), neck[1] + 3)
    ua, fa = 11 * sc, 10 * sc
    nel = walk(nsh, p['nsh'], ua); nha = walk(nel, p['nsh'] - p['nel'], fa)
    fel = walk(fsh, p['fsh'], ua); fha = walk(fel, p['fsh'] - p['fel'], fa)
    th, sh = 12 * sc, 12 * sc
    nhp = (hip[0] + 3, hip[1] + 1); fhp = (hip[0] - 4, hip[1])
    nkn = walk(nhp, p['nhip'], th); nft = walk(nkn, p['nhip'] + p['nkn'], sh)
    fkn = walk(fhp, p['fhip'], th); fft = walk(fkn, p['fhip'] + p['fkn'], sh)
    # 발이 땅(118)보다 아래로 가지 않게 몸 전체를 올림
    low = max(nft[1], fft[1]) + 4
    lift = min(0, 118 - low) if p['bob'] <= 0 else min(0, 118 + p['bob'] * 0 - low)
    if low > 118:
        lift = 118 - low
    J = dict(hip=hip, neck=neck, head=head, nsh=nsh, fsh=fsh, nel=nel, nha=nha, fel=fel, fha=fha,
             nhp=nhp, fhp=fhp, nkn=nkn, nft=nft, fkn=fkn, fft=fft)
    if lift:
        J = {k: (v[0], v[1] + lift) for k, v in J.items()}
    # 손 각도 (팔뚝 방향)
    J['nfa'] = math.degrees(math.atan2(J['nha'][0] - J['nel'][0], J['nha'][1] - J['nel'][1]))
    J['ffa'] = math.degrees(math.atan2(J['fha'][0] - J['fel'][0], J['fha'][1] - J['fel'][1]))
    J['lean'] = p['lean']
    return J


# ---------------------------------------------------------------- 몸
def body(cv, J, spec, p):
    skin = spec.get('skin', 'skin')
    top = spec.get('top', 'cloth_red')           # 윗옷 (몸통 · 팔)
    sleeve = spec.get('sleeve', top)
    pants = spec.get('pants', 'leather')
    boots = spec.get('boots', 'leather_dark')
    glove = spec.get('glove', skin)
    bulk = spec.get('bulk', 1.0)                  # 체격 (탱커 1.15 · 마법사 0.92)
    lean = D(J['lean'])
    # 다리 (먼 쪽 먼저)
    for side, z, t in (('f', 12, -1), ('n', 22, 0)):
        hp, kn, ft = J[side + 'hp'], J[side + 'kn'], J[side + 'ft']
        cv.add(Capsule(*hp, *kn, 5.2 * bulk, 4.6 * bulk, pants, z=z, tone=t, part=side + 'leg'))
        cv.add(Capsule(*kn, ft[0], ft[1] - 2, 4.6 * bulk, 4.2 * bulk, boots, z=z + 1, tone=t, part=side + 'leg'))
        cv.add(Ellipse(ft[0] + 2.5, ft[1] + 0.5, 5.6, 3.4, boots, z=z + 2, tone=t, part=side + 'leg', th=3))
    # 몸통
    hip, neck = J['hip'], J['neck']
    cx, cy = (hip[0] + neck[0]) / 2, (hip[1] + neck[1]) / 2
    cv.add(Box(cx, cy, 10.5 * bulk, 12.5, top, rot=lean, rr=6, z=30, part='torso', th=9))
    cv.add(Ellipse(hip[0] + 0.5, hip[1] - 1, 10 * bulk, 6.5, pants, z=29, part='torso', th=6))
    # 팔 (먼 팔은 몸 뒤)
    for side, z, t in (('f', 14, -1), ('n', 60, 0)):
        sh, el, ha = J[side + 'sh'], J[side + 'el'], J[side + 'ha']
        cv.add(Capsule(*sh, *el, 4.4 * bulk, 3.9 * bulk, sleeve, z=z, tone=t, part=side + 'arm'))
        cv.add(Capsule(*el, *ha, 3.9 * bulk, 3.4 * bulk, sleeve if spec.get('long_sleeve', True) else skin, z=z + 1, tone=t, part=side + 'arm'))
        cv.add(Circle(*ha, 3.6 * bulk, glove, z=z + 4, tone=t, part=side + 'hand', th=3))
    # 머리 · 얼굴
    hx, hy = J['head']
    cv.add(Circle(hx, hy, 15.5, skin, z=50, part='head', th=13))
    cv.add(Ellipse(hx + 12.5, hy + 3, 3.2, 4.2, skin, z=50.5, part='head', th=3))   # 볼 · 코 쪽 돌출 (3/4 얼굴)
    face(cv, hx, hy, spec)


def face(cv, hx, hy, spec):
    eye = spec.get('eye', 'ui_ink')
    if spec.get('visor'):
        return
    # 3/4 오른쪽 얼굴: 가까운 눈(크게) · 먼 눈(작게, 안쪽)
    ex, ey = int(round(hx + 9)), int(round(hy + 1))
    for dx in range(2):
        for dy in range(4):
            cv.dot(ex + dx, ey + dy, (eye, 1))
    cv.dot(ex, ey, (255, 255, 255))
    fx = ex - 7
    for dy in range(4):
        cv.dot(fx, ey + dy, (eye, 1))
    cv.dot(fx, ey, (235, 235, 245))
    # 눈썹 (화남 · 결의)
    br = spec.get('brow', 'hair_black')
    if spec.get('angry'):
        cv.dot(ex - 1, ey - 2, (br, 1)); cv.dot(ex, ey - 2, (br, 1)); cv.dot(ex + 1, ey - 1, (br, 1))
    # 입
    cv.dot(ex - 1, ey + 7, ('skin', 1)); cv.dot(ex, ey + 7, ('skin', 1))


# ---------------------------------------------------------------- 머리카락 · 머리 장식
def hair(cv, J, style, mat):
    """머리카락 = 머리를 1~2px 덮는 모자 모양 + 스타일별 덩어리, 얼굴(앞 아래) 부분은 비움"""
    hx, hy = J['head']
    if style in (None, 'bald'):
        return
    cap = Circle(hx - 1.5, hy - 2.5, 16.6, mat)
    sh = [cap]
    if style == 'short':
        sh += [Circle(hx - 12, hy - 1, 6, mat)]
    elif style == 'spiky':
        sh += [Poly([(hx - 12, hy - 10), (hx - 23, hy - 15), (hx - 13, hy - 18)], mat),
               Poly([(hx - 8, hy - 15), (hx - 12, hy - 27), (hx + 0, hy - 18)], mat),
               Poly([(hx + 1, hy - 17), (hx + 6, hy - 26), (hx + 9, hy - 15)], mat),
               Poly([(hx - 14, hy - 2), (hx - 22, hy - 2), (hx - 15, hy + 5)], mat)]
    elif style == 'long':
        sh += [Capsule(hx - 10, hy - 2, hx - 12, hy + 22, 8.5, 6.5, mat)]
    elif style == 'pony':
        sh += [Circle(hx - 15, hy - 9, 4.5, mat), Capsule(hx - 17, hy - 8, hx - 24, hy + 12, 4.2, 2.6, mat)]
    elif style == 'bob':
        sh += [Capsule(hx - 8, hy - 2, hx - 7, hy + 10, 10, 8, mat), Capsule(hx + 10, hy - 4, hx + 11, hy + 8, 4, 3, mat)]
    elif style == 'mohawk':
        sh = [Circle(hx - 1.5, hy - 2.5, 15.9, mat), Poly([(hx - 14, hy - 8), (hx - 6, hy - 24), (hx + 6, hy - 22), (hx + 10, hy - 13)], mat)]
    face = Poly([(hx - 1, hy - 7), (hx + 7, hy - 10), (hx + 22, hy - 9), (hx + 22, hy + 24), (hx - 6, hy + 24), (hx - 4, hy + 4)], mat)
    cv.add(Cut(Union(sh, mat, smooth=2.5), face, z=52, part='hair', th=10))
    # 앞머리 (이마 위 뾰족 두 가닥)
    if style not in ('mohawk',):
        cv.add(Poly([(hx - 1, hy - 8), (hx + 8, hy - 13), (hx + 15, hy - 9), (hx + 11, hy - 8), (hx + 9, hy - 3), (hx + 6, hy - 7), (hx + 2, hy - 2)], mat, z=52.5, part='hair', th=4))


def headgear(cv, J, kind, mat, trim=None, gem=None):
    hx, hy = J['head']
    z = 54
    if kind == 'helm':          # 둥근 투구 + 코 가리개
        cv.add(Cut(Circle(hx - 1, hy - 3, 17.5, mat), Box(hx + 11, hy + 8, 12, 9, mat), z=z, part='helm', th=12))
        cv.add(Box(hx + 12, hy + 2, 1.8, 6, mat, z=z + 1, part='helm', th=2))
        if trim: cv.add(Capsule(hx - 17, hy - 2, hx + 15, hy - 4, 2.2, 2.2, trim, z=z + 1, part='helm_t'))
    elif kind == 'greathelm':   # 통투구 (얼굴 가림, 눈 틈)
        cv.add(Box(hx, hy - 1, 16.5, 17, mat, rr=8, z=z, part='helm', th=13))
        cv.add(Box(hx + 8, hy + 1, 9, 1.4, 'ui_ink', z=z + 1, part='slit', th=1, noline=True))
        if trim:
            cv.add(Box(hx + 3, hy - 1, 1.8, 15, trim, z=z + 1, part='helm_t', th=2))
            cv.add(Capsule(hx - 15, hy - 11, hx + 14, hy - 12, 2, 2, trim, z=z + 1, part='helm_t'))
    elif kind == 'horned':      # 뿔 투구
        cv.add(Cut(Circle(hx - 1, hy - 3, 17.5, mat), Box(hx + 11, hy + 8, 12, 9, mat), z=z, part='helm', th=12))
        cv.add(Union([Capsule(hx - 12, hy - 14, hx - 22, hy - 26, 4.5, 2, trim or 'bone'), Capsule(hx - 22, hy - 26, hx - 18, hy - 34, 2, 1, trim or 'bone')], trim or 'bone', z=z - 1, part='horn'))
        cv.add(Union([Capsule(hx + 8, hy - 15, hx + 16, hy - 27, 4.5, 2, trim or 'bone'), Capsule(hx + 16, hy - 27, hx + 12, hy - 35, 2, 1, trim or 'bone')], trim or 'bone', z=z + 1, part='horn2'))
    elif kind == 'hood':
        cv.add(Cut(Union([Circle(hx - 2, hy - 2, 18, mat), Poly([(hx - 18, hy), (hx - 16, hy + 18), (hx + 4, hy + 16)], mat)], mat, smooth=4),
                   Circle(hx + 8, hy + 5, 12.5, mat), z=z, part='hood', th=10, flat=0.2))
    elif kind == 'wizard':      # 고깔 모자
        cv.add(Ellipse(hx + 1, hy - 12, 23, 5.5, mat, rot=-0.08, z=z, part='hat', th=4, flat=0.3))
        cv.add(Union([Poly([(hx - 14, hy - 13), (hx + 14, hy - 15), (hx - 2, hy - 44)], mat), Capsule(hx - 2, hy - 44, hx - 14, hy - 50, 3, 1.2, mat)], mat, smooth=3, z=z + 1, part='hat2', th=8))
        if trim: cv.add(Capsule(hx - 13, hy - 16, hx + 13, hy - 18, 2.4, 2.4, trim, z=z + 2, part='hat_t'))
        if gem: cv.add(Circle(hx + 2, hy - 18, 3, gem, z=z + 3, part='gem', emit=True))
    elif kind == 'mitre':       # 주교관
        cv.add(Poly([(hx - 12, hy - 12), (hx + 12, hy - 13), (hx + 9, hy - 36), (hx + 1, hy - 42), (hx - 9, hy - 35)], mat, z=z, part='hat', th=8, flat=0.2))
        if trim:
            cv.add(Box(hx + 0.5, hy - 26, 1.6, 13, trim, z=z + 1, part='hat_t'))
            cv.add(Capsule(hx - 11, hy - 14, hx + 11, hy - 15, 2.3, 2.3, trim, z=z + 1, part='hat_t2'))
    elif kind == 'circlet':
        cv.add(Capsule(hx - 15, hy - 7, hx + 14, hy - 9, 1.8, 1.8, mat, z=z, part='circ'))
        if gem: cv.add(Circle(hx + 12, hy - 9, 2.4, gem, z=z + 1, emit=True, part='gem'))
    elif kind == 'bandana':
        cv.add(Cut(Circle(hx - 2, hy - 6, 16, mat), Box(hx + 4, hy + 6, 20, 10, mat), z=z, part='band', th=10, flat=0.3))
        cv.add(Capsule(hx - 15, hy - 6, hx - 24, hy + 2, 3, 2, mat, z=z - 1, part='band2'))
    elif kind == 'cowl':        # 그림자 두건 (얼굴 그늘)
        cv.add(Cut(Union([Circle(hx - 2, hy - 3, 18.5, mat), Poly([(hx - 18, hy + 2), (hx - 20, hy + 20), (hx + 6, hy + 16)], mat)], mat, smooth=4),
                   Circle(hx + 9, hy + 5, 11.5, mat), z=z, part='hood', th=10, flat=0.2))
        cv.add(Poly([(hx + 1, hy + 9), (hx + 17, hy + 6), (hx + 15, hy + 15), (hx + 3, hy + 16)], mat, z=z + 1, part='mask', th=4, tone=-1))


# ---------------------------------------------------------------- 몸 장비
def armor(cv, J, kind, mat, trim=None, spec=None):
    hip, neck = J['hip'], J['neck']; lean = D(J['lean'])
    cx, cy = (hip[0] + neck[0]) / 2, (hip[1] + neck[1]) / 2
    bulk = (spec or {}).get('bulk', 1.0)
    if kind == 'plate':
        cv.add(Box(cx + 1, cy - 2, 11 * bulk, 10.5, mat, rot=lean, rr=7, z=32, part='chest', th=9))
        cv.add(Box(cx + 1, cy + 9, 10 * bulk, 3.6, mat, rot=lean, rr=2, z=33, part='fauld', th=3))
        if trim:
            cv.add(Capsule(cx - 8, cy - 11, cx + 10, cy - 12, 1.6, 1.6, trim, z=33.5, part='trim'))
            cv.add(Box(cx + 2, cy - 1, 1.5, 8, trim, rot=lean, z=33.5, part='trim2'))
    elif kind == 'chain':
        cv.add(Box(cx, cy - 1, 11 * bulk, 12, mat, rot=lean, rr=6, z=31, part='chest', th=9))
    elif kind == 'vest':
        cv.add(Box(cx + 1, cy - 1, 10 * bulk, 10.5, mat, rot=lean, rr=5, z=32, part='chest', th=8))
        if trim: cv.add(Capsule(neck[0] + 4, neck[1] + 2, hip[0] + 6, hip[1] - 4, 1.4, 1.4, trim, z=33, part='trim'))
    elif kind == 'robe':        # 발목까지 오는 긴 옷
        nf, ff = J['nft'], J['fft']
        bot = max(nf[1], ff[1]) - 3
        cv.add(Poly([(neck[0] - 8, neck[1] + 3), (neck[0] + 9, neck[1] + 3), (hip[0] + 15, bot), (hip[0] + 3, bot + 2), (hip[0] - 13, bot)], mat, z=31, part='robe', th=9, flat=0.25))
        if trim:
            cv.add(Capsule(hip[0] - 12, bot - 1, hip[0] + 14, bot - 1, 1.8, 1.8, trim, z=32, part='trim'))
            cv.add(Capsule(neck[0] + 3, neck[1] + 4, hip[0] + 5, bot - 2, 1.5, 1.5, trim, z=32, part='trim2'))
    elif kind == 'tabard':
        cv.add(Poly([(neck[0] - 5, neck[1] + 4), (neck[0] + 7, neck[1] + 4), (hip[0] + 9, hip[1] + 14), (hip[0] - 5, hip[1] + 14)], mat, z=34, part='tabard', th=6, flat=0.4))
        if trim: cv.add(Box((neck[0] + hip[0]) / 2 + 2, (neck[1] + hip[1]) / 2 + 4, 2.2, 2.6, trim, z=35, part='emblem', th=2))
    elif kind == 'belt':
        cv.add(Capsule(hip[0] - 10, hip[1] - 5, hip[0] + 11, hip[1] - 6, 2.2, 2.2, mat, z=36, part='belt'))
        cv.add(Box(hip[0] + 7, hip[1] - 6, 2.4, 2.4, trim or 'gold', z=37, part='buckle', th=2))
    elif kind == 'pauldrons':
        cv.add(Ellipse(J['nsh'][0] + 1, J['nsh'][1] - 1, 7.5 * bulk, 6, mat, z=62, part='npaul', th=6))
        cv.add(Ellipse(J['fsh'][0] - 1, J['fsh'][1] - 1, 6.5 * bulk, 5.5, mat, z=15, part='fpaul', th=5, tone=-1))
        if trim: cv.add(Capsule(J['nsh'][0] - 6, J['nsh'][1] + 3, J['nsh'][0] + 7, J['nsh'][1] + 2, 1.4, 1.4, trim, z=63, part='npaul_t'))
    elif kind == 'scarf':
        cv.add(Union([Capsule(neck[0] - 7, neck[1] + 2, neck[0] + 8, neck[1] + 2, 3.6, 3.6, mat), Capsule(neck[0] - 6, neck[1] + 3, neck[0] - 18, neck[1] + 12, 3, 2, mat)], mat, z=40, part='scarf', th=3, flat=0.3))
    elif kind == 'quiver':
        cv.add(Capsule(neck[0] - 10, neck[1] - 4, hip[0] - 8, hip[1] - 2, 4, 3.6, mat, z=8, part='quiver'))
        for i in range(3):
            cv.add(Capsule(neck[0] - 12 + i * 2, neck[1] - 6, neck[0] - 14 + i * 2, neck[1] - 13, 0.8, 0.8, 'wood', z=7, part='arrows'))
            cv.add(Poly([(neck[0] - 15 + i * 2, neck[1] - 13), (neck[0] - 12 + i * 2, neck[1] - 13), (neck[0] - 13.5 + i * 2, neck[1] - 18)], trim or 'cloth_white', z=7.5, part='fletch'))


def cape(cv, J, mat, p, trim=None, long=False):
    neck, hip = J['neck'], J['hip']
    sway = {0: 0, 1: 2, 2: 4, 3: 2}.get(p.get('glow', 0), 0) + p['dx'] * 0.6
    bot = hip[1] + (20 if long else 12)
    pts = [(neck[0] - 6, neck[1] + 1), (neck[0] + 4, neck[1] + 2), (hip[0] - 2, bot), (hip[0] - 14 - sway, bot + 1), (hip[0] - 20 - sway, bot - 6)]
    cv.add(Poly(pts, mat, z=5, part='cape', th=7, flat=0.45, tone=-1))
    if trim:
        cv.add(Capsule(hip[0] - 19 - sway, bot - 5, hip[0] - 3, bot, 1.4, 1.4, trim, z=6, part='cape_t'))


# ---------------------------------------------------------------- 무기 · 손 물건
def held(cv, J, side, item, p):
    """side = 'n'(가까운 손) / 'f'(먼 손). item = dict(type, mat, ...). 무기 방향 = 팔뚝 방향 + grip"""
    if not item:
        return
    ha = J[side + 'ha']; fa = J[side + 'fa']
    z = 62 if side == 'n' else 16
    if side == 'f' and item['type'] in ('shield', 'kite', 'tower', 'tome'):
        z = 40
    t = 0 if side == 'n' else -1
    grip = p.get('wg' if side == 'n' else 'fwg')
    typ = item['type']
    m = item.get('mat', 'steel'); h = item.get('hilt', 'leather_dark'); tr = item.get('trim', 'gold')
    # 기본: 칼끝이 위를 향해 들고 있음 (팔뚝 방향 반대 + 약간 앞)
    a = item.get('rest', 150) if grip is None else (fa + grip)
    if typ in ('sword', 'greatsword', 'axe', 'greataxe', 'mace', 'hammer', 'dagger', 'spear', 'scythe'):
        L = item.get('len', {'sword': 26, 'greatsword': 36, 'axe': 24, 'greataxe': 32, 'mace': 22, 'hammer': 30, 'dagger': 14, 'spear': 44, 'scythe': 40}[typ])
        back = {'greatsword': 7, 'greataxe': 10, 'hammer': 10, 'spear': 14, 'scythe': 14}.get(typ, 4)
        b0 = walk(ha, a + 180, back)
        tip = walk(ha, a, L)
        if typ in ('sword', 'greatsword', 'dagger'):
            w = {'sword': 2.6, 'greatsword': 3.8, 'dagger': 2.2}[typ]
            base = walk(ha, a, 5)
            nx, ny = dirv(a + 90)
            cv.add(Poly([(base[0] + nx * w, base[1] + ny * w), (tip[0] + nx * w * 0.6, tip[1] + ny * w * 0.6), walk(tip, a, w * 1.4), (tip[0] - nx * w * 0.6, tip[1] - ny * w * 0.6), (base[0] - nx * w, base[1] - ny * w)], m, z=z, tone=t, part=side + 'blade', th=w, gloss=True))
            gx, gy = dirv(a + 90)
            gw = {'sword': 7, 'greatsword': 9, 'dagger': 4}[typ]
            cv.add(Capsule(base[0] + gx * gw, base[1] + gy * gw, base[0] - gx * gw, base[1] - gy * gw, 1.9, 1.9, tr, z=z + 0.5, tone=t, part=side + 'guard'))
            cv.add(Capsule(*b0, *base, 1.8, 1.8, h, z=z - 0.5, tone=t, part=side + 'grip'))
            cv.add(Circle(*walk(b0, a + 180, 1), 2.2, tr, z=z - 0.4, tone=t, part=side + 'pommel'))
        elif typ in ('axe', 'greataxe'):
            cv.add(Capsule(*b0, *tip, 1.9, 1.9, item.get('haft', 'wood'), z=z - 0.5, tone=t, part=side + 'haft'))
            hd = walk(ha, a, L - 4)
            nx, ny = dirv(a - 90)            # 날은 앞쪽
            s = 1.0 if typ == 'axe' else 1.35
            pts = [walk(hd, a, 5 * s), (hd[0] + nx * 13 * s + dirv(a)[0] * 7 * s, hd[1] + ny * 13 * s + dirv(a)[1] * 7 * s),
                   (hd[0] + nx * 15 * s, hd[1] + ny * 15 * s), (hd[0] + nx * 13 * s - dirv(a)[0] * 8 * s, hd[1] + ny * 13 * s - dirv(a)[1] * 8 * s), walk(hd, a, -6 * s)]
            cv.add(Poly(pts, m, z=z, tone=t, part=side + 'axe', th=4, gloss=True))
            if typ == 'greataxe':
                bx, by = dirv(a + 90)
                cv.add(Poly([walk(hd, a, 4), (hd[0] + bx * 9 + dirv(a)[0] * 4, hd[1] + by * 9 + dirv(a)[1] * 4), (hd[0] + bx * 10 - dirv(a)[0] * 5, hd[1] + by * 10 - dirv(a)[1] * 5), walk(hd, a, -5)], m, z=z, tone=t, part=side + 'axe2', th=3, gloss=True))
        elif typ in ('mace', 'hammer'):
            cv.add(Capsule(*b0, *tip, 1.9, 1.9, item.get('haft', 'wood'), z=z - 0.5, tone=t, part=side + 'haft'))
            if typ == 'mace':
                cv.add(Circle(*tip, 6, m, z=z, tone=t, part=side + 'head', gloss=True))
                for k in range(4):
                    sx, sy = dirv(a + 45 + k * 90)
                    cv.add(Poly([(tip[0] + sx * 5 + sy * 2, tip[1] + sy * 5 - sx * 2), (tip[0] + sx * 9, tip[1] + sy * 9), (tip[0] + sx * 5 - sy * 2, tip[1] + sy * 5 + sx * 2)], m, z=z + 0.2, tone=t, part=side + 'spk%d' % k, th=2))
            else:
                nx, ny = dirv(a + 90)
                cv.add(Box(tip[0], tip[1], 6, 10, m, rot=-D(a), rr=2, z=z, tone=t, part=side + 'head', th=6, gloss=True))
                if item.get('trim'): cv.add(Box(tip[0], tip[1], 6.4, 2, tr, rot=-D(a), z=z + 0.3, tone=t, part=side + 'band'))
        elif typ == 'spear':
            cv.add(Capsule(*b0, *tip, 1.6, 1.6, item.get('haft', 'wood'), z=z - 0.5, tone=t, part=side + 'haft'))
            nx, ny = dirv(a + 90)
            cv.add(Poly([(tip[0] + nx * 3.5, tip[1] + ny * 3.5), walk(tip, a, 12), (tip[0] - nx * 3.5, tip[1] - ny * 3.5)], m, z=z, tone=t, part=side + 'tip', th=3, gloss=True))
        elif typ == 'scythe':
            cv.add(Capsule(*b0, *tip, 1.7, 1.7, item.get('haft', 'wood'), z=z - 0.5, tone=t, part=side + 'haft'))
            nx, ny = dirv(a - 90)
            cv.add(Poly([tip, (tip[0] + nx * 18 + dirv(a)[0] * 2, tip[1] + ny * 18 + dirv(a)[1] * 2), (tip[0] + nx * 22 - dirv(a)[0] * 8, tip[1] + ny * 22 - dirv(a)[1] * 8),
                         (tip[0] + nx * 10 - dirv(a)[0] * 2, tip[1] + ny * 10 - dirv(a)[1] * 2), walk(tip, a, -4)], m, z=z, tone=t, part=side + 'blade', th=3, gloss=True))
    elif typ == 'staff':
        a2 = item.get('rest', 172) if grip is None else a
        L = item.get('len', 40)
        b0 = walk(ha, a2 + 180, 16); tip = walk(ha, a2, L - 16)
        cv.add(Capsule(*b0, *tip, 2, 1.8, item.get('haft', 'wood'), z=z - 0.5, tone=t, part=side + 'haft'))
        orb = item.get('orb', 'gem_blue'); top = item.get('top', 'claw')
        if top == 'claw':
            for k in (-1, 1):
                nx, ny = dirv(a2 + 90 * k)
                cv.add(Capsule(tip[0] + nx * 2, tip[1] + ny * 2, *walk((tip[0] + nx * 6, tip[1] + ny * 6), a2, 9), 1.5, 1, item.get('trim', 'gold'), z=z + 0.6, tone=t, part=side + 'claw%d' % k))
        elif top == 'ring':
            cv.add(Cut(Circle(*walk(tip, a2, 7), 8.5, item.get('trim', 'gold')), Circle(*walk(tip, a2, 7), 5.5, 'gold'), z=z + 0.6, tone=t, part=side + 'ring', th=2))
        elif top == 'cross':
            c = walk(tip, a2, 6)
            cv.add(Capsule(*tip, *walk(tip, a2, 13), 2, 2, item.get('trim', 'gold'), z=z + 0.6, tone=t, part=side + 'cross'))
            nx, ny = dirv(a2 + 90)
            cv.add(Capsule(c[0] + nx * 6, c[1] + ny * 6, c[0] - nx * 6, c[1] - ny * 6, 2, 2, item.get('trim', 'gold'), z=z + 0.6, tone=t, part=side + 'cross2'))
        elif top == 'hourglass':
            c = walk(tip, a2, 7)
            cv.add(Box(c[0], c[1], 6, 8, item.get('trim', 'gold'), rot=-D(a2), rr=1, z=z + 0.2, tone=t, part=side + 'frame', th=2))
        oc = walk(tip, a2, 7 if top != 'cross' else 3)
        if top != 'cross':
            cv.add(Circle(*oc, item.get('orb_r', 4.6), orb, z=z + 0.8 if top != 'ring' else z + 0.7, part=side + 'orb', emit=True, tone=p.get('glow', 0) // 2))
        J[side + 'tip'] = oc
    elif typ == 'wand':
        tip = walk(ha, a, 16)
        cv.add(Capsule(*walk(ha, a + 180, 3), *tip, 1.5, 1.2, item.get('haft', 'wood'), z=z - 0.5, tone=t, part=side + 'wand'))
        cv.add(Circle(*tip, 2.6, item.get('orb', 'fire'), z=z + 0.6, emit=True, part=side + 'orb'))
        J[side + 'tip'] = tip
    elif typ == 'tome':
        c = walk(ha, fa, 2)
        cv.add(Box(c[0] + 1, c[1] - 3, 7, 8.5, item.get('mat', 'cloth_crimson'), rot=0.15, rr=1.5, z=z + 5, tone=t, part=side + 'tome', th=4))
        cv.add(Box(c[0] + 2, c[1] - 3, 5.2, 7, 'cloth_white', rot=0.15, rr=1, z=z + 4.5, tone=t, part=side + 'pages', th=3))
        cv.add(Circle(c[0] + 1, c[1] - 3, 2.2, item.get('trim', 'gold'), z=z + 5.5, tone=t, part=side + 'tsym'))
    elif typ in ('bow', 'longbow'):
        aim = a if grip is not None else fa
        up = p.get('up', 0)
        aa = fa                                         # 활은 팔뚝(겨누는 팔)과 수직
        cx, cy = ha
        R = 22 if typ == 'longbow' else 18
        nx, ny = dirv(aa)                                # 앞쪽 = 팔뚝 방향
        ox, oy = dirv(aa + 90)                           # 활대 방향
        mid = (cx + nx * 2, cy + ny * 2)
        bend = 7 if p.get('draw') else 5
        top_ = (mid[0] + ox * R - nx * 3, mid[1] + oy * R - ny * 3); bot_ = (mid[0] - ox * R - nx * 3, mid[1] - oy * R - ny * 3)
        ctrl = (mid[0] + nx * bend, mid[1] + ny * bend)
        segs = []
        prev = top_
        for i in range(1, 9):
            tt = i / 8
            q = ((1 - tt) ** 2 * top_[0] + 2 * (1 - tt) * tt * ctrl[0] + tt * tt * bot_[0], (1 - tt) ** 2 * top_[1] + 2 * (1 - tt) * tt * ctrl[1] + tt * tt * bot_[1])
            segs.append(Capsule(*prev, *q, 2.1 if 2 < i < 7 else 1.6, 2.1 if 2 < i < 7 else 1.6, m))
            prev = q
        cv.add(Union(segs, m, smooth=1, z=z - 1, part='bow', th=2, gloss=True))
        pull = J['f' + 'ha'] if p.get('draw') else (mid[0] - nx * 4, mid[1] - ny * 4)
        for a_, b_ in ((top_, pull), (pull, bot_)):
            cv.add(Capsule(*a_, *b_, 0.5, 0.5, 'cloth_white', z=z - 1.5, part='string', th=1, noline=True))
        if p.get('draw'):
            at = (mid[0] + nx * 14, mid[1] + ny * 14)
            cv.add(Capsule(*pull, *at, 0.8, 0.8, 'wood', z=z - 1.2, part='arrow', noline=True))
            cv.add(Poly([(at[0] + ox * 2, at[1] + oy * 2), (at[0] + nx * 5, at[1] + ny * 5), (at[0] - ox * 2, at[1] - oy * 2)], 'steel', z=z - 1.1, part='ahead'))
        J['ntip'] = (mid[0] + nx * 16, mid[1] + ny * 16)
    elif typ == 'xbow':
        cx, cy = ha
        aa = fa
        nx, ny = dirv(aa); ox, oy = dirv(aa + 90)
        st0 = (cx - nx * 8, cy - ny * 8); st1 = (cx + nx * 16, cy + ny * 16)
        cv.add(Capsule(*st0, *st1, 2.6, 2.2, item.get('haft', 'wood'), z=z - 0.5, part='stock'))
        lim = (cx + nx * 12, cy + ny * 12)
        cv.add(Capsule(lim[0] + ox * 11 - nx * 4, lim[1] + oy * 11 - ny * 4, *lim, 1.8, 2.2, m, z=z - 0.2, part='limb1', gloss=True))
        cv.add(Capsule(lim[0] - ox * 11 - nx * 4, lim[1] - oy * 11 - ny * 4, *lim, 1.8, 2.2, m, z=z - 0.2, part='limb2', gloss=True))
        cv.add(Capsule(lim[0] + ox * 11 - nx * 4, lim[1] + oy * 11 - ny * 4, cx + nx * 2, cy + ny * 2, 0.5, 0.5, 'cloth_white', z=z - 0.4, noline=True, part='str1'))
        cv.add(Capsule(lim[0] - ox * 11 - nx * 4, lim[1] - oy * 11 - ny * 4, cx + nx * 2, cy + ny * 2, 0.5, 0.5, 'cloth_white', z=z - 0.4, noline=True, part='str2'))
        J['ntip'] = (cx + nx * 20, cy + ny * 20)
    elif typ in ('shield', 'kite', 'tower'):
        c = walk(ha, fa, 1)
        rim = item.get('rim', 'steel')
        if typ == 'shield':
            cv.add(Circle(c[0] + 3, c[1], 10, rim, z=z + 6, tone=t, part=side + 'shield', th=9, gloss=True))
            cv.add(Circle(c[0] + 3, c[1], 8, m, z=z + 6.5, tone=t, part=side + 'shield_f', th=8, flat=0.3))
            cv.add(Circle(c[0] + 3, c[1], 2.6, rim, z=z + 7, tone=t, part=side + 'boss', gloss=True))
        else:
            hh = 13 if typ == 'kite' else 17
            pts = [(c[0] - 6, c[1] - hh + 2), (c[0] + 12, c[1] - hh + 2), (c[0] + 12, c[1] + hh * 0.35), (c[0] + 3, c[1] + hh + 2), (c[0] - 6, c[1] + hh * 0.35)] if typ == 'kite' else \
                  [(c[0] - 5, c[1] - hh), (c[0] + 13, c[1] - hh), (c[0] + 13, c[1] + hh), (c[0] - 5, c[1] + hh)]
            cv.add(Poly(pts, rim, z=z + 6, tone=t, part=side + 'shield', th=6, gloss=True))
            inner = [((x - (c[0] + 3.5)) * 0.8 + c[0] + 3.5, (y - c[1]) * 0.85 + c[1]) for x, y in pts]
            cv.add(Poly(inner, m, z=z + 6.5, tone=t, part=side + 'shield_f', th=6, flat=0.35))
            if item.get('emblem'):
                e = item['emblem']
                cv.add(Box(c[0] + 3.5, c[1] - 2, 1.6, 6, e, z=z + 7, tone=t, part=side + 'em1', th=1.5))
                cv.add(Box(c[0] + 3.5, c[1] - 4, 5, 1.6, e, z=z + 7, tone=t, part=side + 'em2', th=1.5))


# ---------------------------------------------------------------- 마력 · 오라 (빛 입자)
def sparkle(cv, x, y, mat, big=False):
    x, y = int(round(x)), int(round(y))
    cv.dot(x, y, (mat, 5))
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        cv.dot(x + dx, y + dy, (mat, 4))
    if big:
        for dx, dy in ((2, 0), (-2, 0), (0, 2), (0, -2)):
            cv.dot(x + dx, y + dy, (mat, 3))


def glow_orb(cv, x, y, r, mat, z=90):
    cv.add(Circle(x, y, r, mat, z=z, emit=True, part='glow%d_%d' % (int(x), int(y)), th=r))


# ---------------------------------------------------------------- 한 프레임
def frame(spec, p, fi=0, anim='idle'):
    cv = Canvas(128, 128)
    J = skeleton(p, spec)
    if spec.get('cape'):
        cape(cv, J, spec['cape'], p, trim=spec.get('cape_trim'), long=spec.get('cape_long', False))
    body(cv, J, spec, p)
    for a in spec.get('armor', []):
        armor(cv, J, a[0], a[1], a[2] if len(a) > 2 else None, spec)
    hair(cv, J, spec.get('hair'), spec.get('hair_mat', 'hair_brown'))
    hg = spec.get('headgear')
    if hg:
        headgear(cv, J, hg[0], hg[1], hg[2] if len(hg) > 2 else None, hg[3] if len(hg) > 3 else None)
    held(cv, J, 'n', spec.get('main'), p)
    held(cv, J, 'f', spec.get('off'), p)
    # 마력 표시 (glow 1~3): 지팡이 끝 · 손 · 몸 주위 빛
    g = p.get('glow', 0)
    em = spec.get('magic')
    if g and em:
        tip = J.get('ntip') or J['nha']
        if g >= 2:
            glow_orb(cv, tip[0], tip[1], 2 + g * 1.6, em, z=95)
        for k in range(g + 1):
            ang = fi * 47 + k * 120
            sparkle(cv, tip[0] + math.cos(D(ang)) * (7 + g * 2), tip[1] + math.sin(D(ang)) * (7 + g * 2), em, big=(k == 0 and g == 3))
    # 단계 3: 상시 빛 입자 (발밑에서 올라감)
    if spec.get('tier', 1) >= 3 and spec.get('aura'):
        for k in range(3):
            yy = 116 - ((fi * 9 + k * 23) % 60)
            xx = 62 + math.sin(D(fi * 60 + k * 130)) * 22
            sparkle(cv, xx, yy, spec['aura'], big=(k == fi % 3))
    return cv.render()


def build(spec):
    """동작 4종 × 4프레임 → [[img]*4]*4 (행 순서: idle · walk · attack · skill)"""
    A = anims(spec.get('style', 'melee'))
    rows = []
    for name in ('idle', 'walk', 'attack', 'skill'):
        rows.append([frame(spec, p, i, name) for i, p in enumerate(A[name])])
    return rows
