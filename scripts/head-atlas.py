# 把圆头像拼成几张图集（每张 10×10 个、每个 128×128），减少发布时的文件数
#   源图    art/heads/<id>.webp（portrait-import.py 生成）
#   图集    public/portraits/heads-<n>.webp
#   清单    src/ui/artlist.ts：ART_IDS（按 id 排序，第 i 个在第 i//100 张、第 i%100 格）、HEAD_V（图集版本号，换图后浏览器不用旧缓存）
# 用法：python3 scripts/head-atlas.py（portrait-import.py 结束时会自动调用）
import os, json, hashlib, glob
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'art', 'heads')
OUT = os.path.join(ROOT, 'public', 'portraits')
N, COLS, PX = 100, 10, 128

def build():
    ids = sorted(os.path.splitext(n)[0] for n in os.listdir(SRC) if n.endswith('.webp') and os.path.exists(os.path.join(OUT, n)))
    for old in glob.glob(os.path.join(OUT, 'heads-*.webp')):
        os.remove(old)
    h = hashlib.sha1()
    for k in range(0, len(ids), N):
        part = ids[k:k + N]
        rows = (len(part) + COLS - 1) // COLS
        im = Image.new('RGB', (COLS * PX, rows * PX), (230, 218, 192))
        for i, pid in enumerate(part):
            src = Image.open(os.path.join(SRC, pid + '.webp')).convert('RGB').resize((PX, PX), Image.LANCZOS)
            im.paste(src, ((i % COLS) * PX, (i // COLS) * PX))
        path = os.path.join(OUT, f'heads-{k // N}.webp')
        im.save(path, 'WEBP', quality=80, method=6)
        h.update(open(path, 'rb').read())
    with open(os.path.join(ROOT, 'src', 'ui', 'artlist.ts'), 'w') as fo:
        fo.write('// 自动生成（scripts/head-atlas.py）：有正式立绘的人物 id；圆头像拼在 portraits/heads-<i//100>.webp 第 i%100 格（10 列）\n')
        fo.write('export const ART_IDS = ' + json.dumps(ids) + ';\n')
        fo.write(f"export const HEAD_V = '{h.hexdigest()[:8]}';\n")
    return ids

if __name__ == '__main__':
    ids = build()
    print(f'图集 {((len(ids) + N - 1) // N)} 张，共 {len(ids)} 人')
