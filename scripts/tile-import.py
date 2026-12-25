# 导入城池贴图：抠掉洋红底、边缘羽化、缩小、拼成大图，并算出每块的炊烟、灯火和水面位置
# 用法：python3 scripts/tile-import.py <原图文件夹>     原图 1536×1024，文件名 tile_*.webp、life_*.webp
# 产出：public/tiles/*.webp 和 src/ui/scene/tiles.gen.ts
import sys, os, json, math
from concurrent.futures import ProcessPoolExecutor
import cv2, numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = sys.argv[1], os.path.join(ROOT, 'public', 'tiles')
W0, H0 = 1536, 1024
# 大小按“全屏、点进去推近”时屏幕上真正占的像素定：再小就糊
LAND = (1200, 800)     # 城外一块地
CITY = (1536, 1024)    # 城
BLD = (480, 320)       # 城边的单座建筑
FINE = 1.6             # 铺地、小人比原先细多少
MASK = (384, 256)      # 水面

have = {os.path.splitext(f)[0]: os.path.join(SRC, f) for f in os.listdir(SRC) if f.startswith(('tile_', 'life_'))}
ell = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))

def key(name):
    """抠底：洋红变透明，渗进树叶边上的洋红也减掉"""
    im = cv2.imread(have[name], cv2.IMREAD_COLOR)
    if im.shape[:2] != (H0, W0): im = cv2.resize(im, (W0, H0), interpolation=cv2.INTER_AREA)
    b, g, r = [im[..., i].astype(np.float32) for i in range(3)]
    m = np.minimum(r, b) - g
    a = np.clip((130 - m) / 120, 0, 1)
    near = cv2.dilate((a < .6).astype(np.uint8), ell(17)) > 0
    t = np.clip((b - .62 * g) / 255, 0, .92) * np.clip((r - g) / 18, 0, 1) * near
    q = 1 / np.maximum(1 - t, .08)
    out = np.dstack([np.clip(x, 0, 255) for x in ((b - 255 * t) * q, g * q, (r - 255 * t) * q)]).astype(np.uint8)
    a = a * (1 - t * near); a = np.where(a < .12, 0, a)
    A = (a * 255).astype(np.uint8)
    solid = (a > .85).astype(np.uint8)
    _, lab = cv2.distanceTransformWithLabels(1 - solid, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(solid); lut = np.zeros((lab.max() + 1, 3), np.uint8); lut[lab[ys, xs]] = out[ys, xs]
    need = a < .5; out[need] = lut[lab[need]]
    _, L, st, _ = cv2.connectedComponentsWithStats((A > 40).astype(np.uint8), connectivity=8)
    A[np.isin(L, np.nonzero(st[:, 4] < 60)[0])] = 0
    return np.dstack([out, A])

def base(a, r=45):
    """地块本身的轮廓：去掉伸出去的树和楼"""
    s = cv2.resize(a, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA)
    o = cv2.morphologyEx((s > 127).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    o = cv2.copyMakeBorder(o, 20, 20, 20, 20, cv2.BORDER_CONSTANT, value=0)
    o = cv2.morphologyEx(o, cv2.MORPH_OPEN, ell(2 * r // 4 + 1))[20:-20, 20:-20]
    return cv2.resize(o * 255, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR)

def feather(k, wide=1.0):
    """地块边缘化进底下的草地；树冠、城楼伸出去的部分不化"""
    a = k[..., 3].astype(np.float32) / 255; b = base(k[..., 3])
    d = cv2.distanceTransform((b > 127).astype(np.uint8), cv2.DIST_L2, 5)
    rng = np.random.default_rng(3)
    nz = cv2.GaussianBlur(cv2.resize(rng.random((128, 192)).astype(np.float32), (W0, H0), interpolation=cv2.INTER_CUBIC), (0, 0), 4)
    nz = (nz - nz.min()) / (nz.max() - nz.min())
    f = np.clip((d - 4 - nz * 40 * wide) / (36 * wide), 0, 1)
    o = cv2.morphologyEx(((a > .4) & (b < 128)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
    p = cv2.GaussianBlur(cv2.dilate(o, ell(41)).astype(np.float32), (0, 0), 7)
    k = k.copy(); k[..., 3] = (a * np.maximum(f, p) * 255).astype(np.uint8)
    # 原图顶到画框边上的烟和树，也化掉
    for i in range(24): k[i, :, 3] = (k[i, :, 3] * (i / 24)).astype(np.uint8)
    return k

def shrink(k, size):
    p = k.astype(np.float32); p[..., :3] *= p[..., 3:] / 255
    s = cv2.resize(p, size, interpolation=cv2.INTER_AREA); al = s[..., 3:]
    s[..., :3] = np.where(al > 0, s[..., :3] * 255 / np.maximum(al, 1), 0)
    s[..., :3] += (s[..., :3] - cv2.GaussianBlur(s[..., :3], (0, 0), 1.1)) * .45 * (al > 200)  # 缩小以后把墨线提回来一点
    return np.clip(s, 0, 255).astype(np.uint8)

def save(bgra, name, q):
    f = os.path.join(OUT, name + '.webp')
    Image.fromarray(cv2.cvtColor(bgra, cv2.COLOR_BGRA2RGBA) if bgra.shape[2] == 4 else cv2.cvtColor(bgra, cv2.COLOR_BGR2RGB)).save(f, 'WEBP', quality=q, alpha_quality=85, method=6)
    return os.path.getsize(f)

# —— 水面：先圈出大概在哪，再按颜色挑 ——
MOAT = [[(.02, .60), (.40, .17), (.97, .33), (.99, .40), (.70, .96), (.60, .97), (.02, .66)]]
def ring(p, w): return ('ring', p, w)
WATER = {
    'farm2': [ring([(.84, .18), (.70, .30), (.605, .42), (.51, .575), (.35, .655), (.16, .74)], 84)],
    'farm3': [ring([(.84, .18), (.70, .30), (.605, .42), (.51, .575), (.35, .655), (.16, .74)], 84)],
    'land_river': [ring([(.80, .20), (.66, .38), (.52, .52), (.40, .60), (.24, .66), (.08, .70)], 90)],
    'land_coast': [('poly', [(.30, .60), (.40, .44), (.58, .30), (.80, .18), (1, .3), (1, .6), (.7, 1), (.4, .9)])],
    'land_marsh': [('poly', [(.15, .30), (.80, .30), (.85, .72), (.15, .72)])],
    'fishery1': [('poly', [(.30, .66), (.55, .48), (.66, .36), (.8, .24), (1, .36), (1, .6), (.6, 1), (.36, .84)])],
    'fishery2': [('poly', [(.36, .72), (.58, .72), (.74, .56), (.86, .36), (1, .3), (1, .6), (.6, 1)])],
    'mine3': [ring([(.02, .54), (.14, .62), (.26, .72), (.40, .86), (.52, .97)], 90)],
    'city_thatch3': [('poly', [(.55, .96), (.66, .82), (.80, .68), (.94, .55), (1, .6), (.7, 1)])],
}
HANM = [ring([(.03, .62), (.22, .40), (.39, .20), (.66, .25), (.96, .37), (.86, .62), (.72, .90), (.5, .83), (.25, .74), (.03, .64), (.2, .43)], 105)]
for n in ('city_han3', 'city_han4', 'city_han5', 'city_thatch1', 'city_thatch2'): WATER[n] = HANM

def water(name, k):
    roi = np.zeros((H0, W0), np.uint8)
    for w in WATER[name]:
        pts = np.array([(x * W0, y * H0) for x, y in w[1]], np.int32)
        if w[0] == 'ring': cv2.polylines(roi, [pts], False, 255, w[2], cv2.LINE_AA)
        else: cv2.fillPoly(roi, [pts], 255)
    im = cv2.GaussianBlur(k[..., :3], (0, 0), 3).astype(np.int16); b, g, r = im[..., 0], im[..., 1], im[..., 2]
    hit = ((g - b < 44) & (r - b < 26) & (r < g + 10) & (b > 92) & (roi > 60) & (k[..., 3] > 120)).astype(np.uint8)
    hit = cv2.morphologyEx(hit, cv2.MORPH_OPEN, ell(9)); hit = cv2.morphologyEx(hit, cv2.MORPH_CLOSE, ell(25))
    _, L, st, _ = cv2.connectedComponentsWithStats(hit, connectivity=8)
    hit[np.isin(L, np.nonzero(st[:, 4] < 1500)[0])] = 0
    hit = cv2.erode(hit, ell(7))
    return cv2.resize(cv2.GaussianBlur(hit.astype(np.float32) * 255, (0, 0), 3), MASK, interpolation=cv2.INTER_AREA).astype(np.uint8)

# 灯只点在有屋子的地方
HOUSES = {'farm': [(.14, .12, .46, .44)], 'colony': [(.28, .08, .72, .46)], 'lumber': [(.18, .2, .5, .5)], 'pasture': [(.08, .18, .30, .42), (.62, .16, .84, .36)], 'mine': [(.55, .2, .9, .56)], 'fishery': [(.38, .16, .7, .44)]}
def lamps(k, n, gap, rooms=None):
    """窗下透光的位置：屋檐（暗）正下方接着墙（亮、暖）的地方"""
    lab = cv2.cvtColor(cv2.GaussianBlur(k[..., :3], (0, 0), 2.2), cv2.COLOR_BGR2LAB).astype(np.float32)
    s = lab[..., 0] + 1.4 * lab[..., 2] - .8 * np.abs(lab[..., 1] - 132)
    up, dn = np.roll(s, 9, 0), np.roll(s, -7, 0)
    sc = cv2.GaussianBlur(dn - up, (0, 0), 3)
    inner = cv2.erode((base(k[..., 3]) > 127).astype(np.uint8), ell(121)); sc[inner == 0] = -1e9
    if rooms:
        ok = np.zeros(sc.shape, bool)
        for x0, y0, x1, y1 in rooms: ok[int(y0 * H0):int(y1 * H0), int(x0 * W0):int(x1 * W0)] = True
        sc[~ok] = -1e9
    pts = []
    for _ in range(n):
        y, x = np.unravel_index(sc.argmax(), sc.shape)
        if sc[y, x] < 12: break
        pts.append([round(float(x / W0), 3), round(float((y + 4) / H0), 3)])
        cv2.circle(sc, (int(x), int(y)), gap, -1e9, -1)
    return pts

def tile(name):
    n = name[5:]; city, bld = n.startswith('city_'), n.startswith('bld_')
    k = key(name); f = feather(k, .55 if city else .7 if bld else 1)
    lit = lamps(k, 46, 52) if city else lamps(k, 14, 90) if n.startswith('town') else lamps(k, 4, 90, HOUSES[fam]) if (fam := n.rstrip('123')) in HOUSES else []
    return n, shrink(f, CITY if city else BLD if bld else LAND), water(n, k) if n in WATER else None, lit

def life(name, minh):
    """把一排小人、牲口、船一个个切出来，按从左到右排"""
    k = key(name); a = (k[..., 3] > 90).astype(np.uint8)
    a = cv2.dilate(a, np.ones((9, 5), np.uint8))
    if name == 'life_trade':  # 骆驼和小推车画得挨在一起，中间切开
        a[530:, 528:536] = 0; a[400:530, 562:570] = 0; a[526:534, 528:570] = 0
    _, L, st, _ = cv2.connectedComponentsWithStats(a, connectivity=8)
    out = []
    for i, s in enumerate(st):
        if i and s[3] > minh and s[4] > 2500:
            x, y, w, h = map(int, s[:4]); c = k[y:y + h, x:x + w].copy(); c[..., 3][L[y:y + h, x:x + w] != i] = 0
            out.append(([x, y, w, h], c))
    return out

GROUND = {'grass': (['land_plain', 'land_river', 'colony1', 'lumber1', 'farm1'], 34), 'dry': (['land_steppe'], 40), 'sand': (['land_desert'], 45), 'road': (['town1', 'bld_barracks', 'town2'], 0)}
def quilt(gn):
    """从地块里剪小方块拼成能无缝平铺的底"""
    names, dark = GROUND[gn]; rng = np.random.default_rng(7)
    N, B, O = [round(x * FINE) for x in ((768, 72, 24) if gn != 'road' else (256, 48, 16))]
    src = []
    for n in names:
        k = key('tile_' + n); a = cv2.erode(base(k[..., 3]), np.ones((61, 61), np.uint8))
        im = cv2.resize(k[..., :3], None, fx=.5 * FINE, fy=.5 * FINE, interpolation=cv2.INTER_AREA); a = cv2.resize(a, (im.shape[1], im.shape[0]))
        lab = cv2.cvtColor(cv2.GaussianBlur(im, (0, 0), (3 if gn == 'road' else 6) * FINE), cv2.COLOR_BGR2LAB).astype(np.float32)
        ref = np.array([204, 133, 168], np.float32) if gn == 'road' else np.median(lab[a > 127], axis=0)
        ok = ((a > 127) & (np.abs(lab - ref).sum(2) < (dark or 34))).astype(np.uint8)
        bad = cv2.boxFilter((1 - ok).astype(np.float32), -1, (B, B), anchor=(0, 0), borderType=cv2.BORDER_CONSTANT); bad[-B:] = 1; bad[:, -B:] = 1
        ys, xs = np.nonzero(bad < (.12 if gn == 'road' else .004))
        if len(ys): src.append((im.astype(np.float32), ys, xs, np.zeros(im.shape[:2], np.float32)))
    S = B - O; M = N // S; N = M * S
    res = np.zeros((N, N, 3), np.float32); fill = np.zeros((N, N), bool); yy, xx = np.mgrid[0:B, 0:B]
    def cut(D):
        D = D.copy()
        for i in range(1, len(D)):
            p = np.pad(D[i - 1], 1, constant_values=1e18); D[i] += np.minimum(np.minimum(p[:-2], p[1:-1]), p[2:])
        c = np.zeros(len(D), int); c[-1] = D[-1].argmin()
        for i in range(len(D) - 2, -1, -1): lo = max(0, c[i + 1] - 1); c[i] = lo + D[i][lo:c[i + 1] + 2].argmin()
        return c
    for by in range(M):
        for bx in range(M):
            I = np.ix_(np.arange(by * S, by * S + B) % N, np.arange(bx * S, bx * S + B) % N); cur, f = res[I], fill[I]; best = None
            for _ in range(420):
                q = rng.integers(len(src)); im, ys, xs, used = src[q]; j = rng.integers(len(ys)); y, x = ys[j], xs[j]
                p = im[y:y + B, x:x + B]; p = p[:, ::-1] if rng.random() < .5 else p
                e = ((p - cur) ** 2).sum(2); u = used[y + B // 2, x + B // 2]; s = (e * f).sum() / max(1, f.sum()) * (1 + u) + u * 300
                if best is None or s < best[0]: best = (s, p, e, used, int(y + B // 2), int(x + B // 2), u)
            _, p, e, used, cy, cx, u = best; cv2.circle(used, (cx, cy), round(26 * FINE), float(u + 1), -1)
            m = np.ones((B, B), np.float32)
            if f[B // 2, :O].mean() > .9: m *= np.clip((xx - cut(e[:, :O])[:, None]) / 3 + .5, 0, 1)
            if f[B // 2, -O:].mean() > .9: m *= np.clip(((B - 1 - xx) - cut(e[:, -O:][:, ::-1])[:, None]) / 3 + .5, 0, 1)
            if f[:O, B // 2].mean() > .9: m *= np.clip((yy - cut(e[:O].T)[None, :]) / 3 + .5, 0, 1)
            if f[-O:, B // 2].mean() > .9: m *= np.clip(((B - 1 - yy) - cut(e[-O:][::-1].T)[None, :]) / 3 + .5, 0, 1)
            m[~f] = 1; res[I] = cur * (1 - m[..., None]) + p * m[..., None]; fill[I] = True
    lo = cv2.GaussianBlur(np.tile(res, (3, 3, 1)), (0, 0), 40 * FINE)[N:2 * N, N:2 * N]
    return gn, np.clip(res - (lo - lo.mean((0, 1))) * .75, 0, 255).astype(np.uint8)

# 两块一张：一座城只用得到六七块，拼得太大手机白占内存
PACK = [['farm1', 'farm2'], ['farm3', 'land_plain'], ['farm1_autumn', 'farm2_autumn'], ['farm3_autumn', 'land_river'], ['farm1_winter', 'farm2_winter'], ['farm3_winter', 'land_steppe'],
        ['town1', 'town2'], ['town3', 'land_hills'], ['mine1', 'mine2'], ['mine3', 'land_mountain'], ['pasture1', 'pasture2'], ['colony1', 'colony2'], ['fishery1', 'fishery2'], ['land_coast', 'land_marsh'], ['lumber1', 'lumber2'], ['land_forest', 'land_desert'],
        ['rice1', 'rice2', 'rice3'], ['rice1_autumn', 'rice2_autumn', 'rice3_autumn']]

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    # 铺地的底最费时，已有就不重拼（要重拼就先删掉 g_*.webp）
    todo = [g for g in GROUND if not os.path.exists(os.path.join(OUT, f'g_{g}.webp'))]
    tot, at, lit, wat = 0, {}, {}, {}
    names = sorted(n for n in have if n.startswith('tile_'))
    with ProcessPoolExecutor(4) as ex:
        G = [ex.submit(quilt, g) for g in todo]
        got = {n: (im, w, l) for n, im, w, l in ex.map(tile, names)}
        ground = dict(g.result() for g in G)
    for i, p in enumerate(PACK):
        p = [n for n in p if n in got]
        if not p: continue
        S = np.zeros((LAND[1] * len(p), LAND[0], 4), np.uint8)
        for j, n in enumerate(p): x, y = 0, j * LAND[1]; S[y:y + LAND[1], x:x + LAND[0]] = got[n][0]; at[n] = [f't{i}', x, y, *LAND]
        tot += save(S, f't{i}', 80)
    for n in got:
        if n.startswith('city_'): tot += save(got[n][0], n, 80); at[n] = [n, 0, 0, *CITY]
    B = [n for n in got if n.startswith('bld_')]
    S = np.zeros((BLD[1] * math.ceil(len(B) / 3), BLD[0] * 3, 4), np.uint8)
    for j, n in enumerate(B): x, y = j % 3 * BLD[0], j // 3 * BLD[1]; S[y:y + BLD[1], x:x + BLD[0]] = got[n][0]; at[n] = ['bld', x, y, *BLD]
    tot += save(S, 'bld', 78)
    V = [n for n in got if got[n][1] is not None]
    S = np.zeros((MASK[1] * math.ceil(len(V) / 4), MASK[0] * 4, 4), np.uint8); S[..., :3] = 255
    for j, n in enumerate(V): x, y = j % 4 * MASK[0], j // 4 * MASK[1]; S[y:y + MASK[1], x:x + MASK[0], 3] = got[n][1]; wat[n] = [x, y]
    tot += save(S, 'water', 60)
    for g, im in ground.items(): tot += save(im, 'g_' + g, 76)
    # 小人、牲口、船、树
    spr, cur, x, y, row = {}, [], 0, 0, 0
    SHEET = round(1024 * FINE)
    items = []
    for name, minh, scale in (('life_farm', 120, .34), ('life_trade', 120, .34), ('life_beast', 80, .34), ('life_army', 150, .2), ('life_boat', 90, .42), ('life_tree', 200, .42), ('life_west', 120, .34), ('life_east', 120, .34)):
        if name not in have: continue
        box = life(name, minh)
        if name == 'life_tree': box.sort(key=lambda b: (b[0][1] + b[0][3] > 620, b[0][0]))
        else: box.sort(key=lambda b: b[0][0])
        print(name, len(box))
        for i, ((bx, by, bw, bh), c) in enumerate(box):
            items.append((f'{name[5:]}{i}', shrink(c, (max(1, round(bw * scale * FINE)), max(1, round(bh * scale * FINE))))))
    items.sort(key=lambda it: -it[1].shape[0]); place = []
    for n, im in items:
        h, w = im.shape[:2]
        if x + w + 2 > SHEET: x, y, row = 0, y + row + 2, 0
        place.append((n, im, x, y)); x += w + 2; row = max(row, h)
    S = np.zeros((y + row, SHEET, 4), np.uint8)
    for n, im, px, py in place: h, w = im.shape[:2]; S[py:py + h, px:px + w] = im; spr[n] = [px, py, w, h]
    tot += save(S, 'life', 82)
    lit = {n: got[n][2] for n in got if got[n][2]}
    j = lambda o: json.dumps(o, separators=(',', ':')).replace('"', "'")
    with open(os.path.join(ROOT, 'src', 'ui', 'scene', 'tiles.gen.ts'), 'w') as fo:
        fo.write('// 自动生成（scripts/tile-import.py）：贴图在哪张大图的哪一格，灯火和水面在哪\n')
        fo.write('type Cell = readonly [string, number, number, number, number];\n')
        fo.write(f'export const AT: Record<string, Cell> = {j(at)};\n')
        fo.write(f'export const LAMPS: Record<string, readonly (readonly [number, number])[]> = {j(lit)};\n')
        fo.write(f'export const WATER: Record<string, readonly [number, number]> = {j(wat)};\n')
        fo.write(f'export const MASK = {j(list(MASK))} as const;\n')
        fo.write(f'export const SPR: Record<string, readonly [number, number, number, number]> = {j(spr)};\n')
    print(f'{len(got)} 块，{len(spr)} 个小件，{tot / 1e6:.1f} MB')
