# 把立绘拼成大图，减少发布时的文件数（上限 512 个）
#   圆头像  art/heads/<id>.webp      → public/portraits/heads-<n>.webp（每张 10×10 格，每格 128×128）
#   半身像  art/portraits/<id>.webp  → public/portraits/p-<n>.webp（每张 3×3 格，每格 430×602）
#   清单    src/ui/art/artlist.ts：ART_IDS（按 id 排序，第 i 个在图集第 i//100 张第 i%100 格、拼图第 i//9 张第 i%9 格）、HEAD_V（版本号，换图后浏览器不用旧缓存）
# 用法：python3 scripts/head-atlas.py（portrait-import.py 结束时会自动调用）
import os, json, hashlib, glob
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HEADS = os.path.join(ROOT, 'art', 'heads')
BUSTS = os.path.join(ROOT, 'art', 'portraits')
OUT = os.path.join(ROOT, 'public', 'portraits')
N, COLS, PX = 100, 10, 128
BN, BC, BW, BH = 9, 3, 430, 602

def sheet(ids, k, n, cols, w, h, src, name, q):
    # 末一张也铺满整张：界面按固定行数定位，短了会被拉长、错位
    im = Image.new('RGB', (cols * w, n // cols * h), (230, 218, 192))
    for i, pid in enumerate(ids[k * n:k * n + n]):
        one = Image.open(os.path.join(src, pid + '.webp')).convert('RGB')
        im.paste(one if one.size == (w, h) else one.resize((w, h), Image.LANCZOS), ((i % cols) * w, (i // cols) * h))
    path = os.path.join(OUT, f'{name}-{k}.webp')
    im.save(path, 'WEBP', quality=q, method=6)
    return hashlib.sha1(open(path, 'rb').read()).hexdigest()

def build():
    ids = sorted(os.path.splitext(n)[0] for n in os.listdir(HEADS) if n.endswith('.webp') and os.path.exists(os.path.join(BUSTS, n)))
    os.makedirs(OUT, exist_ok=True)
    for old in glob.glob(os.path.join(OUT, '*.webp')): os.remove(old)
    jobs = [(ids, k, N, COLS, PX, PX, HEADS, 'heads', 80) for k in range(-(-len(ids) // N))] + [(ids, k, BN, BC, BW, BH, BUSTS, 'p', 82) for k in range(-(-len(ids) // BN))]
    with ThreadPoolExecutor(4) as ex: hs = list(ex.map(lambda j: sheet(*j), jobs))
    with open(os.path.join(ROOT, 'src', 'ui', 'artlist.ts'), 'w') as fo:
        fo.write('// 自动生成（scripts/head-atlas.py）：有正式立绘的人物 id；圆头像在 portraits/heads-<i//100>.webp 第 i%100 格（10 列），半身像在 p-<i//9>.webp 第 i%9 格（3 列）\n')
        fo.write('export const ART_IDS = ' + json.dumps(ids) + ';\n')
        fo.write(f"export const HEAD_V = '{hashlib.sha1(''.join(hs).encode()).hexdigest()[:8]}';\n")
    return ids, len(jobs)

if __name__ == '__main__':
    ids, n = build()
    print(f'{len(ids)} 人，拼成 {n} 张')
