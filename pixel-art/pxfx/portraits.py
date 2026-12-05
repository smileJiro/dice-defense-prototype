"""portraits.py — 시트의 대기 동작 첫 프레임에서 흉상을 잘라 냄 → art/px/portraits/<id>.png
   128 프레임 → 64×64 · 256 프레임 → 128×128. 머리 꼭대기(몸 가운데 열의 맨 위 픽셀) 4px 위부터. 확대하지 않음"""
import glob, os
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art', 'px')
os.makedirs(os.path.join(ROOT, 'portraits'), exist_ok=True)
for p in glob.glob(os.path.join(ROOT, 'units', '*.png')) + glob.glob(os.path.join(ROOT, 'enemies', '*.png')):
    k = os.path.splitext(os.path.basename(p))[0]
    im = Image.open(p).convert('RGBA'); F = im.width // 4; fr = im.crop((0, 0, F, F)); a = fr.getchannel('A')
    S, cx = (64, 58) if F == 128 else (128, 128)
    bb = fr.getbbox()
    if k == 'wolf': cx = bb[2] - 24   # 네 발 짐승: 머리가 앞(오른쪽)에 있음
    top = min(y for y in range(F) for x in range(cx - 14, cx + 14) if a.getpixel((x, y)) > 0)
    y0 = max(0, top - 4); fr.crop((cx - S // 2, y0, cx + S // 2, y0 + S)).save(os.path.join(ROOT, 'portraits', k + '.png'))
