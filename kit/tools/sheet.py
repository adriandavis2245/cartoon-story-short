"""sheet.py — contact sheet of rendered frames with frame labels.
  python tools/sheet.py <framesDir> <out.jpg> [--cols 4] [--every N] [--max 16] [--width 1600]
"""
import argparse, glob, os, re
from PIL import Image, ImageDraw, ImageFont


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('out')
    ap.add_argument('--cols', type=int, default=4); ap.add_argument('--every', type=int, default=1)
    ap.add_argument('--max', type=int, default=24); ap.add_argument('--width', type=int, default=1600)
    a = ap.parse_args()
    files = sorted(glob.glob(os.path.join(a.src, 'f*.jpg')))[::a.every]
    if len(files) > a.max:
        step = len(files) / a.max
        files = [files[int(i * step)] for i in range(a.max)]
    if not files:
        raise SystemExit('no frames in ' + a.src)
    cols = min(a.cols, len(files)); rows = (len(files) + cols - 1) // cols
    tw = a.width // cols; im0 = Image.open(files[0]); th = int(tw * im0.height / im0.width)
    sheet = Image.new('RGB', (cols * tw, rows * (th + 26)), (24, 22, 28)); d = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.truetype('arial.ttf', 18)
    except OSError:
        font = ImageFont.load_default()
    for i, f in enumerate(files):
        x, y = (i % cols) * tw, (i // cols) * (th + 26)
        sheet.paste(Image.open(f).convert('RGB').resize((tw, th), Image.LANCZOS), (x, y + 26))
        n = int(re.findall(r'\d+', os.path.basename(f))[0])
        d.text((x + 6, y + 4), f'f{n}  {n / 30:.2f}s', fill=(235, 230, 240), font=font)
    sheet.save(a.out, quality=88); print('wrote', a.out, f'({len(files)} frames)')


if __name__ == '__main__':
    main()
