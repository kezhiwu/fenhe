# 导入事件场面图：把原图缩成 public/events/<事件代号>.webp（宽 1440），并更新清单 src/ui/art/scenelist.ts
# 用法：python3 scripts/scene-import.py <原图文件夹>   文件名 ev_<代号>.<webp|png|jpg>
import sys, os, glob, re, json
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'events')
W = 1440
# 原图带白边或框线的，先按比例裁掉（左、上、右、下）
TRIM = json.load(open(os.path.join(ROOT, 'scripts', 'scene-trim.json')))
os.makedirs(OUT, exist_ok=True)

def one(f):
    m = re.fullmatch(r'ev_([a-z0-9_]+)', os.path.splitext(os.path.basename(f))[0])
    if not m: return f'跳过（文件名不是 ev_<代号>）：{f}'
    im = Image.open(f).convert('RGB'); w, h = im.size
    if m.group(1) in TRIM:
        a, b, c, d = TRIM[m.group(1)]; im = im.crop((round(a * w), round(b * h), round(c * w), round(d * h))); w, h = im.size
    im.resize((W, round(h * W / w)), Image.LANCZOS).save(os.path.join(OUT, m.group(1) + '.webp'), 'WEBP', quality=68, method=6)

files = [f for e in ('webp', 'png', 'jpg', 'jpeg') for f in glob.glob(os.path.join(sys.argv[1], '**', 'ev_*.' + e), recursive=True)]
with ThreadPoolExecutor(4) as ex:
    for r in ex.map(one, files):
        if r: print(r)
ids = sorted(os.path.splitext(n)[0] for n in os.listdir(OUT) if n.endswith('.webp'))
with open(os.path.join(ROOT, 'src', 'ui', 'scenelist.ts'), 'w') as fo:
    fo.write('// 自动生成（scripts/scene-import.py）：public/events/ 里有的事件场面图\n')
    fo.write('export const SCENE_IDS = ' + json.dumps(ids).replace('"', "'") + ' as const;\n')
print(f'处理 {len(files)} 张，共 {len(ids)} 张，{sum(os.path.getsize(os.path.join(OUT, i + ".webp")) for i in ids) / 1e6:.1f} MB')
