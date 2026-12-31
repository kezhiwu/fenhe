# 战斗画面的小人图集：把抠好底的兵种图裁边、拆开叠在一起的几个人、一律翻成朝右，拼成 public/unit/men.webp，并写出 src/ui/scene/battle/men.gen.ts
# 用法：python3 scripts/men-atlas.py <抠好的图所在文件夹>（一张一个，<代号>.png 或 .webp，1024×1024 透明底）
import json, os, re, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC = sys.argv[1]
TALL, WIDTH = 176, 2048  # 一个站着的人画多少像素高；图集多宽
# 百姓和牛车取自城池画面的小图（public/tiles/life.webp），代号写成 life:<名字>
LIFE, SPR = Image.open(os.path.join(ROOT, 'public', 'tiles', 'life.webp')).convert('RGBA'), json.loads(re.search(r"SPR[^=]*= (\{.*?\});", open(os.path.join(ROOT, 'src/ui/scene/tiles.gen.ts'), encoding='utf8').read(), re.S)[1].replace("'", '"'))
def load(i):
    if i.startswith('life:'): x, y, w, h = SPR[i[5:]]; return LIFE.crop((x, y, x + w, y + h))
    return next(Image.open(p).convert('RGBA') for p in (os.path.join(SRC, i + e) for e in ('.png', '.webp')) if os.path.exists(p))

# 拆开的几个人：坐标是原图的千分之几
HJ1 = [(370, 0), (370, 250), (400, 300), (400, 350), (432, 470), (432, 500), (418, 520), (418, 640), (427, 700), (427, 790), (415, 800), (415, 900), (482, 930), (482, 1000)]
HJ2 = [(588, 0), (588, 260), (640, 300), (645, 350), (640, 440), (668, 480), (668, 600), (655, 640), (648, 800), (650, 880), (665, 930), (665, 1000)]
HI = [(478, 0), (478, 440), (462, 470), (448, 505), (448, 555), (484, 575), (484, 800), (493, 900), (493, 958), (470, 975), (470, 1000)]
HA = [(330, 250), (380, 330), (440, 480), (515, 560), (520, 640), (640, 690), (640, 750), (560, 770), (575, 830), (645, 960), (645, 1000)]
left, right = lambda b: [(0, 0)] + b + [(0, 1000)], lambda b: b + [(1000, 1000), (1000, 0)]
mid = lambda a, b: a + b[::-1]
WD = [(0, 380), (180, 200), (180, 120), (330, 120), (345, 200), (430, 260), (480, 380), (505, 470), (510, 545), (560, 480), (615, 510), (615, 670), (520, 690), (505, 1000), (400, 1000), (330, 800), (280, 720), (225, 690), (215, 585), (130, 565), (80, 505), (0, 495)]
QZ = [(0, 0), (862, 0), (862, 300), (882, 380), (882, 480), (880, 560), (892, 620), (900, 700), (900, 780), (930, 880), (930, 1000), (0, 1000)]
XZ = [(0, 0), (800, 0), (800, 400), (830, 430), (845, 500), (880, 530), (960, 560), (960, 1000), (0, 1000)]
# 代号: (原图, 翻不翻, 人有多高〔占裁边后图高的几分之几〕, 图里几个人, 迈腿〔胯在哪儿, 两腿当中在哪儿〕或 None, 裁哪一块, 淡影要不要抹掉)
M = {}
def add(k, ph, n=1, leg=None, flip=0, poly=None, clean=0, src=None, fine=1): M[k] = (src or k, flip, ph, n, leg, poly, clean, fine)
add('han_inf', .92, 1, (.74, .55), poly=left(HI)); add('han_inf_2', .98, 1, (.74, .38), poly=right(HI), src='han_inf')
add('han_arc', .97, 1, None, poly=[(500, 0), (500, 545)] + HA[4:6] + [(655, 700), (655, 742), (700, 760), (700, 1000), (1000, 1000), (1000, 0)]); add('han_arc_2', 1.18, 1, None, poly=[(0, 250)] + HA + [(0, 1000)], src='han_arc')
add('han_cav', .60, flip=1); add('hubaoqi', .62, flip=1); add('baima', .65, 4)
add('huangjin', .87, 1, (.78, .55), poly=left(HJ1)); add('huangjin_2', .83, 1, (.80, .45), poly=mid(HJ1, HJ2), src='huangjin'); add('huangjin_3', .88, 1, (.80, .35), poly=right(HJ2), src='huangjin')
add('qingzhou', .95, 3, poly=QZ); add('baier', .88, 4); add('danyang', .98, 1, (.74, .5)); add('jiefan', .97, 1, (.80, .42), flip=1, poly=[(160, 0), (1000, 0), (1000, 1000), (160, 1000)])
add('tengjia', .96, 4); add('wudang', .92, poly=WD, clean=1); add('xiandeng', .98, 5); add('xianzhen', .84, 6, poly=XZ)
add('arab_inf', .98, 1, (.83, .55)); add('arab_arc', .86, flip=1); add('arab_cav', .61, 2, flip=1); add('arab_elite', .61)
add('ger_inf', .90, 1, (.78, .5)); add('ger_arc', .95, 1, (.72, .6)); add('ger_cav', .63, flip=1); add('ger_elite', .98, 1, (.74, .5), flip=1, clean=1)
add('ind_inf', .98, 1, (.76, .5)); add('ind_arc', .94); add('ind_cav', .53, 2, fine=.8); add('ind_elite', .45, 6, flip=1, fine=.7)
add('kor_inf', .80, 1, (.82, .5)); add('kor_arc', .94); add('kor_cav', .66, flip=1); add('kor_elite', .63)
add('kush_inf', .98, 1, (.80, .5)); add('kush_cav', .63); add('kush_elite', .42, 3, fine=.7)
add('nan_inf', .98, 1, (.75, .5)); add('nan_arc', .98, 1, (.70, .5)); add('nomad_inf', .98, 1, (.84, .5)); add('nomad_cav', .66, flip=1); add('nomad_elite', .56, flip=1)
add('pers_inf', .90, 3); add('pers_arc', .63, flip=1); add('pers_cav', .655, flip=1); add('pers_elite', .95, 3)
add('rome_inf', .98, 2); add('rome_arc', .95, 2); add('rome_cav', .69); add('rome_elite', .98, 1, (.70, .5)); add('sar_elite', .64)
add('tam_inf', .98, 1, (.82, .5)); add('tam_elite', .92, 1, (.85, .5)); add('wa_inf', .84, 1, (.74, .42)); add('wa_arc', .90, 1, (.76, .4)); add('wa_cav', .69); add('wa_elite', .96, 3)
add('xi_inf', .98, 1, (.82, .5), flip=1); add('xi_cav', .70, flip=1); add('xi_elite', .94, 1, (.82, .5), flip=1); add('nan_elite', .30, 14, fine=.55)
for i, (n, leg) in enumerate([('farm5', None), ('farm2', (.64, .5)), ('east0', (.66, .5)), ('farm4', (.64, .45)), ('trade1', (.66, .5))]): add(f'folk{i}', 1, 1, leg, flip=1, src=f'life:{n}')
add('oxcart', .93, 1, flip=1, src='life:trade4')

