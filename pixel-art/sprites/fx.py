"""전투 이펙트 — 픽셀아트 시트 (실험 브랜치 exp/free-field).

실행:  python fx.py
출력:  art/sprites/fx/<이름>.png   — 가로 프레임 띠 (프레임 크기·수는 아래 FX 표 = js/vfx-pixel.js의 FX 표와 같게)
       pixel-art/sprites/out/fx_preview.png

규칙: 캐릭터와 같은 픽셀 밀도(게임에서 캐릭터 32px = 칸의 0.94배), 외곽선 없음, 색은 재질마다 3~4단, 안티앨리어싱 없음.
오브젝트가 많으므로 작고 짧게 — 휘두르기 24px · 명중 16px · 투사체 10px · 범위 스킬 48px(반지름 1칸 기준, 게임에서 범위만큼 늘림).
"""
import math, os, random
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUTD = os.path.join(ROOT, "art", "sprites", "fx"); os.makedirs(OUTD, exist_ok=True)
PREV = os.path.join(HERE, "out"); os.makedirs(PREV, exist_ok=True)

def hx(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (255,)
WHITE, SILVER, GREY = "#ffffff", "#c4ccd4", "#7a8294"
FIRE = ["#7a1a0a", "#d8401a", "#ff8a2a", "#ffd24a", "#fff6c0"]
ICE = ["#1a4a8a", "#3a8ad8", "#8ad8f6", "#eafaff"]
HOLY = ["#8a6010", "#e0b040", "#ffe27a", "#fffbe0"]
DARK = ["#2a0a3a", "#6a2a9a", "#c084ff", "#f0dcff"]
TIME = ["#0e5a56", "#28968e", "#60f0d0", "#e8fff8"]
HEAL = ["#1a6a3a", "#2fb85a", "#7dffb0", "#e8fff0"]
BLUE = ["#1a3a7a", "#3a7ad8", "#7cc4ff", "#e8f4ff"]
SMOKE = ["#3a3440", "#6a6470", "#9a94a0"]

class C:
    def __init__(self, w, h=None): self.w, self.h = w, h or w; self.p = {}
    def px(self, x, y, c):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < self.w and 0 <= y < self.h and c: self.p[(x, y)] = hx(c)
    def disc(self, cx, cy, r, c):
        for y in range(int(cy - r) - 1, int(cy + r) + 2):
            for x in range(int(cx - r) - 1, int(cx + r) + 2):
                if (x - cx) ** 2 + (y - cy) ** 2 <= r * r: self.px(x, y, c)
    def ring(self, cx, cy, r, c, w=1.0, gaps=0, ph=0):
        for y in range(int(cy - r) - 2, int(cy + r) + 3):
            for x in range(int(cx - r) - 2, int(cx + r) + 3):
                d = math.hypot(x - cx, y - cy)
                if r - w <= d <= r:
                    if gaps and int((math.atan2(y - cy, x - cx) / (2 * math.pi) * gaps + ph) * 2) % 2: continue
                    self.px(x, y, c)
    def line(self, x0, y0, x1, y1, c):
        n = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
        for i in range(n + 1): t = i / n; self.px(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, c)
    def img(self):
        im = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        for (x, y), c in self.p.items(): im.putpixel((x, y), c)
        return im

def strip(frames):
    w, h = frames[0].size
    im = Image.new("RGBA", (w * len(frames), h), (0, 0, 0, 0))
    for i, f in enumerate(frames): im.alpha_composite(f, (i * w, 0))
    return im

# ---------------- 휘두르기 (오른쪽으로 베기, 게임에서 방향대로 돌림) ----------------
def slash(size=24, n=5, cols=(WHITE, SILVER, GREY), width=3.2, sweep=150):
    out = []; cx = cy = size / 2; R = size / 2 - 1
    for k in range(n):
        c = C(size); t = (k + 1) / n
        a1 = -sweep / 2 + sweep * min(1, t * 1.3); a0 = a1 - sweep * 0.55 * (1 - max(0, t - 0.6) / 0.4 * 0.8)
        fade = max(0, t - 0.6) / 0.4
        for y in range(size):
            for x in range(size):
                d = math.hypot(x + 0.5 - cx, y + 0.5 - cy); a = math.degrees(math.atan2(y + 0.5 - cy, x + 0.5 - cx))
                if not (a0 <= a <= a1): continue
                u = (a - a0) / max(1, a1 - a0); wd = width * (0.3 + 0.7 * u) * (1 - fade * 0.7)
                if R - wd <= d <= R:
                    e = R - d
                    c.px(x, y, cols[0] if e < 1.1 else cols[1] if e < wd * 0.6 else cols[2])
        out.append(c.img())
    return out

def pillar(w=16, h=40, n=6, ramp=HOLY):
    out = []
    for k in range(n):
        c = C(w, h); t = k / (n - 1); grow = min(1, t * 2.2); fade = max(0, (t - 0.55) / 0.45)
        top = h - h * grow; half = (w / 2 - 1) * (1 - fade * 0.8)
        for y in range(int(top), h):
            for x in range(w):
                dx = abs(x + 0.5 - w / 2)
                if dx <= half: c.px(x, y, ramp[3] if dx < half * 0.35 else ramp[2] if dx < half * 0.7 else ramp[1])
        for j in range(4):  # 오르는 빛 알갱이
            yy = (h - 1) - ((k * 7 + j * 11) % h); xx = w / 2 + math.sin(j * 2.1 + k) * (w / 2 - 2)
            c.px(xx, yy, ramp[3])
        out.append(c.img())
    return out

# ---------------- 명중 ----------------
def burst(ramp, size=16, n=5, kind="star"):
    out = []; cx = cy = size / 2
    for k in range(n):
        c = C(size); t = k / (n - 1)
        if kind == "star":
            r = 2 + t * (size / 2 - 2)
            for j in range(8):
                a = j / 8 * 2 * math.pi + (0.4 if j % 2 else 0); L = r * (1 if j % 2 == 0 else 0.6)
                c.line(cx + math.cos(a) * r * 0.3, cy + math.sin(a) * r * 0.3, cx + math.cos(a) * L, cy + math.sin(a) * L, ramp[-1] if t < 0.5 else ramp[-2])
            if t < 0.5: c.disc(cx, cy, 2.5 - t * 3, ramp[-1])
        elif kind == "fire":
            r = 2 + t * 5
            if t < 0.8: c.disc(cx, cy, r, ramp[1]); c.disc(cx, cy, r * 0.7, ramp[2]); c.disc(cx, cy - 1, r * 0.4, ramp[3])
            for j in range(6):
                a = j / 6 * 2 * math.pi + k; c.px(cx + math.cos(a) * (r + 2), cy + math.sin(a) * (r + 2) - t * 3, ramp[3 if j % 2 else 2])
        elif kind == "shard":
            for j in range(6):
                a = j / 6 * 2 * math.pi + 0.3; d0, d1 = 1 + t * 4, 3 + t * 5
                c.line(cx + math.cos(a) * d0, cy + math.sin(a) * d0, cx + math.cos(a) * d1, cy + math.sin(a) * d1, ramp[2] if j % 2 else ramp[3])
            if t < 0.4: c.disc(cx, cy, 2, ramp[3])
        elif kind == "cross":
            L = 2 + t * 5
            c.line(cx, cy - L, cx, cy + L, ramp[3 if t < 0.6 else 2]); c.line(cx - L * 0.7, cy - 1, cx + L * 0.7, cy - 1, ramp[3 if t < 0.6 else 2])
            c.ring(cx, cy, 3 + t * 4, ramp[1], gaps=8, ph=k)
        elif kind == "plus":
            for j in range(3):
                x0 = cx - 4 + j * 4; y0 = cy + 3 - t * 8 - j
                c.line(x0 - 1, y0, x0 + 1, y0, ramp[2]); c.line(x0, y0 - 1, x0, y0 + 1, ramp[2]); c.px(x0, y0, ramp[3])
        elif kind == "ringburst":
            c.ring(cx, cy, 2 + t * 5.5, ramp[2], 1.2); c.ring(cx, cy, 1 + t * 3, ramp[3], 1)
        elif kind == "puff":
            for j in range(5):
                a = j / 5 * 2 * math.pi; r = 1 + t * 4
                c.disc(cx + math.cos(a) * r, cy + math.sin(a) * r * 0.7 - t * 2, 2.4 - t * 1.6, ramp[j % 3])
        out.append(c.img())
    return out

# ---------------- 투사체 (오른쪽을 향함, 2프레임 깜빡임) ----------------
def proj(kind):
    out = []
    for k in range(2):
        c = C(12)
        if kind == "arrow":
            c.line(1, 6, 9, 6, "#c8a878"); c.px(10, 6, WHITE); c.px(9, 5, SILVER); c.px(9, 7, SILVER); c.px(1, 5, WHITE); c.px(1, 7, WHITE)
        elif kind == "bolt":
            c.line(1, 6, 10, 6, SILVER); c.line(2, 5, 9, 5, WHITE); c.px(11, 6, WHITE)
        else:
            ramp = {"fire": FIRE[1:], "holy": HOLY, "dark": DARK, "time": TIME, "frost": ICE}[kind]
            if kind == "frost":
                c.line(2, 6, 10, 6, ramp[2]); c.line(5, 5, 9, 5, ramp[3]); c.px(11, 6, ramp[3]); c.px(4, 7, ramp[1])
            else:
                c.disc(7, 6, 3.2, ramp[1]); c.disc(7, 6, 2.2, ramp[2]); c.disc(7.5, 5.5, 1, ramp[3])
                for j in range(3): c.px(3 - j - k, 6 + (j % 2) * (1 if k else -1), ramp[1 + (j == 0)])
        out.append(c.img())
    return out

# ---------------- 범위 스킬 (48px = 지름 3칸 기준) ----------------
def explosion(ramp=FIRE, n=7):
    out = []; S = 48; cx = cy = S / 2
    for k in range(n):
        c = C(S); t = k / (n - 1)
        r = 4 + t * 18
        if t < 0.75:
            c.disc(cx, cy, r, ramp[1]); c.disc(cx, cy, r * 0.75, ramp[2]); c.disc(cx, cy - 1, r * 0.45, ramp[3]); c.disc(cx, cy - 2, r * 0.2, ramp[4])
        else:
            for j in range(10):
                a = j / 10 * 2 * math.pi; c.disc(cx + math.cos(a) * r * 0.8, cy + math.sin(a) * r * 0.6 - 2, 2.5, SMOKE[j % 3])
        for j in range(12):
            a = j / 12 * 2 * math.pi + 0.2; d = r + 2 + (j % 3)
            c.px(cx + math.cos(a) * d, cy + math.sin(a) * d, ramp[3 if j % 2 else 2])
        out.append(c.img())
    return out

def frostburst(n=6):
    out = []; S = 48; cx = cy = S / 2; rnd = random.Random(4)
    spikes = [(rnd.uniform(0, 2 * math.pi), rnd.uniform(6, 20)) for _ in range(14)]
    for k in range(n):
        c = C(S); t = k / (n - 1); grow = min(1, t * 2)
        c.ring(cx, cy, 6 + t * 16, ICE[2], 1.5)
        for a, d in spikes:
            x, y = cx + math.cos(a) * d, cy + math.sin(a) * d * 0.8
            hgt = 6 * grow * (1 - max(0, t - 0.7) / 0.3)
            if hgt >= 1:
                c.line(x, y, x, y - hgt, ICE[2]); c.line(x + 1, y, x + 1, y - hgt * 0.6, ICE[1]); c.px(x, y - hgt, ICE[3])
        out.append(c.img())
    return out

def ringfx(ramp, n=6, gaps=0, ticks=False):
    out = []; S = 48; cx = cy = S / 2
    for k in range(n):
        c = C(S); t = k / (n - 1); r = 5 + t * 18
        c.ring(cx, cy, r, ramp[2], 2, gaps=gaps, ph=k * 0.5); c.ring(cx, cy, r - 2, ramp[3], 1, gaps=gaps, ph=k * 0.5)
        if t > 0.2: c.ring(cx, cy, r * 0.6, ramp[1], 1)
        if ticks:
            for j in range(12):
                a = j / 12 * 2 * math.pi; c.line(cx + math.cos(a) * (r - 4), cy + math.sin(a) * (r - 4), cx + math.cos(a) * (r - 1), cy + math.sin(a) * (r - 1), ramp[3])
            a = -math.pi / 2 + t * 2 * math.pi; c.line(cx, cy, cx + math.cos(a) * r * 0.6, cy + math.sin(a) * r * 0.6, ramp[3])
        out.append(c.img())
    return out

def bubble(ramp=BLUE, n=6):
    out = []; S = 24; cx = cy = S / 2
    for k in range(n):
        c = C(S); t = k / (n - 1); r = 4 + min(1, t * 2) * 7
        c.ring(cx, cy, r, ramp[2], 1.2)
        for j in range(3):
            a = -2.4 + j * 0.25; c.px(cx + math.cos(a) * (r - 2), cy + math.sin(a) * (r - 2), ramp[3])
        if t > 0.6: c.ring(cx, cy, r + 1, ramp[1], 1, gaps=6, ph=k)
        out.append(c.img())
    return out

def chainfx(n=6):
    out = []; S = 24; cx = cy = S / 2
    for k in range(n):
        c = C(S); t = k / (n - 1); r = 10 - min(1, t * 2) * 4
        for j in range(10):
            a = j / 10 * 2 * math.pi + k * 0.3; x, y = cx + math.cos(a) * r, cy + math.sin(a) * r * 0.6
            c.ring(x, y, 1.6, HOLY[2 if j % 2 else 1], 1)
        if t > 0.4: c.line(cx - 3, cy - 3, cx + 3, cy + 3, HOLY[3]); c.line(cx + 3, cy - 3, cx - 3, cy + 3, HOLY[3])
        out.append(c.img())
    return out

def portal(n=7):
    out = []; S = 32; cx, cy = S / 2, S / 2 + 4
    for k in range(n):
        c = C(S); t = k / (n - 1); r = 3 + min(1, t * 1.6) * 11 * (1 - max(0, t - 0.75) / 0.25 * 0.7)
        for y in range(S):
            for x in range(S):
                d = math.hypot((x - cx) / 1.0, (y - cy) / 0.45)
                if d <= r: c.px(x, y, DARK[0] if d < r * 0.5 else DARK[1] if d < r * 0.85 else DARK[2])
        for j in range(6):
            a = j / 6 * 2 * math.pi + k * 0.7; c.px(cx + math.cos(a) * r, cy - 3 - t * 8 - (j % 3) * 2, DARK[3])
        out.append(c.img())
    return out

def meteor():
    out = []
    for k in range(2):
        c = C(16)
        c.disc(10, 6, 3.6, "#5a3a2a"); c.disc(10.5, 5.5, 2.4, "#8a5a3a"); c.px(11, 5, "#c88a5a")
        for j in range(6): c.px(7 - j, 9 + j * 0.8 + (k if j % 2 else 0), FIRE[3 - j % 3]); c.px(6 - j, 8 + j * 0.8, FIRE[2])
        out.append(c.img())
    return out

def tornado(n=4):
    """회오리바람 (24×32, 반복 4프레임): 위로 갈수록 넓어지는 고리를 층층이 쌓고, 층마다 좌우로 흔들림 + 앞쪽 반원은 밝게."""
    out = []; W, Hh = 24, 32; WIND = ["#5a7a8a", "#9ab8c4", "#d8ecf2", "#ffffff"]
    for k in range(n):
        c = C(W, Hh)
        for i, y in enumerate(range(28, 3, -3)):
            t = (28 - y) / 24; rx = 1.5 + t * 7; cx = W / 2 + math.sin(i * 0.9 + k * 1.57) * (0.6 + t)
            for s_ in range(0, 36):
                a = s_ / 36 * 2 * math.pi; x = cx + math.cos(a) * rx; yy = y + math.sin(a) * 1.4
                front = math.sin(a) > 0
                hl = (s_ + k * 9 + i * 5) % 36 < 6
                c.px(x, yy, WIND[3] if (front and hl) else WIND[2] if front else WIND[1])
        for j in range(4):
            a = j * 1.6 + k * 0.8; c.px(W / 2 + math.cos(a) * 11, 29 - (j % 2), WIND[0])
        out.append(c.img())
    return out

FX = {   # 이름: (프레임들)  — 프레임 크기는 그림 크기, 재생 시간은 js/vfx-pixel.js
    "slash": slash(), "slash_heavy": slash(32, 6, (WHITE, "#ffd2a0", "#d8401a"), 4.5, 170), "slash_holy": slash(24, 5, (WHITE, HOLY[2], HOLY[1])),
    "pillar_holy": pillar(), "pillar_heal": pillar(ramp=HEAL),
    "hit": burst(["#7a8294", SILVER, WHITE]), "hit_fire": burst(FIRE, kind="fire"), "hit_frost": burst(ICE, kind="shard"),
    "hit_holy": burst(HOLY, kind="cross"), "hit_dark": burst(DARK, kind="ringburst"), "hit_time": burst(TIME, kind="ringburst"),
    "hit_heal": burst(HEAL, kind="plus"), "puff": burst(SMOKE, kind="puff"),
    "p_arrow": proj("arrow"), "p_bolt": proj("bolt"), "p_fire": proj("fire"), "p_frost": proj("frost"), "p_holy": proj("holy"),
    "p_dark": proj("dark"), "p_time": proj("time"), "p_meteor": meteor(),
    "explosion": explosion(), "frostburst": frostburst(), "ring_gold": ringfx(HOLY), "ring_time": ringfx(TIME, ticks=True),
    "ring_dark": ringfx(DARK, gaps=8), "bubble": bubble(), "chain": chainfx(), "portal": portal(), "tornado": tornado(),
}

def main():
    rows = []
    for name, frames in FX.items():
        s = strip(frames); s.save(os.path.join(OUTD, f"{name}.png")); rows.append((name, s, frames[0].size, len(frames)))
    z = 4; W = max(s.width for _, s, _, _ in rows) * z + 20; H = sum(s.height * z + 10 for _, s, _, _ in rows)
    pv = Image.new("RGBA", (W, H), (42, 47, 58, 255)); y = 0
    for _, s, _, _ in rows: pv.alpha_composite(s.resize((s.width * z, s.height * z), Image.NEAREST), (10, y)); y += s.height * z + 10
    pv.save(os.path.join(PREV, "fx_preview.png"))
    for name, _, size, n in rows: print(f"{name}: {size[0]}x{size[1]} x{n}")

if __name__ == "__main__":
    main()
