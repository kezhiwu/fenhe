# 导入正式立绘：把原图（任意大小，最好 5:7）缩成游戏用的两种尺寸，并更新立绘清单
#   半身像  art/portraits/<id>.webp        430×602；再由 head-atlas.py 九张一拼成 public/portraits/p-<n>.webp
#   圆头像  art/heads/<id>.webp            128×128，按 OpenCV 找到的脸部位置裁方形；再由 head-atlas.py 拼成 public/portraits/heads-<n>.webp
# 用法：python3 scripts/portrait-import.py <原图文件夹> [<原图文件夹> ...]
# 需要：pip install pillow numpy "opencv-python-headless<5"（OpenCV 5 去掉了 Haar 人脸检测）
# 找不到脸的图按默认位置裁，可在 scripts/portrait-crops.json 里手动写 {"id": {"cx":0.5,"cy":0.27,"s":0.5}}（相对宽高的比例）
import sys, os, glob, json, re
from PIL import Image
import cv2

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'art', 'portraits')
OVR_FILE = os.path.join(ROOT, 'scripts', 'portrait-crops.json')
HEADS = os.path.join(ROOT, 'art', 'heads')
os.makedirs(HEADS, exist_ok=True); os.makedirs(OUT, exist_ok=True)
ovr = json.load(open(OVR_FILE)) if os.path.exists(OVR_FILE) else {}
cascs = [cv2.CascadeClassifier(cv2.data.haarcascades + n) for n in ('haarcascade_frontalface_alt2.xml', 'haarcascade_frontalface_default.xml')]

def face(path):
    img = cv2.imread(path)
    if img is None:
        return None
    H, W = img.shape[:2]
    k = max(1, W // 320)
    g = cv2.equalizeHist(cv2.cvtColor(cv2.resize(img, (W // k, H // k)), cv2.COLOR_BGR2GRAY))
    for c in cascs:
        fs = [f for f in c.detectMultiScale(g, 1.06, 3, minSize=(36, 36)) if f[1] < g.shape[0] * 0.45 and f[2] < g.shape[1] * 0.6]
        if len(fs):
            x, y, w, h = max(fs, key=lambda r: r[2])
            return (x + w / 2) / g.shape[1], (y + h / 2) / g.shape[0], w / g.shape[1]
    return None

files = []
for d in sys.argv[1:]:
    for ext in ('webp', 'png', 'jpg', 'jpeg'):
        files += glob.glob(os.path.join(d, '**', '*.' + ext), recursive=True)
missed = []
for f in sorted(files):
    pid = os.path.splitext(os.path.basename(f))[0]
    if not re.fullmatch(r'[a-z0-9_]+', pid):
        print('跳过（文件名不是人物 id）：', f); continue
    im = Image.open(f).convert('RGB')
    W, H = im.size
    if abs(W / H - 5 / 7) > 0.01:  # 裁成 5:7，宽了裁两边，高了裁底部
        if W / H > 5 / 7:
            nw = round(H * 5 / 7); im = im.crop(((W - nw) // 2, 0, (W - nw) // 2 + nw, H))
        else:
            im = im.crop((0, 0, W, round(W * 7 / 5)))
        W, H = im.size
    fc = face(f) if pid not in ovr else None
    if pid in ovr:
        cx, cy, s = ovr[pid]['cx'], ovr[pid]['cy'], ovr[pid]['s']
    elif fc:
        cx, fy, fw = fc
        s = min(0.62, max(0.4, 1.85 * fw))
        cy = fy - 0.10 * s * W / H
    else:
        missed.append(pid); cx, cy, s = 0.5, 0.27, 0.5
    side = s * W
    x0 = min(max(0, cx * W - side / 2), W - side); y0 = max(0, cy * H - side / 2)
    im.resize((430, 602), Image.LANCZOS).save(os.path.join(OUT, pid + '.webp'), 'WEBP', quality=80, method=6)
    im.crop((round(x0), round(y0), round(x0 + side), round(y0 + side))).resize((128, 128), Image.LANCZOS).save(os.path.join(HEADS, pid + '.webp'), 'WEBP', quality=78, method=6)

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ids, _ = __import__('head-atlas').build()
print(f'处理 {len(files)} 张，清单共 {len(ids)} 人；没找到脸、按默认位置裁的：{missed or "无"}')