def cut(k):
    src, flip, ph, n, leg, poly, clean, fine = M[k]; im = load(src); W, H = im.size; a = im.getchannel('A')
    if poly:
        m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).polygon([(x * W / 1000, y * H / 1000) for x, y in poly], fill=255); a = ImageChops.multiply(a, m.filter(ImageFilter.GaussianBlur(.8)))
    if k == 'han_arc':  # 后腿被跪着的那人挡住了，照着前腿补一条
        im.putalpha(a); u = lambda x, y: (round(x * W / 1000), round(y * H / 1000)); front = im.crop((*u(748, 715), *u(900, 890)))
        rear = Image.merge('RGBA', (*front.convert('RGB').point(lambda v: int(v * .8)).split(), front.getchannel('A'))); under = Image.new('RGBA', im.size, (90, 70, 50, 0)); under.paste(rear, u(556, 682)); im = Image.alpha_composite(under, im); a = im.getchannel('A')
    if clean:  # 原图里没画完的淡影：又亮又灰的像素抹掉
        h, s, v = im.convert('RGB').convert('HSV').split(); ghost = ImageChops.multiply(v.point(lambda x: 255 if x > 150 else 0), s.point(lambda x: 255 if x < 62 else 0)).filter(ImageFilter.MaxFilter(3))
        a = ImageChops.subtract(a, ghost)
    a = a.point(lambda x: 0 if x < 70 else min(255, int((x - 70) * 1.5)))
    im.putalpha(a); im = im.crop(a.point(lambda x: 255 if x > 90 else 0).getbbox())
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT); leg = leg and (leg[0], round(1 - leg[1], 2))
    tall = round(TALL * fine); s = tall / (ph * im.height); im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
    im = Image.merge('RGBA', (*im.convert('RGB').filter(ImageFilter.UnsharpMask(1, 60, 2)).split(), im.getchannel('A')))
    low = im.getchannel('A').crop((0, int(im.height * .82), im.width, im.height)); px = low.load(); xs = [x for x in range(low.width) for y in range(0, low.height, 2) if px[x, y] > 128]
    return im, round(sum(xs) / len(xs)) if xs else im.width // 2, tall, n, leg

pics = {k: cut(k) for k in M}; x = y = row = 0; at = {}
for k in sorted(pics, key=lambda k: (-pics[k][0].height, k)):
    im = pics[k][0]
    if x + im.width + 2 > WIDTH: x, y, row = 0, y + row + 2, 0
    at[k] = (x, y); x += im.width + 2; row = max(row, im.height)
sheet = Image.new('RGBA', (WIDTH, y + row), (90, 70, 50, 0))
for k, p in at.items(): sheet.paste(pics[k][0], p)
out = os.path.join(ROOT, 'public', 'unit', 'men.webp'); sheet.save(out, 'WEBP', quality=80, alpha_quality=80, method=6)
with open(os.path.join(ROOT, 'src/ui/scene/battle/men.gen.ts'), 'w', encoding='utf8') as f:
    f.write('// 自动生成（scripts/men-atlas.py）：战斗画面的小人在 unit/men.webp 里的位置，一律朝右\n')
    f.write('/** [x, y, 宽, 高, 脚下当中的 x, 一个站着的人多高, 图里几个人, 胯的高度, 两腿当中]；后两样没有的不迈腿 */\nexport const MEN: Record<string, readonly number[]> = {\n')
    for k in M: im, cx, tall, n, leg = pics[k]; f.write(f"  {k}: {json.dumps([*at[k], *im.size, cx, tall, n, *(leg or ())])},\n")
    f.write('};\n')
print(len(pics), '个', sheet.size, os.path.getsize(out) // 1024, 'KB')
