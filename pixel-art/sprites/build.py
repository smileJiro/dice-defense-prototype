"""전투용 간단 픽셀 스프라이트 — 직군 4 · 적 4 · 소환수 1 (실험 브랜치 exp/free-field).

실행:  python build.py
출력:  art/sprites/<key>.png   — 32×32 프레임, 가로 4프레임 × 세로 4동작 (idle · walk · attack · skill)
       pixel-art/sprites/out/sheet_preview.png — 전체 미리보기 (6배)

그림은 모두 오른쪽을 봄 (적은 게임에서 좌우 반전). 외곽선은 자동(바깥 1px).
직업 24종(2차 · 3차)은 직군 그림에서 출발해 단계가 오를수록 비주얼 강도를 올림 (작은 크기 그대로 — 실루엣 · 색 · 장식으로):
  1차  기본 그림
  2차  색 바꿈 + 상징 장비 하나 (투구 모양 · 무기 · 모자)
  3차  장식 (금 테 · 망토 · 왕관/뿔/후광) + 큰 무기 + 대기 동작에 빛 입자, 외곽선을 직업 색으로
"""
import math, os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
ART = os.path.join(ROOT, "art", "sprites"); os.makedirs(ART, exist_ok=True)
OUT = os.path.join(HERE, "out"); os.makedirs(OUT, exist_ok=True)
F = 32
ANIMS = ["idle", "walk", "attack", "skill"]

