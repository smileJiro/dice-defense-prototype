"""portraits.py — 스프라이트 시트(대기 동작 첫 프레임)에서 흉상 초상화를 잘라 냄 → art/px/portraits/<id>.png
   128 프레임: 64×64 (머리·상반신) · 256 프레임: 128×128. 확대하지 않음 (화면에서 정수배로 키움)"""
import os, glob
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art', 'px')
OUT = os.path.join(ROOT, 'portraits')

def bust(sheet):
    fw = sheet.width // 4
    fr = sheet.crop((0, 0, fw, fw))
    if fw == 128:
        box = (30, 14, 94, 78)
    else:
        box = (64, 24, 192, 152)
    # 머리 위쪽이 잘리지 않게: 그림의 맨 위가 상자보다 위면 조금 올림 (최대 10px)
    bb = fr.getbbox()
    if bb and bb[1] < box[1]:
        d = min(10, box[1] - bb[1])
        box = (box[0], box[1] - d, box[2], box[3] - d)
    return fr.crop(box)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    n = 0
    for f in glob.glob(os.path.join(ROOT, 'units', '*.png')) + glob.glob(os.path.join(ROOT, 'enemies', '*.png')):
        k = os.path.splitext(os.path.basename(f))[0]
        if k.startswith('_'):
            continue
        bust(Image.open(f).convert('RGBA')).save(os.path.join(OUT, k + '.png')); n += 1
    print(n, 'portraits')
