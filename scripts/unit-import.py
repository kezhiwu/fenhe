# 导入兵种图：缩成 288×288 一格，6 列拼成 public/unit/u<n>.webp（每张 36 格），并更新清单 src/ui/art/unitlist.ts
# 用法：python3 scripts/unit-import.py <原图文件夹>   文件名 unit_<代号>.<webp|png|jpg>；缩好的单张存在 art/unit/，下次只补新的也能拼
import sys, os, glob, re, json
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART, OUT = os.path.join(ROOT, 'art', 'unit'), os.path.join(ROOT, 'public', 'unit')
PX, COLS, N = 288, 6, 36
os.makedirs(ART, exist_ok=True); os.makedirs(OUT, exist_ok=True)
files = [f for d in sys.argv[1:] for e in ('webp', 'png', 'jpg', 'jpeg') for f in glob.glob(os.path.join(d, '**', 'unit_*.' + e), recursive=True)]
for f in files:
    im = Image.open(f).convert('RGB'); w, h = im.size; s = min(w, h)
    x, y = (w - s) // 2, (h - s) // 2
    im.crop((x, y, x + s, y + s)).resize((PX, PX), Image.LANCZOS).save(os.path.join(ART, re.sub(r'^unit_', '', os.path.splitext(os.path.basename(f))[0]) + '.webp'), 'WEBP', quality=88, method=6)
ids = sorted(os.path.splitext(n)[0] for n in os.listdir(ART) if n.endswith('.webp'))
for old in glob.glob(os.path.join(OUT, '*.webp')): os.remove(old)
size = 0
for k in range(-(-len(ids) // N)):
    part = ids[k * N:k * N + N]
    im = Image.new('RGB', (COLS * PX, N // COLS * PX), (230, 218, 192))
    for i, u in enumerate(part): im.paste(Image.open(os.path.join(ART, u + '.webp')).convert('RGB'), (i % COLS * PX, i // COLS * PX))
    p = os.path.join(OUT, f'u{k}.webp'); im.save(p, 'WEBP', quality=78, method=6); size += os.path.getsize(p)
with open(os.path.join(ROOT, 'src', 'ui', 'unitlist.ts'), 'w') as fo:
    fo.write('// 自动生成（scripts/unit-import.py）：有图的兵种，第 i 个在 unit/u<i//36>.webp 第 i%36 格（6 列 6 行）\n')
    fo.write('export const UNIT_IDS = ' + json.dumps(ids).replace('"', "'") + ';\n')
print(f'处理 {len(files)} 张，共 {len(ids)} 种，{size / 1e6:.1f} MB')