def hx(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (255,)
OUTLINE = hx("#17121c")

class Canvas:
    def __init__(self): self.p = {}
    def px(self, x, y, c):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < F and 0 <= y < F and c is not None: self.p[(x, y)] = hx(c) if isinstance(c, str) else c
    def rect(self, x0, y0, x1, y1, c):
        for y in range(int(y0), int(y1) + 1):
            for x in range(int(x0), int(x1) + 1): self.px(x, y, c)
    def line(self, x0, y0, x1, y1, c, w=1):
        n = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
        for i in range(n + 1):
            t = i / n; x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            if w == 1: self.px(x, y, c)
            else:
                for dx in range(w):
                    for dy in range(w): self.px(x + dx - (w - 1) / 2, y + dy - (w - 1) / 2, c)
    def disc(self, cx, cy, r, c):
        for y in range(int(cy - r) - 1, int(cy + r) + 2):
            for x in range(int(cx - r) - 1, int(cx + r) + 2):
                if (x - cx) ** 2 + (y - cy) ** 2 <= r * r: self.px(x, y, c)
    def image(self, outline=True, oc=None):
        im = Image.new("RGBA", (F, F), (0, 0, 0, 0))
        pts = dict(self.p)
        if outline:
            for (x, y) in self.p:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    q = (x + dx, y + dy)
                    if q not in self.p and 0 <= q[0] < F and 0 <= q[1] < F: pts[q] = hx(oc) if oc else OUTLINE
        for (x, y), c in pts.items(): im.putpixel((x, y), c)
        return im

# ---------------- 자세 ----------------
#  bob: 몸 높이 · lean: 몸 앞뒤 · legs: (뒷다리, 앞다리) x 이동 · hand: 앞손 위치 · ang: 무기 각도(도, 0=오른쪽, -90=위)
#  fx: 이펙트 단계 (스킬 빛 · 공격 번쩍임)
def poses(kind):
    rest = {"melee": ((21, 22), 35), "bow": ((22, 20), -90), "staff": ((21, 21), -100)}[kind]
    P = {"idle": [], "walk": [], "attack": [], "skill": []}
    for b in (0, 0, 1, 1):
        P["idle"].append(dict(bob=b, lean=0, legs=(0, 0), hand=rest[0], ang=rest[1], fx=0))
    for i, (lg, b) in enumerate((((-1, 1), 0), ((0, 0), -1), ((1, -1), 0), ((0, 0), -1))):
        h = (rest[0][0] + (1 if i == 0 else -1 if i == 2 else 0), rest[0][1])
        P["walk"].append(dict(bob=b, lean=0, legs=lg, hand=h, ang=rest[1], fx=0))
    if kind == "melee":
        P["attack"] = [dict(bob=0, lean=-1, legs=(-1, 0), hand=(16, 14), ang=-125, fx=0),
                       dict(bob=0, lean=2, legs=(-1, 2), hand=(23, 19), ang=10, fx=2),
                       dict(bob=1, lean=1, legs=(-1, 1), hand=(22, 23), ang=55, fx=1),
                       dict(bob=0, lean=0, legs=(0, 0), hand=rest[0], ang=rest[1], fx=0)]
    elif kind == "bow":
        P["attack"] = [dict(bob=0, lean=0, legs=(0, 0), hand=(22, 18), ang=-90, fx=0, draw=1),
                       dict(bob=0, lean=-1, legs=(-1, 0), hand=(23, 18), ang=-90, fx=0, draw=2),
                       dict(bob=0, lean=1, legs=(0, 1), hand=(23, 18), ang=-90, fx=2, draw=0),
                       dict(bob=0, lean=0, legs=(0, 0), hand=rest[0], ang=rest[1], fx=0)]
    else:
        P["attack"] = [dict(bob=0, lean=-1, legs=(-1, 0), hand=(18, 18), ang=-130, fx=0),
                       dict(bob=0, lean=2, legs=(-1, 1), hand=(24, 19), ang=-20, fx=2),
                       dict(bob=0, lean=1, legs=(0, 1), hand=(23, 20), ang=-30, fx=1),
                       dict(bob=0, lean=0, legs=(0, 0), hand=rest[0], ang=rest[1], fx=0)]
    P["skill"] = [dict(bob=1, lean=0, legs=(-1, 1), hand=(20, 20), ang=rest[1], fx=0),
                  dict(bob=-1, lean=0, legs=(0, 0), hand=(19, 12), ang=-90, fx=3),
                  dict(bob=-1, lean=0, legs=(0, 0), hand=(19, 11), ang=-90, fx=4),
                  dict(bob=0, lean=0, legs=(0, 0), hand=rest[0], ang=rest[1], fx=1)]
    return P

# ---------------- 무기 ----------------
def weapon(c, S, P, hand):
    hx_, hy = hand; a = math.radians(P["ang"]); d = (math.cos(a), math.sin(a))
    w = S["weapon"]
    if w in ("axe", "mace", "greatsword", "katana"):
        L = {"axe": 8, "mace": 8, "greatsword": 12, "katana": 12}[w]
        g = (hx_ + d[0] * 1.5, hy + d[1] * 1.5); tip = (g[0] + d[0] * L, g[1] + d[1] * L); n = (-d[1], d[0])
        if w == "axe":
            c.line(hx_ - d[0] * 2, hy - d[1] * 2, tip[0], tip[1], "#6b4a2c")
            for k in range(0, 4): c.line(tip[0] - d[0] * k + n[0] * 0, tip[1] - d[1] * k, tip[0] - d[0] * k + n[0] * 3, tip[1] - d[1] * k + n[1] * 3, S.get("bladec", "#c4ccd4"))
            c.line(tip[0] - d[0] * 3 + n[0] * 3, tip[1] - d[1] * 3 + n[1] * 3, tip[0] + n[0] * 3, tip[1] + n[1] * 3, "#eef2f6")
        elif w == "mace":
            c.line(hx_ - d[0] * 2, hy - d[1] * 2, tip[0], tip[1], S.get("hiltc", "#c89a3a"))
            c.disc(tip[0], tip[1], 2.2, S.get("headc", "#e0b040")); c.px(tip[0] - 0.7, tip[1] - 0.7, S.get("glow", "#fff6c0"))
            if S.get("tier", 1) >= 3: c.disc(tip[0], tip[1], 1.0, S.get("glow", "#fff6c0"))
        else:
            wd = 1 if w == "katana" else 2
            c.line(g[0], g[1], tip[0], tip[1], S.get("bladec", "#dfe6ee"), w=wd)
            c.line(g[0] + n[0] * 0.6, g[1] + n[1] * 0.6, tip[0] + n[0] * 0.6, tip[1] + n[1] * 0.6, "#ffffff")
            gl = 1.5 if w == "katana" else 3
            c.line(g[0] - n[0] * gl, g[1] - n[1] * gl, g[0] + n[0] * gl, g[1] + n[1] * gl, S.get("guard", "#c89a3a"))
            if w == "greatsword": c.px(tip[0] - d[0] * 5, tip[1] - d[1] * 5, "#a01a1e"); c.px(tip[0] - d[0] * 6, tip[1] - d[1] * 6, "#a01a1e")
        return
    if w == "crossbow":
        c.rect(hx_ - 2, hy - 1, hx_ + 5, hy, "#6b4a2c"); c.line(hx_ + 4, hy - 4, hx_ + 4, hy + 3, S.get("bowc", "#9aa0a8"))
        c.line(hx_ + 4, hy - 4, hx_ - 1, hy - 0.5, "#e8e0c8"); c.line(hx_ + 4, hy + 3, hx_ - 1, hy - 0.5, "#e8e0c8")
        if P.get("draw", 1): c.line(hx_, hy - 1, hx_ + 7, hy - 1, "#dfe6ee")
        return
    if w in ("sword", "dagger", "hammer"):
        L = {"sword": 9, "dagger": 5, "hammer": 8}[w]
        g = (hx_ + d[0] * 1.5, hy + d[1] * 1.5); tip = (g[0] + d[0] * L, g[1] + d[1] * L)
        if w == "hammer":
            c.line(hx_ - d[0] * 2, hy - d[1] * 2, tip[0], tip[1], "#6b4a2c")
            n = (-d[1], d[0])
            for k in range(-3, 4): c.line(tip[0] + n[0] * k - d[0], tip[1] + n[1] * k - d[1], tip[0] + n[0] * k + d[0] * 1.5, tip[1] + n[1] * k + d[1] * 1.5, "#6e737c" if abs(k) < 3 else "#9aa0a8")
        else:
            c.line(g[0], g[1], tip[0], tip[1], "#dfe6ee")
            c.line(g[0] + d[1] * 0.0, g[1], tip[0] - d[0], tip[1] - d[1], "#dfe6ee")
            n = (-d[1], d[0]); c.line(g[0] - n[0] * 2, g[1] - n[1] * 2, g[0] + n[0] * 2, g[1] + n[1] * 2, S.get("guard", "#c89a3a"))
    elif w == "staff":
        top = (hx_ + d[0] * 9, hy + d[1] * 9); bot = (hx_ - d[0] * 6, hy - d[1] * 6)
        c.line(bot[0], bot[1], top[0], top[1], S.get("staffc", "#7a5232"))
        orb = S.get("orb", "#7ce8ff")
        if S.get("hourglass"):
            c.line(top[0] - 2, top[1] - 3, top[0] + 2, top[1] - 3, "#e0b040"); c.line(top[0] - 2, top[1] + 3, top[0] + 2, top[1] + 3, "#e0b040")
            c.line(top[0] - 1.5, top[1] - 2, top[0] + 1.5, top[1] + 2, orb); c.line(top[0] + 1.5, top[1] - 2, top[0] - 1.5, top[1] + 2, orb)
        elif S.get("skull"):
            c.rect(top[0] - 1.5, top[1] - 1.5, top[0] + 1.5, top[1] + 1, "#e8e2cc"); c.px(top[0] - 0.5, top[1] - 0.5, "#1a1420"); c.px(top[0] + 1, top[1] - 0.5, "#1a1420")
            c.px(top[0], top[1] - 3, "#ffd24a"); c.px(top[0] - 1, top[1] - 2.5, "#ff6a1a"); c.px(top[0] + 1, top[1] - 2.5, "#ff6a1a")
        elif S.get("crystal"):
            for k in range(-4, 3): c.line(top[0] - (2 - abs(k + 1) * 0.5), top[1] + k, top[0] + (2 - abs(k + 1) * 0.5), top[1] + k, orb)
            c.line(top[0] - 0.5, top[1] - 3, top[0] - 0.5, top[1], "#ffffff")
        elif S.get("cross"):
            c.line(top[0], top[1] - 2, top[0], top[1] + 2, orb); c.line(top[0] - 2, top[1] - 0.5, top[0] + 2, top[1] - 0.5, orb)
        else:
            r0 = S.get("orbr", 1.6)
            c.disc(top[0], top[1], r0, orb); c.px(top[0] - 0.6, top[1] - 0.6, "#ffffff")
            if S.get("ring"): c.line(top[0] - 3, top[1] + 2.5, top[0] + 3, top[1] + 2.5, S["ring"])
        if P["fx"] >= 2: c.disc(top[0], top[1], 2.6 if P["fx"] == 2 else 3.2, orb); c.disc(top[0], top[1], 1.2, "#ffffff")
    elif w == "bow":
        drawn = P.get("draw", 0); B = S.get("bowlen", 6)
        top, bot = (hx_ + 1, hy - B), (hx_ + 1, hy + B)
        for k in range(-B, B + 1):
            c.px(hx_ + 1 + round(2.2 * math.cos(k / B * math.pi / 2)) - 1, hy + k, S.get("bowc", "#8a5a30"))
        if S.get("bowglow"): c.px(hx_ + 2, hy - B, S["bowglow"]); c.px(hx_ + 2, hy + B, S["bowglow"])
        sx = hx_ - 1 - drawn * 2
        c.line(top[0] - 1, top[1], sx, hy, "#e8e0c8"); c.line(sx, hy, bot[0] - 1, bot[1], "#e8e0c8")
        if drawn: c.line(sx, hy, hx_ + 4, hy, "#c8b890"); c.px(hx_ + 5, hy, "#dfe6ee")
    elif w == "fire":
        if P["fx"] or P["hand"][1] < 20:
            r = 1.4 + P["fx"] * 0.5
            c.disc(hx_ + 2, hy - 2, r + 0.8, "#ff6a1a"); c.disc(hx_ + 2, hy - 2, r, "#ffd24a")
    elif w == "claw":
        for k in range(3): c.line(hx_ + 1, hy - 1 + k, hx_ + 3, hy - 2 + k, "#e8e0f0")

# ---------------- 캐릭터 ----------------
def draw(S, P, kind):
    c = Canvas(); b, ln = P["bob"], P["lean"]
    big = S.get("big", 0)
    X = lambda x: x + ln
    # 스킬 빛 (몸 뒤)
    if P["fx"] >= 3:
        r = 9 if P["fx"] == 3 else 12
        col = S.get("aura", "#ffe27a")
        for k in range(24):
            a = k / 24 * 2 * math.pi
            if (k + P["fx"]) % 3 == 0: c.px(16 + math.cos(a) * r, 18 + math.sin(a) * r * 0.8, col)
    tier = S.get("tier", 1); ph = P.get("k", 0)
    # 3차: 몸 둘레를 도는 빛 입자 (동작 내내 — 계층이 오를수록 강하게)
    if tier >= 3 and P["fx"] < 3:
        col = S.get("aura", "#ffe27a")
        for j in range(3):
            a = (ph / 4 + j / 3) * 2 * math.pi
            c.px(16 + math.cos(a) * 11, 19 + math.sin(a) * 9, col)
    # 시계 고리 (머리 뒤)
    if S.get("clock"):
        for k in range(20):
            a = k / 20 * 2 * math.pi
            c.px(X(16) + math.cos(a) * 7.5, 10 + b + math.sin(a) * 7.5, "#e0b040" if k % 5 else "#fff6c0")
    # 망토 (몸 뒤, 끝이 살짝 흔들림)
    if S.get("cape"):
        sw = (ph % 2) if P is not None else 0
        c.rect(X(9 - big), 17 + b, X(14), 26, S["cape"]); c.rect(X(8 - big - sw), 22, X(10 - big), 28, S["cape"])
        c.rect(X(9 - big), 27, X(13), 28, S.get("cape2", S["cape"]))
    # 뒷팔 (방패)
    c.rect(X(11 - big), 17 + b, X(12 - big), 21 + b, S["body2"])
    c.rect(X(11 - big), 22 + b, X(12 - big), 23 + b, S["skin"])
    if S.get("shield") == "kite":
        sc_, sf = S.get("shieldc", ("#c4ccd4", "#3a58b0")), S.get("shieldmark", "#ffd84a")
        for yy in range(15, 26):
            w = 3 if yy < 22 else (25 - yy)
            c.rect(X(10 - w), yy + b, X(10 + w), yy + b, sc_[0])
            if w > 1: c.rect(X(10 - w + 1), yy + b, X(10 + w - 1), yy + b, sc_[1])
        c.rect(X(10), 16 + b, X(10), 23 + b, sf); c.rect(X(8), 18 + b, X(12), 18 + b, sf)
    elif S.get("shield"):
        c.disc(X(10 - big), 20 + b, 3.2, "#7a4e2a"); c.disc(X(10 - big), 20 + b, 2.2, "#a06a38"); c.px(X(10 - big), 20 + b, "#d8c070")
    # 다리 (로브면 발만)
    bl, fl = P["legs"]
    robe = S.get("robe")
    for lx, off, col in ((13 - big, bl, S["leg2"]), (17 + big, fl, S["leg"])):
        if not robe: c.rect(lx + off, 24 + (b if b < 0 else 0), lx + 1 + off, 28, col)
        c.rect(lx + off, 29, lx + 2 + off, 30, S.get("foot", "#3a2a22"))
    # 몸통
    top = 16 + b
    c.rect(X(12 - big), top, X(19 + big), 23 + b, S["body"])
    c.rect(X(12 - big), top, X(13 - big), 23 + b, S["body2"])
    if robe:
        for y in range(24, 29):
            w = (y - 23) // 2
            c.rect(X(12 - big - w), y, X(19 + big + w), y, S["body"]); c.rect(X(12 - big - w), y, X(13 - big - w), y, S["body2"])
        if S.get("trim"): c.rect(X(12 - big - 2), 28, X(19 + big + 2), 28, S["trim"])
    if S.get("belt"): c.rect(X(12 - big), 22 + b, X(19 + big), 22 + b, S["belt"])
    if S.get("trim") and not robe: c.rect(X(15), top, X(16), 23 + b, S["trim"])
    if S.get("sash"): c.line(X(13), top, X(19), 23 + b, S["sash"])
    if S.get("abs"):
        c.rect(X(15), top + 2, X(15), 21 + b, S["skin2"]); c.rect(X(14), top + 4, X(18), top + 4, S["skin2"])
    if S.get("fur"):
        c.rect(X(10 - big), top - 1, X(21 + big), top + 1, S["fur"])
        for xx in range(10 - big, 22 + big, 2): c.px(X(xx), top + 2, S["fur"])
    if S.get("ribs"):
        for y in (18, 20): c.rect(X(14), y + b, X(18), y + b, S["body2"])
    # 머리
    hy0 = 6 + b - big
    c.rect(X(11 - big), hy0 + 1, X(20 + big), hy0 + 9, S["skin"])
    c.rect(X(12 - big), hy0, X(19 + big), hy0 + 10, S["skin"])
    c.rect(X(11 - big), hy0 + 1, X(13 - big), hy0 + 9, S.get("skin2", S["skin"]))
    head = S["head"]
    if head == "helm":
        c.rect(X(11), hy0, X(20), hy0 + 3, "#8a929c"); c.rect(X(11), hy0 + 4, X(20), hy0 + 4, "#c4ccd4"); c.rect(X(11), hy0 + 5, X(13), hy0 + 8, "#8a929c")
        c.rect(X(17), hy0 + 4, X(17), hy0 + 7, "#c4ccd4")
    elif head == "wizard":
        c.rect(X(9), hy0 + 2, X(22), hy0 + 3, S["hat"])
        for k in range(7): c.rect(X(12 + k // 2), hy0 + 1 - k, X(19 - k // 3), hy0 + 1 - k, S["hat"])
        c.px(X(17), hy0 - 6, "#ffe27a"); c.rect(X(11), hy0 + 4, X(13), hy0 + 9, "#d8d8e0")
    elif head == "hood":
        c.rect(X(11), hy0, X(20), hy0 + 3, S["hat"]); c.rect(X(10), hy0 + 1, X(13), hy0 + 10, S["hat"])
        if S.get("hattrim"): c.rect(X(14), hy0 + 3, X(20), hy0 + 3, S["hattrim"])
    elif head == "fullhelm":
        hc, hc2 = S.get("helmc", ("#8a929c", "#c4ccd4"))
        c.rect(X(11), hy0, X(20), hy0 + 9, hc); c.rect(X(12), hy0 - 1, X(19), hy0 - 1, hc); c.rect(X(19), hy0, X(20), hy0 + 9, hc2)
        c.rect(X(14), hy0 + 5, X(20), hy0 + 5, "#1a1420")
        if S.get("helmcross"): c.rect(X(17), hy0 + 1, X(17), hy0 + 8, S["helmcross"]); c.rect(X(15), hy0 + 3, X(19), hy0 + 3, S["helmcross"])
        if S.get("plume"): c.rect(X(14), hy0 - 3, X(16), hy0 - 2, S["plume"]); c.rect(X(12), hy0 - 4, X(14), hy0 - 3, S["plume"])
    elif head == "hair":
        hc = S["hairc"]
        c.rect(X(10), hy0 - 1, X(20), hy0 + 2, hc); c.rect(X(10), hy0, X(12), hy0 + 8, hc)
        for xx in (11, 14, 17, 20): c.px(X(xx), hy0 - 2, hc)
        if S.get("band"): c.rect(X(11), hy0 + 3, X(20), hy0 + 3, S["band"]); c.rect(X(8), hy0 + 3, X(10), hy0 + 4, S["band"])
    elif head == "topknot":
        c.rect(X(11), hy0, X(20), hy0 + 2, "#1a1420"); c.rect(X(10), hy0 + 1, X(12), hy0 + 7, "#1a1420"); c.rect(X(14), hy0 - 2, X(16), hy0 - 1, "#1a1420")
        c.rect(X(11), hy0 + 3, X(20), hy0 + 3, S.get("band", "#c8282a")); c.line(X(10), hy0 + 3, X(6), hy0 + 6 + (ph % 2), S.get("band", "#c8282a"))
    elif head in ("winghelm", "hornhelm"):
        hc, hc2 = S.get("helmc", ("#d8dce4", "#f4f6fa"))
        c.rect(X(11), hy0, X(20), hy0 + 3, hc); c.rect(X(11), hy0 + 4, X(20), hy0 + 4, S.get("crown", "#e0b040")); c.rect(X(11), hy0 + 5, X(13), hy0 + 8, hc)
        if head == "winghelm":
            for k in range(4): c.rect(X(9 - k), hy0 - 1 + k, X(10 - k), hy0 - 1 + k, "#ffffff"); c.rect(X(21 + k), hy0 - 1 + k, X(22 + k), hy0 - 1 + k, "#ffffff")
        else:
            c.line(X(11), hy0, X(8), hy0 - 4, "#e8d8b0"); c.line(X(20), hy0, X(23), hy0 - 4, "#e8d8b0")
            for xx in (13, 15.5, 18): c.px(X(xx), hy0 - 1, S.get("crown", "#e0b040"))
            c.rect(X(14), hy0 + 5, X(20), hy0 + 8, "#1a1420")
    elif head == "mitre":
        c.rect(X(11), hy0, X(20), hy0 + 3, S["hat"]); c.rect(X(10), hy0 + 1, X(13), hy0 + 10, S["hat"])
        c.rect(X(13), hy0 - 5, X(18), hy0 - 1, S["hat"]); c.rect(X(14), hy0 - 6, X(17), hy0 - 6, S["hat"])
        c.rect(X(15), hy0 - 5, X(16), hy0 + 3, S.get("hattrim", "#e0b040")); c.rect(X(14), hy0 - 3, X(17), hy0 - 3, S.get("hattrim", "#e0b040"))
    elif head == "flowers":
        c.rect(X(10), hy0 - 1, X(20), hy0 + 2, S["hairc"]); c.rect(X(10), hy0, X(12), hy0 + 10, S["hairc"])
        for xx, col in ((11, "#ff8ab8"), (14, "#fff27a"), (17, "#ff8ab8"), (20, "#ffffff")): c.px(X(xx), hy0 - 2, col)
    elif head == "featherhat":
        c.rect(X(9), hy0 + 1, X(22), hy0 + 2, S["hat"]); c.rect(X(12), hy0 - 2, X(19), hy0, S["hat"]); c.rect(X(12), hy0, X(19), hy0, S.get("hattrim", "#e0b040"))
        c.line(X(13), hy0 - 1, X(9), hy0 - 6, S.get("feather", "#f4f0e6")); c.line(X(14), hy0 - 1, X(10), hy0 - 6, S.get("feather", "#f4f0e6"))
    elif head == "icecrown":
        c.rect(X(10), hy0 - 1, X(20), hy0 + 2, "#eef4ff"); c.rect(X(9), hy0, X(12), hy0 + 12, "#eef4ff")
        for xx in (12, 15, 18): c.rect(X(xx), hy0 - 4, X(xx), hy0 - 1, "#8ad8f6"); c.px(X(xx), hy0 - 4, "#eafaff")
        c.rect(X(11), hy0 - 1, X(20), hy0 - 1, "#8ad8f6")
    elif head == "goblin":
        c.rect(X(8), hy0 + 3, X(10), hy0 + 4, S["skin"]); c.px(X(7), hy0 + 2, S["skin"]); c.rect(X(11), hy0, X(19), hy0 + 1, "#5a3a22")
    elif head == "skull":
        c.rect(X(12), hy0 + 9, X(19), hy0 + 10, S["skin2"])
    elif head == "cultist":
        c.rect(X(10), hy0 - 1, X(21), hy0 + 3, S["hat"]); c.rect(X(10), hy0, X(13), hy0 + 11, S["hat"]); c.rect(X(14), hy0 + 4, X(21), hy0 + 9, "#2a1018")
    elif head == "orc":
        c.rect(X(10 - big), hy0, X(21 + big), hy0 + 2, "#5a6068"); c.px(X(20), hy0 + 9, "#f0ead8"); c.px(X(17), hy0 + 9, "#f0ead8")
    elif head == "demon":
        c.line(X(12), hy0, X(10), hy0 - 4, "#e8d8b0"); c.line(X(18), hy0, X(20), hy0 - 4, "#e8d8b0")
        c.rect(X(4), 13 + b, X(8), 19 + b, "#5a2a7a"); c.rect(X(5), 11 + b, X(7), 13 + b, "#5a2a7a")
    # 눈
    ex = X(18 + big)
    eye = S.get("eye", "#1a1420")
    if head == "cultist" or S.get("shadoweyes"):
        if S.get("shadoweyes"): c.rect(X(14), hy0 + 4, X(21), hy0 + 9, "#1a1018")
        e2 = S.get("shadoweyes", "#ff5a2a"); c.px(ex, hy0 + 6, e2); c.px(ex - 3, hy0 + 6, e2)
    elif head in ("fullhelm",): pass
    elif head == "hornhelm": c.px(ex, hy0 + 6, S.get("eye", "#ff3a2a")); c.px(ex - 3, hy0 + 6, S.get("eye", "#ff3a2a"))
    elif head == "skull": c.rect(ex - 1, hy0 + 4, ex, hy0 + 5, "#1a1420"); c.rect(ex - 4, hy0 + 4, ex - 3, hy0 + 5, "#1a1420")
    else:
        c.rect(ex, hy0 + 5, ex, hy0 + 6, eye); c.rect(ex - 3, hy0 + 5, ex - 3, hy0 + 6, eye)
        if head in ("orc", "demon", "goblin"): c.px(ex, hy0 + 4, eye); c.px(ex - 3, hy0 + 4, eye)
    if head == "wizard" and S.get("beard", 1): bl_ = S.get("beard", 1); c.rect(X(14), hy0 + 8, X(20), hy0 + 10 + bl_, S.get("beardc", "#e8e8f0")); c.rect(X(16), hy0 + 11 + bl_, X(19), hy0 + 12 + bl_, S.get("beardc", "#e8e8f0"))
    if S.get("tower"):
        tc = S["tower"]
        c.rect(X(19), 13 + b, X(25), 28, tc[0]); c.rect(X(20), 14 + b, X(24), 27, tc[1]); c.rect(X(22), 16 + b, X(22), 25, tc[2]); c.rect(X(20), 19 + b, X(24), 19 + b, tc[2])
    # 앞팔 + 무기
    sh = (X(18 + big), 17 + b); hd = (P["hand"][0] + ln + big, P["hand"][1] + b)
    behind = P["ang"] < -100
    if behind: weapon(c, S, P, hd)
    c.line(sh[0], sh[1], hd[0], hd[1], S["body"], w=2)
    c.rect(hd[0] - 1, hd[1] - 1, hd[0], hd[1], S["skin"])
    if not behind: weapon(c, S, P, hd)
    # 공격 번쩍임 (근접 휘두르기 끝)
    if P["fx"] == 2 and kind == "melee":
        for k in range(7):
            a = math.radians(-60 + k * 20); c.px(hd[0] + 8 * math.cos(a), hd[1] + 8 * math.sin(a), "#ffffff")
    return c.image(oc=S.get("outline"))

CHARS = {
    "war":   dict(kind="melee", skin="#f0c09a", skin2="#d8a07c", body="#b8343a", body2="#8a2228", leg="#4a4a58", leg2="#38384a",
                  head="helm", weapon="sword", shield=True, belt="#5a3a22", aura="#ffd84a"),
    "mage":  dict(kind="staff", skin="#f0c09a", skin2="#d8a07c", body="#3e58c8", body2="#2c3e94", leg="#2c3e94", leg2="#22306e",
                  head="wizard", hat="#6a3ab8", weapon="staff", orb="#7ce8ff", robe=True, trim="#ffd84a", aura="#a07cff"),
    "arch":  dict(kind="bow", skin="#f0c09a", skin2="#d8a07c", body="#4a8a3a", body2="#33652a", leg="#6a4a30", leg2="#523822",
                  head="hood", hat="#2f6a32", weapon="bow", belt="#6a4a30", aura="#a8ff7a"),
    "cler":  dict(kind="staff", skin="#f0c09a", skin2="#d8a07c", body="#ece6da", body2="#bdb6a8", leg="#bdb6a8", leg2="#9a9488",
                  head="hood", hat="#f4f0e6", hattrim="#e0b040", weapon="staff", staffc="#c89a3a", orb="#ffe27a", cross=True,
                  robe=True, trim="#e0b040", aura="#fff2a0"),
    "goblin":   dict(kind="melee", skin="#7ab84a", skin2="#5a9234", body="#6a4a30", body2="#523822", leg="#523822", leg2="#3e2a1a",
                     head="goblin", weapon="dagger", guard="#5a3a22", eye="#ffde3a"),
    "skeleton": dict(kind="bow", skin="#e8e2cc", skin2="#bdb6a0", body="#3a3440", body2="#2a2430", leg="#e8e2cc", leg2="#bdb6a0",
                     head="skull", weapon="bow", bowc="#5a4a3a", ribs=True, foot="#bdb6a0"),
    "cultist":  dict(kind="staff", skin="#c8a088", skin2="#a88068", body="#5a1a24", body2="#3e1018", leg="#3e1018", leg2="#2a0a10",
                     head="cultist", hat="#4a141c", weapon="fire", robe=True, trim="#a8282a", aura="#ff6a1a"),
    "orcboss":  dict(kind="melee", skin="#6a8a5a", skin2="#52704a", body="#5a5e66", body2="#44484e", leg="#4a3a2a", leg2="#3a2a1e",
                     head="orc", weapon="hammer", big=1, belt="#7a4a24", eye="#ff3a2a", aura="#ff5a2a"),
    "demon":    dict(kind="melee", skin="#9a4ac8", skin2="#7a3aa8", body="#7a3aa8", body2="#5a2a7a", leg="#5a2a7a", leg2="#46205e",
                     head="demon", weapon="claw", eye="#ffde3a", foot="#2a1a30"),
}

# ---------------- 직업 24종 (직군 그림 + 바꿀 것) ----------------
#  2차: 색 + 상징 장비 하나 · 3차: 장식 · 큰 무기 · 빛 입자(tier 3) · 외곽선을 직업 색으로
def job(base, tier, **kw):
    S = dict(CHARS[base]); S.update(kw); S["tier"] = tier
    return S
JOBS = {
    # 전사 → 기사(탱커) · 광전사(딜러)
    "knight":     job("war", 2, head="fullhelm", body="#3a58b0", body2="#2a4088", shield="kite", plume="#c8282a"),
    "berserker":  job("war", 2, head="hair", hairc="#b8402a", band="#5a3a22", body="#e0a07c", body2="#c08060", abs=True, sash="#5a3a22",
                      shield=False, weapon="axe", leg="#5a4030", leg2="#45301f", belt="#3a2a1a"),
    "paladin":    job("war", 3, head="winghelm", body="#eceae4", body2="#c4c0b6", trim="#e0b040", shield="kite", shieldc=("#e0b040", "#f4f0e6"),
                      shieldmark="#e0b040", weapon="mace", cape="#f4f0e6", cape2="#e0b040", aura="#ffe27a", outline="#3a2a10", leg="#c4c0b6", leg2="#a09c92"),
    "guardian":   job("war", 3, head="fullhelm", helmc=("#4a5060", "#7a8294"), body="#3a4050", body2="#2a2e3a", shield=False, weapon="mace",
                      headc="#7a8294", hiltc="#5a4030", tower=("#7a8294", "#2a3a6a", "#e0b040"), aura="#7cc4ff", outline="#101830", leg="#3a4050", leg2="#2a2e3a"),
    "swordsaint": job("war", 3, head="topknot", band="#c8282a", body="#2a3a6a", body2="#1e2a50", sash="#eceae4", shield=False, weapon="katana",
                      guard="#e0b040", aura="#ffffff", outline="#101830", leg="#eceae4", leg2="#c4c0b6", belt="#eceae4"),
    "warlord":    job("war", 3, head="hornhelm", helmc=("#3a2a2e", "#5a3a40"), crown="#e0b040", body="#7a1a22", body2="#5a1018", fur="#8a7058",
                      cape="#5a1018", cape2="#3a0a10", shield=False, weapon="greatsword", aura="#ff5a2a", outline="#2a0808", eye="#ff3a2a"),
    # 마법사 → 화염술사 · 빙결술사
    "pyro":       job("mage", 2, hat="#b8342a", body="#c8482a", body2="#962e1c", leg="#962e1c", leg2="#701e12", orb="#ffb43a", ring="#ffd84a", aura="#ff8a3c"),
    "frost":      job("mage", 2, head="hood", hat="#eef4ff", hattrim="#8ad8f6", beard=0, body="#6ab0e0", body2="#4a8ac0", leg="#4a8ac0", leg2="#3a6a98",
                      crystal=True, orb="#bff0ff", aura="#8ad8f6"),
    "archmage":   job("mage", 3, hat="#241a38", body="#2a2040", body2="#1a1430", leg="#1a1430", leg2="#120c22", trim="#e0b040", beard=3,
                      orb="#c084ff", orbr=2.4, ring="#e0b040", staffc="#e0b040", cape="#3a1a5a", aura="#c084ff", outline="#1a0a2a"),
    "inferno":    job("mage", 3, head="hood", hat="#1a1014", shadoweyes="#ffb43a", beard=0, body="#2a1418", body2="#1a0c10", leg="#1a0c10", leg2="#120608",
                      trim="#ff6a1a", skull=True, staffc="#3a2a22", aura="#ff6a1a", outline="#2a0800"),
    "frostlord":  job("mage", 3, head="icecrown", beard=0, body="#1e3a8a", body2="#142a66", leg="#142a66", leg2="#0e1e4a", trim="#8ad8f6",
                      crystal=True, orb="#eafaff", staffc="#8ad8f6", cape="#eef4ff", cape2="#8ad8f6", aura="#bff0ff", outline="#081a3a"),
    "chrono":     job("mage", 3, head="hood", hat="#16666a", hattrim="#e0b040", beard=0, body="#1e7a76", body2="#145a56", leg="#145a56", leg2="#0e4240",
                      trim="#e0b040", hourglass=True, orb="#60f0d0", staffc="#e0b040", clock=True, aura="#f8dc70", outline="#06242a"),
    # 궁수 → 저격수 · 연사수
    "sniper":     job("arch", 2, hat="#4a5048", body="#5a6250", body2="#444a3c", bowlen=7, bowc="#3a3a40", belt="#3a2a1a"),
    "ranger":     job("arch", 2, head="hair", hairc="#6a4a30", band="#3a8a4a", body="#8a6040", body2="#6a4830", cape="#2f6a32"),
    "hawkeye":    job("arch", 3, head="featherhat", hat="#6a3a20", hattrim="#e0b040", feather="#f4f0e6", body="#7a4a2a", body2="#5a3420",
                      bowlen=8, bowc="#c89a3a", bowglow="#ffe27a", cape="#3a5a8a", aura="#ffe27a", outline="#2a1608"),
    "shadow":     job("arch", 3, hat="#1a1420", shadoweyes="#c084ff", body="#2a2030", body2="#1a1420", leg="#2a2030", leg2="#1a1420",
                      bowc="#4a2a6a", bowglow="#c084ff", bowlen=7, cape="#1a1420", aura="#c084ff", outline="#0a0410"),
    "storm":      job("arch", 3, head="hair", hairc="#eef4ff", band="#7ce8ff", body="#3a6ab0", body2="#2a4a88", bowc="#e0e8f0", bowglow="#7ce8ff",
                      bowlen=8, cape="#7ce8ff", cape2="#eef4ff", aura="#7ce8ff", outline="#0a1a3a"),
    "arbalest":   job("arch", 3, head="helm", body="#7a5a3a", body2="#5a422a", weapon="crossbow", bowc="#c4ccd4", fur="#6a5040",
                      cape="#8a3a1a", aura="#ffa040", outline="#2a1608"),
    # 성직자 → 치유사 · 심판관
    "healer":     job("cler", 2, hattrim="#4ac06a", trim="#4ac06a", orb="#7dffb0", aura="#7dffb0"),
    "judge":      job("cler", 2, hat="#9a9aa8", hattrim="#e0b040", body="#8a8a98", body2="#6a6a78", leg="#6a6a78", leg2="#52525e", cross=False, orb="#ffe27a",
                      ring="#c4ccd4"),
    "archbishop": job("cler", 3, head="mitre", hat="#fffaf0", hattrim="#e0b040", trim="#e0b040", orb="#fff2a0", cape="#e0b040", cape2="#c89a3a",
                      aura="#fff2a0", outline="#3a2a10"),
    "lifebinder": job("cler", 3, head="flowers", hairc="#8ad08a", body="#e8f4e0", body2="#b8d4a8", trim="#4ac06a", cross=False, orb="#7dffb0", orbr=2.2,
                      staffc="#5a8a3a", aura="#7dffb0", outline="#0a2a10"),
    "crusader":   job("cler", 3, head="fullhelm", helmc=("#c4ccd4", "#eef2f6"), helmcross="#c8282a", robe=False, body="#eceae4", body2="#c4c0b6",
                      trim="#c8282a", weapon="mace", headc="#c4ccd4", leg="#8a929c", leg2="#6a7280", shield="kite", shieldc=("#e0b040", "#eceae4"),
                      shieldmark="#c8282a", cape="#c8282a", aura="#ffe27a", outline="#2a1010"),
    "exorcist":   job("cler", 3, hat="#3a1a4a", hattrim="#c084ff", body="#4a2a5a", body2="#341a42", leg="#341a42", leg2="#24102e", trim="#c084ff",
                      cross=False, orb="#c084ff", ring="#ffe27a", staffc="#2a1a20", aura="#c084ff", outline="#14061e"),
}

def build_sheet(key, S):
    P = poses(S["kind"])
    sheet = Image.new("RGBA", (F * 4, F * 4), (0, 0, 0, 0))
    for r, a in enumerate(ANIMS):
        for k, pose in enumerate(P[a]):
            pose = dict(pose, k=k)
            sheet.alpha_composite(draw(S, pose, S["kind"]), (k * F, r * F))
    sheet.save(os.path.join(ART, f"{key}.png"))
    return sheet

def main():
    sheets = [(k, build_sheet(k, S)) for k, S in CHARS.items()]
    jobs = [(k, build_sheet(k, S)) for k, S in JOBS.items()]
    sc = 4
    pv = Image.new("RGBA", (F * 4 * sc * 3 + 40, (F * 4 * sc + 20) * 3), (42, 47, 58, 255))
    for i, (k, s) in enumerate(sheets):
        pv.alpha_composite(s.resize((F * 4 * sc, F * 4 * sc), Image.NEAREST), ((i % 3) * (F * 4 * sc + 20), (i // 3) * (F * 4 * sc + 20)))
    pv.save(os.path.join(OUT, "sheet_preview.png"))
    # 직업 트리 미리보기: 직군마다 한 줄 (1차 · 2차 둘 · 3차 넷), 대기 첫 프레임 + 공격 둘째 프레임
    TREE = [("war", "knight", "berserker", "paladin", "guardian", "swordsaint", "warlord"),
            ("mage", "pyro", "frost", "archmage", "inferno", "frostlord", "chrono"),
            ("arch", "sniper", "ranger", "hawkeye", "shadow", "storm", "arbalest"),
            ("cler", "healer", "judge", "archbishop", "lifebinder", "crusader", "exorcist")]
    allm = dict(sheets + jobs); z = 5; cw = F * z
    tv = Image.new("RGBA", (cw * 7 * 2 + 60, cw * 4), (42, 47, 58, 255))
    for r, row in enumerate(TREE):
        for i, k in enumerate(row):
            sh = allm[k]
            for j, (fx_, fy_) in enumerate(((0, 0), (1, 2))):
                tv.alpha_composite(sh.crop((fx_ * F, fy_ * F, fx_ * F + F, fy_ * F + F)).resize((cw, cw), Image.NEAREST), (i * (cw * 2 + 8) + j * cw, r * cw))
    tv.save(os.path.join(OUT, "jobs_preview.png"))
    print("sprites", [k for k, _ in sheets])

if __name__ == "__main__":
    main()
