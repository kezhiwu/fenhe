"""任务树卡片上的小图：把 src/data/trees/*.ts 里用到的图（@e:… @c:… @r:… @i:… @p:… @u:… @x:…）裁成 264×152，
每 100 张拼成一张 public/thumbs/t<n>.webp（10 列），并更新 src/ui/art/thumblist.ts。原来的次序不动，新图接在后面。
用法：python3 scripts/thumb-atlas.py        只补新的（老的几张大图里没有变动就不重写）
      python3 scripts/thumb-atlas.py --all  全部重做"""
import os, re, sys
from concurrent.futures import ProcessPoolExecutor
from glob import glob
from PIL import Image, ImageChops, ImageEnhance, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/'
PUB = ROOT + 'public/'
LIST = ROOT + 'src/ui/art/thumblist.ts'
W, H, COLS, PER = 264, 152, 10, 100
PAPER = (240, 230, 208)
DIR = {'e': 'events/', 'c': 'cities/', 'r': 'regions/', 'i': 'ui/', 'x': 'thumbs/'}
ART = re.findall(r'"([a-z0-9_]+)"', open(ROOT + 'src/ui/art/artlist.ts').read().split('ART_IDS')[1])
UNITS = re.findall(r"'([a-z0-9_]+)'", open(ROOT + 'src/ui/art/unitlist.ts').read())


def fit(im, w, h, fy=0.4):
    r = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * r + .4), round(im.height * r + .4)), Image.LANCZOS)
    x, y = (im.width - w) // 2, int((im.height - h) * fy)
    return im.crop((x, y, x + w, y + h))


def bust(i):
    k = ART.index(i)
    a = Image.open(f'{PUB}portraits/p-{k // 9}.webp').convert('RGB')
    c = k % 9
    return a.crop((c % 3 * 430, c // 3 * 602, c % 3 * 430 + 430, c // 3 * 602 + 602))


def unit(i):
    k = UNITS.index(i)
    a = Image.open(f'{PUB}unit/u{k // 36}.webp').convert('RGB')
    s, c = a.width // 6, k % 36
    return a.crop((c % 6 * s, c // 6 * s, c % 6 * s + s, c // 6 * s + s))


def near(im, part=0.5):
    """城和州的大图远看都是一片浅绿：挑屋子最密的一块放大"""
    im = fit(im, 880, 495, 0.4)
    g = im.convert('L').filter(ImageFilter.FIND_EDGES).crop((8, 8, 872, 487)).resize((108, 60), Image.BOX)
    v = list(g.tobytes())
    cw, ch = int(108 * part), int(108 * part * H / W)
    add = [[0] * 109 for _ in range(61)]
    for y in range(60):
        for x in range(108):
            add[y + 1][x + 1] = v[y * 108 + x] + add[y][x + 1] + add[y + 1][x] - add[y][x]
    _, _, x, y = max((add[y + ch][x + cw] - add[y][x + cw] - add[y + ch][x] + add[y][x], -abs(x + cw / 2 - 54), x, y) for y in range(61 - ch) for x in range(109 - cw))
    x, y = 8 + x * 8, 8 + max(0, y - 4) * 8
    b = im.crop((x, y, x + cw * 8, y + ch * 8)).resize((W, H), Image.LANCZOS)
    return ImageEnhance.Contrast(ImageEnhance.Color(b).enhance(1.25)).enhance(1.12)


def small(tag):
    t, i = tag.split(':')
    if t == 'p':  # 半身像只取头脸
        b = bust(i)
        ch = int(430 * H / W)
        paper = b.crop((4, 4, 30, 30)).resize((1, 1)).getpixel((0, 0))
        g = ImageChops.difference(b.crop((90, 0, 340, 300)), Image.new('RGB', (250, 300), paper)).convert('L').point(lambda v: 255 if v > 34 else 0)
        rows = list(g.resize((1, 300), Image.BOX).tobytes())
        top = next((y for y, v in enumerate(rows) if v > 22), 20)
        y = max(0, min(b.height - ch, top - 16))
        return b.crop((0, y, 430, y + ch)).resize((W, H), Image.LANCZOS)
    if t == 'u':
        return fit(unit(i), W, H, 0.42)
    im = Image.open(PUB + DIR[t] + i + '.webp').convert('RGB')
    return near(im) if t in 'cr' else fit(im, W, H, 0.4)


def main():
    used = sorted({m for p in glob(ROOT + 'src/data/trees/*.ts') for m in re.findall(r' @([ecripux]:[A-Za-z0-9_]+)', open(p).read())})
    old = re.findall(r"'([ecripux]:[A-Za-z0-9_]+)'", open(LIST).read()) if os.path.exists(LIST) else []
    keep = [x for x in old if x in used]
    every = '--all' in sys.argv or keep != old  # 有删掉的，后面的位置全变了
    ids = keep + [x for x in used if x not in keep]
    with ProcessPoolExecutor(4) as pool:
        for n in range(0, len(ids), PER):
            part, f = ids[n:n + PER], f'{PUB}thumbs/t{n // PER}.webp'
            if not every and os.path.exists(f) and old[n:n + PER] == part:
                continue
            sheet = Image.new('RGB', (W * COLS, H * ((len(part) + COLS - 1) // COLS)), PAPER)
            for k, im in enumerate(pool.map(small, part)):
                sheet.paste(im, (k % COLS * W, k // COLS * H))
            sheet.save(f, quality=74, method=4)
            print(os.path.basename(f), sheet.size, os.path.getsize(f) // 1024, 'KB')
    with open(LIST, 'w') as o:
        o.write('// 任务树小图的次序，由 scripts/thumb-atlas.py 写出，不要手改\nexport const THUMBS: readonly string[] = [\n')
        for n in range(0, len(ids), 12):
            o.write('  ' + ', '.join(f"'{x}'" for x in ids[n:n + 12]) + ',\n')
        o.write('];\n')
    print(len(ids), '张小图')


if __name__ == '__main__':
    main()
