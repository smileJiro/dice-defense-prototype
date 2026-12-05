"""fxpack.py — pixelfx 시트(records 형식)를 게임용 가로 띠로 묶음 → art/px/fx/<이름>.png + fx.json
   먼저: vendor에서 node tools/render.mjs <id> --sheet --no-actor --out ../fxsrc/<묶음> (README 참고)
   프레임은 15fps 안팎으로 솎고, 모든 프레임의 빈 테두리를 잘라 냄. anchor: 'c' = 그림 가운데 · 'p' = 효과의 원점(발밑)"""
import json, os
from PIL import Image
H = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(H, 'fxsrc'); OUT = os.path.join(H, '..', '..', 'art', 'px', 'fx')
J = [  # 이름, 묶음, id, 기준
  ('slash', 'base', 'melee/sword-slash', 'c'), ('slash_heavy', 'base', 'melee/heavy-cleave', 'c'),
  ('hit_phys', 'base', 'impacts/hit-spark', 'c'), ('crit', 'base', 'impacts/crit-hit', 'c'),
  *[(f'hit_{e}', e, 'impacts/hit-spark', 'c') for e in ('fire', 'ice', 'holy', 'dark', 'time', 'life')],
  ('heal', 'base', 'holy/heal-aoe', 'p'), ('death', 'base', 'spawn/poof', 'p'), ('spawn', 'base', 'spawn/spawn-portal', 'p'),
  ('stun', 'base', 'status/stunned', 'p'), ('burn', 'base', 'status/burning', 'p', 2), ('freeze', 'base', 'ice/snowflake-burst', 'c'),
  ('shield', 'base', 'holy/divine-shield', 'p'), ('buff', 'base', 'holy/blessing', 'p'),
  # 투사체 (날아가는 중 반복 — 기준점 = 머리. 오른쪽을 봄, 게임이 방향대로 돌림). 속성은 화염구를 팔레트만 바꿈 (fxsrc/pals.json)
  ('p_arrow', 'base', 'projectiles/arrow', 'p'), ('p_fire', 'base', 'fire/fireball', 'p'), ('p_frost', 'base', 'ice/ice-lance', 'p'),
  *[(f'p_{e}', e, 'fire/fireball', 'p') for e in ('dark', 'holy', 'bolt', 'time', 'life')],
  # 스킬 (abilities.js의 fx 이름 → vfx-fx.js가 고름)
  ('sk_blast', 'base', 'explosions/small-explosion', 'p'), ('sk_meteor', 'base', 'fire/meteor', 'p'), ('sk_frost', 'base', 'ice/frost-nova', 'p'),
  ('sk_smite', 'base', 'holy/smite', 'p'), ('sk_zap', 'base', 'lightning/zap-hit', 'c'), ('sk_time', 'base', 'arcane/time-stop', 'p'),
  ('sk_spin', 'base', 'melee/spin-slash', 'c'), ('sk_dark', 'base', 'shadow/dark-explosion', 'p'),
]
os.makedirs(OUT, exist_ok=True); index = {}
for name, grp, fid, mode, *opt in J:
    base = os.path.join(SRC, grp, *fid.split('/')); stem = fid.split('/')[1]
    meta = json.load(open(os.path.join(base, stem + '.json'))); m = meta['meta']['pixelfx']
    sheet = Image.open(os.path.join(base, stem + '.png')).convert('RGBA')
    fw, fh = m['frameSize']; cols = m['columns']; n = m['frames']; fps = m['fps']
    step = max(1, round(fps / 15)); keep = list(range(0, n, step))[opt[0] if opt else 0:]
    if len(keep) > 24: keep = [keep[round(i * (len(keep) - 1) / 23)] for i in range(24)]
    frames = [sheet.crop(((i % cols) * fw, (i // cols) * fh, (i % cols) * fw + fw, (i // cols) * fh + fh)) for i in keep]
    while frames and not frames[-1].getbbox(): frames.pop()
    boxes = [f.getbbox() for f in frames if f.getbbox()]
    if not boxes: print('빈 효과', name); continue
    x0 = min(b[0] for b in boxes); y0 = min(b[1] for b in boxes); x1 = max(b[2] for b in boxes); y1 = max(b[3] for b in boxes)
    w, h = x1 - x0, y1 - y0; strip = Image.new('RGBA', (w * len(frames), h))
    for i, f in enumerate(frames): strip.paste(f.crop((x0, y0, x1, y1)), (i * w, 0))
    strip.save(os.path.join(OUT, name + '.png'))
    px, py = m['pivot']; anchor = [w / 2, h / 2] if mode == 'c' else [px - x0, py - y0]
    index[name] = {'file': name + '.png', 'w': w, 'h': h, 'frames': len(frames), 'fps': round(fps / step), 'anchor': [round(anchor[0]), round(anchor[1])], 'loop': bool(m.get('loop'))}
    print(name, w, h, len(frames), index[name]['anchor'])
json.dump(index, open(os.path.join(OUT, 'fx.json'), 'w'), indent=1)
# index.html을 파일로 바로 열면(file://) fetch가 막힘 → 같은 목록을 스크립트로도 냄 (window.PX_FX)
open(os.path.join(OUT, 'fx.js'), 'w', encoding='utf-8').write('/* fxpack.py가 만듦 — 직접 고치지 않음 */
window.PX_FX=' + json.dumps(index, separators=(',', ':')) + ';
')
