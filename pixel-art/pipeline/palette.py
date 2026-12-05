"""palette.py — DIFENCE 픽셀아트 마스터 팔레트 (모든 그림이 이 램프만 씀 → 일관성)

램프 = 같은 재질의 6단 명암 (0 외곽선 · 1 깊은 그림자 · 2 그림자 · 3 기본 · 4 밝음 · 5 하이라이트)
모든 램프는 같은 규칙으로 만든다 (hue shift): 어두울수록 푸른·보라 쪽으로, 밝을수록 노란 쪽으로 색상이 돌고,
채도는 가운데(3)가 가장 높고 양 끝이 낮아짐. 명도 단계도 모든 램프가 같음 → 재질이 달라도 명암 리듬이 같다.
새 재질이 필요하면 MATS에 (색상°, 채도, 명도 오프셋)만 추가. 손으로 색을 찍지 않는다.
"""
import colorsys

# 명도 단계 (모든 램프 공통) · 색상 이동(도) · 채도 배율
LIGHT = [0.10, 0.21, 0.34, 0.50, 0.68, 0.86]
HSHIFT = [-24, -16, -8, 0, 9, 18]
SATK = [0.62, 0.86, 1.0, 1.0, 0.86, 0.62]


def _hue_toward(h, shift):
    """색상을 shift만큼 돌리되, 어두운 쪽(음수)은 파랑(230°)으로, 밝은 쪽(양수)은 노랑(55°)으로 끌어당김"""
    target = 230 if shift < 0 else 55
    d = ((target - h + 540) % 360) - 180
    step = min(abs(shift), abs(d))
    return (h + (step if d > 0 else -step)) % 360


def ramp(h, s, lo=0.0, gray=False):
    out = []
    for i in range(6):
        hh = h if gray else _hue_toward(h, HSHIFT[i])
        ss = s * SATK[i]
        ll = min(0.97, max(0.03, LIGHT[i] + lo * (1 - abs(i - 3) / 4)))
        r, g, b = colorsys.hls_to_rgb(hh / 360, ll, ss)
        out.append((round(r * 255), round(g * 255), round(b * 255)))
    return out


# 재질: 이름 → (색상°, 채도, 명도 오프셋)
MATS = {
    # 사람
    'skin':        (24, 0.55, 0.10),
    'skin_tan':    (20, 0.45, 0.02),
    'hair_brown':  (16, 0.40, -0.17),
    'hair_blond':  (44, 0.62, 0.10),
    'hair_black':  (230, 0.18, -0.16),
    'hair_white':  (210, 0.10, 0.22),
    'hair_red':    (10, 0.62, -0.02),
    # 금속
    'steel':       (214, 0.14, 0.06),
    'steel_dark':  (222, 0.16, -0.10),
    'gold':        (42, 0.78, 0.04),
    'bronze':      (28, 0.55, -0.04),
    'silver':      (200, 0.10, 0.16),
    # 가죽 · 나무 · 뼈
    'leather':     (26, 0.42, -0.08),
    'leather_dark': (18, 0.32, -0.18),
    'wood':        (30, 0.45, -0.06),
    'bone':        (40, 0.28, 0.16),
    # 천
    'cloth_red':   (356, 0.62, -0.04),
    'cloth_crimson': (346, 0.58, -0.12),
    'cloth_blue':  (218, 0.55, -0.04),
    'cloth_navy':  (228, 0.45, -0.16),
    'cloth_green': (140, 0.40, -0.06),
    'cloth_forest': (150, 0.36, -0.14),
    'cloth_purple': (276, 0.42, -0.06),
    'cloth_violet': (262, 0.50, -0.02),
    'cloth_white': (40, 0.16, 0.24),
    'cloth_black': (240, 0.14, -0.20),
    'cloth_teal':  (182, 0.45, -0.06),
    'cloth_orange': (24, 0.68, 0.00),
    'cloth_ochre': (40, 0.50, -0.04),
    'cloth_pink':  (330, 0.45, 0.06),
    # 보석 · 마력 (발광 재질)
    'gem_red':     (352, 0.80, 0.00),
    'gem_blue':    (206, 0.80, 0.04),
    'gem_green':   (130, 0.65, 0.02),
    'gem_purple':  (280, 0.65, 0.00),
    'fire':        (22, 0.95, 0.12),
    'ice':         (196, 0.75, 0.16),
    'holy':        (46, 0.90, 0.20),
    'dark':        (272, 0.55, -0.06),
    'time':        (318, 0.62, 0.08),
    'life':        (128, 0.60, 0.10),
    # 몬스터
    'goblin':      (96, 0.40, -0.02),
    'orc':         (88, 0.30, -0.12),
    'demon':       (354, 0.52, -0.10),
    'slime':       (160, 0.55, 0.06),
    'wolf':        (220, 0.08, -0.02),
    'ghost':       (190, 0.30, 0.18),
    # 환경
    'stone':       (214, 0.10, -0.02),
    'stone_warm':  (30, 0.10, -0.02),
    'grass':       (104, 0.42, -0.06),
    'dirt':        (30, 0.32, -0.12),
    'water':       (204, 0.55, -0.04),
    # UI
    'ui_ink':      (228, 0.24, -0.24),
    'ui_panel':    (224, 0.20, -0.14),
    'ui_gold':     (42, 0.70, 0.02),
    'ui_teal':     (172, 0.50, -0.02),
    'ui_red':      (356, 0.62, -0.02),
}

GRAYS = {'shadow': None}
RAMPS = {k: ramp(*v) for k, v in MATS.items()}

# 아주 어두운 공통 외곽선 (배경과 겹칠 때 실루엣을 지키는 색) — 램프 0보다 조금 더 어둡고 푸른 잉크
INK = (18, 14, 28)
SHADOW = (10, 8, 18)   # 바닥 그림자 (반투명으로 씀)


def hexs(c):
    return '#%02x%02x%02x' % c


if __name__ == '__main__':
    # 팔레트 견본 그림 + JSON (UI · CSS에서도 같은 색을 씀)
    import json, os
    from PIL import Image, ImageDraw
    here = os.path.dirname(os.path.abspath(__file__))
    names = list(RAMPS)
    W = 6 * 16 + 120
    im = Image.new('RGB', (W, len(names) * 16), (12, 12, 18))
    d = ImageDraw.Draw(im)
    for r, n in enumerate(names):
        for i, c in enumerate(RAMPS[n]):
            d.rectangle([i * 16, r * 16, i * 16 + 15, r * 16 + 15], fill=c)
        d.text((6 * 16 + 6, r * 16 + 2), n, fill=(220, 220, 230))
    im.save(os.path.join(here, 'palette.png'))
    with open(os.path.join(here, 'palette.json'), 'w', encoding='utf-8') as f:
        json.dump({k: [hexs(c) for c in v] for k, v in RAMPS.items()}, f, indent=1)
    print(len(names), 'ramps')
