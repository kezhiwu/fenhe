"""把文鼎 PL 中楷（AR PL UKai，Arphic Public License）按游戏里用到的字裁成小字体。
用法：python3 scripts/font-subset.py [ukai.ttc 路径]
  默认 /usr/share/fonts/truetype/arphic/ukai.ttc（apt install fonts-arphic-ukai），取第 0 个字面 AR PL UKai CN
输出：public/fonts/ukai.woff2（只有一种字重，粗体由浏览器加粗）；授权全文放 art/font-licenses/，合成一份 public/fonts/LICENSES.txt 随包
字集：src 和 index.html 里出现的全部字 + GB2312 一级字（3755）+ ASCII，新加文案后重跑一次。
按 Arphic Public License，裁过的字体仍以同一授权分发，本脚本即修改方法。

毛笔字（v1.8 起本地打包，iPhone 离线也能显示）：
  马善政体 Ma Shan Zheng、志莽行书 Zhi Mang Xing，SIL OFL 1.1，原文件取自 github.com/google/fonts（ofl/mashanzheng、ofl/zhimangxing）
  用法：BRUSH=/path/to/dir python3 scripts/font-subset.py，dir 里放 MaShanZheng-Regular.ttf、ZhiMangXing-Regular.ttf 和各自 OFL.txt
  马善政体按 src 用字裁（不加 GB2312），志莽行书只留开始界面标题用字。"""
import glob, os, sys, shutil
from fontTools.ttLib import TTFont
from fontTools import subset

src = sys.argv[1] if len(sys.argv) > 1 else '/usr/share/fonts/truetype/arphic/ukai.ttc'
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
chars = set()
for f in glob.glob(os.path.join(root, 'src/**/*.ts*'), recursive=True) + [os.path.join(root, 'index.html')]:
    chars |= set(open(f, encoding='utf-8').read())
for b1 in range(0xB0, 0xD8):
    for b2 in range(0xA1, 0xFF):
        try: chars.add(bytes([b1, b2]).decode('gb2312'))
        except UnicodeDecodeError: pass
chars |= set(chr(c) for c in range(0x20, 0x7F))
chars |= set('　、。，：；！？「」『』（）《》〈〉—…·＋－×÷％０１２３４５６７８９')
cps = {ord(c) for c in chars if ord(c) >= 0x20}

os.makedirs(os.path.join(root, 'public/fonts'), exist_ok=True)
font = TTFont(src, fontNumber=0)
opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['*']; opts.name_IDs = ['*']
opts.notdef_outline = True; opts.hinting = False
sub = subset.Subsetter(opts); sub.populate(unicodes=cps); sub.subset(font)
out = os.path.join(root, 'public/fonts/ukai.woff2')
font.flavor = 'woff2'; font.save(out)
print(len(cps), 'chars ->', out, os.path.getsize(out) // 1024, 'KB')
lic = '/usr/share/doc/fonts-arphic-ukai/copyright'
if os.path.exists(lic): shutil.copy(lic, os.path.join(root, 'art/font-licenses/ARPHICPL.txt'))

brush = os.environ.get('BRUSH')
if brush:
    used = set()
    for f in glob.glob(os.path.join(root, 'src/**/*.ts*'), recursive=True) + [os.path.join(root, 'index.html')]:
        used |= set(open(f, encoding='utf-8').read())
    used |= set(chr(c) for c in range(0x20, 0x7F)) | set('　、。，：；！？「」『』（）《》·—…０１２３４５６７８９')
    title = set(open(os.path.join(root, 'src/ui/app/Title.tsx'), encoding='utf-8').read()) | set('分合')
    for fn, key, keep in (('MaShanZheng-Regular.ttf', 'mashanzheng', used), ('ZhiMangXing-Regular.ttf', 'zhimangxing', title)):
        path = next(iter(glob.glob(os.path.join(brush, '*' + fn))), None)
        if not path: print('缺', fn); continue
        f = TTFont(path)
        cmap = f.getBestCmap()
        u = {ord(c) for c in keep if ord(c) in cmap}
        sb = subset.Subsetter(opts); sb.populate(unicodes=u); sb.subset(f)
        o = os.path.join(root, 'public/fonts', key + '.woff2'); f.flavor = 'woff2'; f.save(o)
        print(key, len(u), 'chars ->', os.path.getsize(o) // 1024, 'KB')
        lic = next(iter(glob.glob(os.path.join(brush, key + '*OFL*.txt')) + glob.glob(os.path.join(brush, 'OFL*.txt'))), None)
        if lic: shutil.copy(lic, os.path.join(root, 'art/font-licenses', 'OFL-' + key + '.txt'))

# 各字体的授权全文合成一份随包（发布时文件数有上限，不一份一份放）
parts = [f'===== {os.path.splitext(os.path.basename(p))[0]} =====\n\n' + open(p, encoding='utf-8').read().strip() + '\n' for p in sorted(glob.glob(os.path.join(root, 'art/font-licenses/*.txt')))]
open(os.path.join(root, 'public/fonts/LICENSES.txt'), 'w', encoding='utf-8').write('\n\n'.join(parts))
