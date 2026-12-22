"""把 Natural Earth 1:50m（公有领域）的陆地、河流、湖泊裁成游戏用的天下全图，写到 src/data/ne.json。
用法：python3 scripts/world-geo.py <放着 ne_50m_*.geojson 的目录>
全图同一比例；中原（旧图那一框）保留最细的细节，远方稍稀一些。"""
import json, sys, os
from shapely.geometry import shape, box
from shapely.ops import linemerge, unary_union
D = sys.argv[1]
W, S, E, N = -19, 3, 152, 56          # 全图（左右两边都是海）
CORE = box(84.5, 14.5, 132.5, 47.5)   # 细画的一框
bb = box(W, S, E, N)
load = lambda n: json.load(open(os.path.join(D, n)))
rnd = lambda cs: [[round(x, 2), round(y, 2)] for x, y in cs]
polys = lambda g: [p for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Polygon']

raw = unary_union([shape(f['geometry']).buffer(0) for f in load('ne_50m_land.geojson')['features']]).intersection(bb)
def thin(ring, tol_core=0.03):
    """中原的点留密，远方留稀：先按细的简化，再把远方的点按粗的简化"""
    from shapely.geometry import LineString
    cs = list(ring.simplify(tol_core).coords)
    out, run, inside = [], [], None
    def flush():
        if not run: return
        seg = LineString(run) if len(run) > 1 else None
        pts = run if inside or seg is None else list(seg.simplify(0.045).coords)
        out.extend(pts if not out or out[-1] != pts[0] else pts[1:])
    for c in cs:
        i = 84.5 <= c[0] <= 132.5 and 14.5 <= c[1] <= 47.5
        if inside is None: inside = i
        if i != inside:
            run.append(c); flush(); run = [c]; inside = i
        else: run.append(c)
    flush()
    return out
land, inner = [], []
for p in polys(raw):
    core = p.intersects(CORE)
    if p.area < (0.02 if core else 0.25): continue
    land.append(rnd(thin(p.exterior)))
    for h in p.interiors:                 # 里海等内海：陆地上的洞
        if shape({'type': 'Polygon', 'coordinates': [h.coords]}).area > 1: inner.append(rnd(h.simplify(0.045).coords))
print('land', len(land), sum(map(len, land)), 'inner', len(inner))

want = {'Chang Jiang':('江',3.4),'Yangtze':('江',3.4),'Jinsha':('江',2.6),'Huang':('河',3.2),'Han':('汉水',1.8),'Gan':('赣水',1.5),'Yuan':('沅水',1.4),
        'Xi':('郁水',2.2),'Xun':('郁水',2.0),'Hongshui':('郁水',1.6),'Nanpan':('郁水',1.2),'Min':('岷江',1.6),'Liao':('辽水',1.6),'Hong':('叶榆水',1.8),'Lancang':('兰仓水',1.6),'Dadu':('沫水',1.1),'Nu':('泸水',1.2),'Tarim':('北河',1.3),'Songhua':('弱水',1.5),'Xar Moron':('饶乐水',1.1),'Xiliao':('辽水',1.3)}
# 远方的大河：史书有名的写名，没有的只画线
far = {'Ganges':('恒水',2.4),'Indus':('新头河',2.4),'Amu Darya':('妫水',2.0),'Syr Darya':('药杀水',1.6),'Euphrates':('',1.8),'Tigris':('',1.8),'Nile':('',2.4),'Mekong':('',2.0),'Irrawaddy':('',2.0),'Ayeyarwady':('',2.0),'Brahmaputra':('',1.8),'Danube':('',1.8),'Rhine':('',1.5),'Volga':('',2.0),'Rhône':('',1.2),'Amur':('',2.0),'Heilong Jiang':('',2.0),'Yenisey':('',1.6),'Selenge':('',1.4),'Irtysh':('',1.6),'Ili':('',1.4),'Salween':('',1.6),'Chao Phraya':('',1.6),'Godavari':('',1.4),'Narmada':('',1.2),'Ural':('',1.4),'Don':('',1.4),'Dnieper':('',1.6)}
corebox = box(85.5, 15.5, 131.5, 46.5)
groups = {}
for f in load('ne_50m_rivers_lake_centerlines.geojson')['features']:
    n = f['properties'].get('name')
    g = shape(f['geometry'])
    if n in want:
        c = g.intersection(corebox)
        if not c.is_empty: groups.setdefault((want[n][0], want[n][1], 0.04), []).append(c)
        r = g.difference(corebox).intersection(bb)
        if not r.is_empty and want[n][0] in ('兰仓水', '泸水', '弱水'): groups.setdefault(('', want[n][1], 0.06), []).append(r)
    elif n in far:
        c = g.intersection(bb)
        if not c.is_empty: groups.setdefault((far[n][0], far[n][1], 0.06), []).append(c)
rivers = []
for (zh, w, tol), gs in groups.items():
    uu = unary_union(gs)
    u = linemerge(uu) if uu.geom_type == 'MultiLineString' else uu
    for l in (u.geoms if hasattr(u, 'geoms') else [u]):
        if l.geom_type != 'LineString': continue
        l = l.simplify(tol)
        if l.length < (0.6 if tol < 0.05 else 2): continue
        rivers.append({'name': zh, 'w': w, 'pts': rnd(l.coords)})
print('rivers', len(rivers), sum(len(r['pts']) for r in rivers))
keep = {'Tai Hu':'震泽','Poyang Hu':'彭蠡泽','Chao Hu':'巢湖','Qinghai Hu':'西海','Gaoyou Hu':'樊梁湖','Lake Baikal':'北海','Aral Sea':'','Lake Balkhash':'','Ysyk Köl':'','Issyk-Kul':'','Lake Van':'','Lake Urmia':''}
lakes = [{'name': '', 'pts': p} for p in inner]
names = []
for f in load('ne_50m_lakes.geojson')['features']:
    n = f['properties'].get('name') or ''
    g = shape(f['geometry'])
    if g.intersects(bb) and g.area > 1: names.append(n)
    if n not in keep or not g.intersects(bb): continue
    for p in polys(g.intersection(bb).simplify(0.02 if g.intersects(CORE) and g.area < 2 else 0.045)):
        if keep[n] or p.area > 0.3: lakes.append({'name': keep[n], 'pts': rnd(p.exterior.coords)})
print('lakes', [(l['name'], len(l['pts'])) for l in lakes], names)
out = os.path.join(os.path.dirname(__file__), '..', 'src', 'data', 'ne.json')
json.dump({'bbox': [W, S, E, N], 'land': land, 'rivers': rivers, 'lakes': lakes}, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
print(os.path.getsize(out))
