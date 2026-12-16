"""把文鼎 PL 中楷（AR PL UKai，Arphic Public License）按游戏里用到的字裁成小字体。
用法：python3 scripts/font-subset.py [ukai.ttc 路径]
  默认 /usr/share/fonts/truetype/arphic/ukai.ttc（apt install fonts-arphic-ukai），取第 0 个字面 AR PL UKai CN
输出：public/fonts/ukai.woff2（只有一种字重，粗体由浏览器加粗）；授权全文 public/fonts/ARPHICPL.txt
字集：src 和 index.html 里出现的全部字 + GB2312 一级字（3755）+ ASCII，新加文案后重跑一次。
按 Arphic Public License，裁过的字体仍以同一授权分发，本脚本即修改方法。"""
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
if os.path.exists(lic): shutil.copy(lic, os.path.join(root, 'public/fonts/ARPHICPL.txt'))
