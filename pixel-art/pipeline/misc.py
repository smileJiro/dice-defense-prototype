"""misc.py — 작은 공용 그림 (발밑 그림자 등)"""
import os
from PIL import Image
from palette import SHADOW
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art', 'px', 'misc')

def shadow(w=28, h=8):
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0)); px = im.load()
    cx, cy = (w - 1) / 2, (h - 1) / 2
    for y in range(h):
        for x in range(w):
            k = ((x - cx) / (w / 2)) ** 2 + ((y - cy) / (h / 2)) ** 2
            if k <= 1:
                px[x, y] = SHADOW + (110 if k > 0.55 else 150,)
    return im

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    shadow().save(os.path.join(OUT, 'shadow.png'))
    print('ok')
