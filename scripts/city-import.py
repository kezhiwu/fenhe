# 导入城市图：把 16:9 原图缩成游戏用的 public/cities/<代号>.webp（1280×720），并更新清单 src/ui/art/citylist.ts
# 州的风物图（region_<代号>）存到 public/regions/，清单 src/ui/art/regionlist.ts；结局图（end_<代号>）存到 public/ui/
# 用法：python3 scripts/city-import.py <原图文件夹> [<原图文件夹> ...]   文件名 city_<代号>.<webp|png|jpg>
import sys, os, glob, re, json
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'cities')
REG = os.path.join(ROOT, 'public', 'regions')
W, H = 1280, 720
os.makedirs(OUT, exist_ok=True); os.makedirs(REG, exist_ok=True)

def one(f):
    m = re.fullmatch(r'(city|region|end)_([a-z0-9_]+)', os.path.splitext(os.path.basename(f))[0])
    if not m:
        return f'跳过（文件名不是 city_、region_、end_ 开头）：{f}'
    to = {'city': os.path.join(OUT, m.group(2)), 'region': os.path.join(REG, m.group(2)), 'end': os.path.join(ROOT, 'public', 'ui', 'end_' + m.group(2))}[m.group(1)]
    im = Image.open(f).convert('RGB')
    w, h = im.size
    if w * H > h * W:  # 太宽裁两边，太高裁上下
        nw = round(h * W / H); im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    elif w * H < h * W:
        nh = round(w * H / W); im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    im.resize((W, H), Image.LANCZOS).save(to + '.webp', 'WEBP', quality=66, method=6)

files = [f for d in sys.argv[1:] for e in ('webp', 'png', 'jpg', 'jpeg') for f in glob.glob(os.path.join(d, '**', '*.' + e), recursive=True)]
with ThreadPoolExecutor(4) as ex:
    for r in ex.map(one, files):
        if r: print(r)
ids = sorted(os.path.splitext(n)[0] for n in os.listdir(OUT) if n.endswith('.webp'))
with open(os.path.join(ROOT, 'src', 'ui', 'citylist.ts'), 'w') as fo:
    fo.write('// 自动生成（scripts/city-import.py）：public/cities/ 里有的城市图\n')
    fo.write('export const CITY_IDS = ' + json.dumps(ids).replace('"', "'") + ' as const;\n')
regs = sorted(os.path.splitext(n)[0] for n in os.listdir(REG) if n.endswith('.webp'))
with open(os.path.join(ROOT, 'src', 'ui', 'regionlist.ts'), 'w') as fo:
    fo.write('// 自动生成（scripts/city-import.py）：public/regions/ 里有的州郡风物图\n')
    fo.write('export const REGION_IDS = ' + json.dumps(regs).replace('"', "'") + ' as const;\n')
print(f'处理 {len(files)} 张，共 {len(ids)} 张，{sum(os.path.getsize(os.path.join(OUT, i + ".webp")) for i in ids) / 1e6:.1f} MB')
