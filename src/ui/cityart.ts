// 城市图：public/cities/<代号>.webp，1280×720。有名的都城、大城各有一张；其余地方按地域、样式用通用底图。
// 新图用 scripts/city-import.py 导入（会更新 citylist.ts），再在下面 OWN 里登记用在哪一处。
import type { County, GameState } from '../engine/types';
import { yearOf } from '../engine/util';
import { CITY_IDS } from './citylist';
import { REGION_IDS } from './regionlist';

export type CityId = (typeof CITY_IDS)[number];
export const cityUrl = (id: CityId) => `cities/${id}.webp`;

/** 专图：地点 id → 图 */
const OWN: Record<string, CityId> = {
  jingzhao: 'changan', shujun: 'chengdu', xiangyang: 'xiangyang', nanjun: 'jiangling', jiangxia: 'wuchang', nanyang: 'wan', jiujiang: 'shouchun', hanzhong: 'nanzheng', wujun: 'wu',
  pengcheng: 'pengcheng', chenliu: 'chenliu', bohai: 'nanpi', qiguo: 'linzi', taiyuan: 'jinyang', guangyang: 'ji', liaodong: 'xiangping', wuwei: 'guzang', hanyang: 'jixian', dunhuang: 'dunhuang',
  badong: 'baidi', chaisang: 'chaisang', kuaiji: 'shanyin', changsha: 'linxiang', nanhai: 'panyu', jiaozhi: 'longbian', hefei: 'hefei', hulao: 'hulao', tongguan: 'tongguan', jiange: 'jiange', yumen: 'yumen',
  daqin: 'rome', sibin: 'ctesiphon', tianzhu: 'pataliputra', lanshi: 'bactra', yematai: 'yamatai', gaogouli: 'wandu', cheshi: 'jiaohe', qiuci: 'kucha', danhan: 'xianbei_court', yizhou: 'dianchi', kunming: 'dianchi',
  wuchisan: 'alexandria', fandou: 'hecatompylos', yutian: 'khotan', shanshan: 'shanshan', loulan: 'shanshan', guishan: 'ferghana', chigu: 'chigu', beitian: 'kangju', fuyu: 'buyeo', mahan: 'mahan',
  // 海外名城
  angu: 'antioch', daqin_s: 'carthage', byzantium: 'byzantium', athenae: 'athens', ephesus: 'ephesus', daqin_nw: 'londinium', colonia: 'colonia', daqin_n: 'lugdunum', qielan: 'palmyra',
  aman: 'ecbatana', istakhr: 'istakhr', hatra: 'hatra', fulousha: 'purushapura', zhachashiluo: 'taxila', ujjain: 'ujjain', tuona: 'amaravati',
  chenhan: 'geumseong', baiji: 'wirye', bianhan: 'gimhae', marib: 'marib', aksum: 'aksum', meroe: 'meroe',
  carnuntum: 'carnuntum', daqin_w: 'tarraco', mediolanum: 'mediolanum', lvfen: 'thessalonica', caesarea_p: 'caesarea', edessa: 'edessa', pantikapaion: 'panticapaeum',
  susa: 'susa', muluc: 'merv', artaxata: 'artaxata', nisa: 'nisa', suxie: 'samarkand', zafar: 'zafar', shabwa: 'shabwa',
  moduluo: 'mathura', jiapishi: 'kapisa', xitian: 'barygaza', madurai: 'madurai', puhar: 'puhar', muziris: 'muziris', yichengbu: 'anuradhapura',
  yidu: 'ito', chuyun: 'izumo', gounu: 'kunakoku', eo: 'oceo', piaoyue: 'sriksetra',
  linyi: 'linyi', dianchong: 'linyi', funan: 'funan', meiji: 'meiji', liaoxi: 'liucheng', wuhuan_lx: 'liucheng', wuxi: 'wuxi',
};

/** 没有专图的地方，样子不随大流的几处 */
const LIKE: Record<string, CityId> = {
  heishan: 'g_hill', dongye: 'g_lingnan', guangling: 'g_jiangnan', xuyi: 'g_jiangnan', xinye: 'g_xian', bowang: 'g_xian', luyang: 'g_xian',
  yunzhong: 'g_xibei', wuyuan: 'g_xibei', shuofang: 'g_xibei', shangjun: 'g_xibei', xihe: 'g_xibei', yanmen: 'g_xibei', pingcheng: 'g_xibei',
  huangzhong: 'g_steppe', qiang_sd: 'g_steppe', qiang_fa: 'g_steppe', qiang_bh: 'g_steppe', hetao: 'g_steppe', mobei: 'g_steppe',
  yilou: 'g_east', woju: 'g_east', huimo: 'g_east', yizhoudao: 'g_hill', yilie: 'g_steppe', wusun_e: 'g_steppe', yanguo: 'g_steppe', yancai: 'g_steppe', tiaozhi: 'g_west',
  // 罗马边墙上的军团驻地
  isca: 'tikva', eboracum: 'tikva', mogontiacum: 'tikva', argentorate: 'tikva', vindelicum: 'tikva', aquincum: 'tikva', viminacium: 'tikva', novae: 'tikva', apulum: 'tikva', porolissum: 'tikva', legio: 'tikva', lambaesis: 'tikva', satala: 'tikva', melitene: 'tikva', carpi: 'gothic',
};
const BY_ZHOU: Record<string, CityId> = { 凉州: 'g_xibei', 益州: 'g_shu', 扬州: 'g_jiangnan', 荆州: 'g_jiangnan', 交州: 'g_lingnan', 海东: 'g_east', 漠北: 'g_steppe', 西域: 'g_oasis', 天竺: 'g_south', 南海: 'g_south', 西南: 'g_south', 泰米尔: 'g_south', 师子国: 'g_south',
  倭: 'g_east', 三韩: 'g_east', 乌孙: 'g_steppe', 康居: 'g_steppe', 奄蔡: 'g_steppe', 萨尔马提亚: 'g_steppe', 粟特: 'g_oasis', 大宛: 'g_oasis', 贵霜: 'g_oasis', 安息: 'g_oasis', 波斯: 'g_oasis', 乌弋: 'g_oasis', 阿拉伯: 'g_oasis', 埃塞俄比亚: 'g_oasis', 亚美尼亚: 'g_hill', 日耳曼: 'gothic',
  意大利: 'g_west', 高卢: 'g_west', 不列颠: 'g_west', 西班牙: 'g_west', 阿非利加: 'g_west', 多瑙: 'g_west', 希腊: 'g_west', 小亚细亚: 'g_west', 叙利亚: 'g_west', 埃及: 'g_west' };

function generic(c: County): CityId {
  if (LIKE[c.id]) return LIKE[c.id];
  if (c.kind === 'pass') return 'g_pass';
  if (c.kind === 'fort') return 'g_fort';
  if (c.zhou === '塞外') return /^(xianbei|wuhuan)/.test(c.id) ? 'g_steppe' : 'g_hill';
  return BY_ZHOU[c.zhou] ?? (c.kind === 'xian' ? 'g_xian' : 'g_north');
}

/** 此地此时该用哪张图。洛阳烧没烧、邺城有没有三台、许县是不是都城，都随局面变 */
export function cityArt(st: GameState, c: County): CityId {
  const y = yearOf(st.turn), cap = st.facs[c.owner]?.capital === c.id, court = st.flags.emperorAt === c.id;
  switch (c.id) {
    case 'henan': {
      const burnt = st.flags.luoyang ? st.flags.luoyang === 'burnt' : yearOf(st.t0) > 190 || st.flags.emperorAt === 'jingzhao';
      return burnt && !cap && y < 221 ? 'luoyang_ruin' : 'luoyang';
    }
    case 'weijun': return (c.wonders?.tongquetai ?? 0) > 0 || y >= 211 ? 'ye' : 'ye_early';
    case 'yingchuan': return cap || court || y >= 197 ? 'xudu' : 'g_north';
    case 'moling': return cap || y >= 212 ? 'jianye' : 'g_jiangnan';
    case 'xiapi': return c.siege && c.siege.p > 0 ? 'xiapi' : 'g_north'; // 大水围城那张，只在被围时用
  }
  return OWN[c.id] ?? generic(c);
}

/** 州郡风物：点开整个郡时，题头铺这一方水土的长卷。还没画的州用郡治那座城 */
export type RegionId = (typeof REGION_IDS)[number];
const REGION: Record<string, string> = {
  司隶: 'sili', 豫州: 'yuzhou', 冀州: 'jizhou', 兖州: 'yanzhou', 青州: 'qingzhou', 徐州: 'xuzhou', 幽州: 'youzhou', 并州: 'bingzhou', 凉州: 'liangzhou', 益州: 'yizhou', 荆州: 'jingzhou', 扬州: 'yangzhou', 交州: 'jiaozhou',
  意大利: 'italia', 高卢: 'gallia', 不列颠: 'gallia', 叙利亚: 'syria', 埃及: 'aegyptus', 贵霜: 'gandhara',
  塞外: 'saiwai', 漠北: 'saiwai', 乌孙: 'saiwai', 康居: 'saiwai', 奄蔡: 'saiwai', 萨尔马提亚: 'saiwai', 西域: 'xiyu', 大宛: 'xiyu', 粟特: 'xiyu', 倭: 'haidong', 三韩: 'haidong', 南海: 'nanhai', 西南: 'nanhai', 日耳曼: 'gallia', 西班牙: 'hispania', 阿非利加: 'africa', 多瑙: 'danubia', 希腊: 'graecia', 小亚细亚: 'graecia', 安息: 'iran', 波斯: 'iran', 乌弋: 'iran', 天竺: 'ganga', 泰米尔: 'deccan', 师子国: 'deccan',
};
const BABYLONIA = new Set(['sibin', 'arbela', 'tiaozhi', 'nisibis']);
/** 天竺分两幅：恒河一带，和温迪亚山以南、西海边 */
const DECCAN = new Set(['ujjain', 'xitian', 'girnar', 'nasik', 'nantian', 'tagara', 'tuona', 'banavasi', 'nantian_e']);
export function regionArt(seat: County): string | undefined {
  const id = BABYLONIA.has(seat.jun) ? 'babylonia' : DECCAN.has(seat.jun) || DECCAN.has(seat.id) ? 'deccan' : REGION[seat.zhou];
  return (REGION_IDS as readonly string[]).includes(id) ? `regions/${id}.webp` : undefined;
}

/** 这一家的都城（失了治所的没有） */
export const capitalOf = (st: GameState, f: string) => { const F = st.facs[f]; return F?.alive ? st.counties.find((c) => c.id === F.capital) : undefined; };

// —— 事件配图 ——
/** 没有人物的事件，卡片左边放一张景（at 是取景的横向位置，图比框宽得多） */
const SCENE: Record<string, { id?: CityId; at: number }> = {
  铜雀: { id: 'ye', at: 34 }, 飞蝗: { id: 'g_north', at: 82 }, 丰年: { id: 'xudu', at: 84 }, 疫: { id: 'g_xian', at: 66 }, 水: { id: 'xiapi', at: 70 }, 日: { at: 50 }, 匠: { id: 'wan', at: 84 }, 竹: { id: 'g_shu', at: 30 }, 府库: { at: 50 }, 求贤: { at: 50 },
};
/** 发生在名城的事：标题 → 那座城，铺在卡片背后 */
export const PLACE: Record<string, CityId> = {};
for (const [id, names] of [
  ['luoyang', ['废史立牧', '西园八校尉', '大将军密信', '洛阳火起', '董卓进京', '高平陵之变', '禅位于晋', '何进诛宦官', '宫中之变', '灵帝崩']], ['luoyang_ruin', ['焚洛阳，迁长安', '传国玉玺', '奉迎天子', '天子东归']], ['changan', ['三辅未附', '连环计', '李郭交兵', '李郭之乱', '王允事泄']],
  ['hulao', ['温酒斩华雄', '三英战吕布']], ['ye_early', ['图冀州', '沮授劝迎天子', '袁绍迎天子']], ['ye', ['铜雀台', '立嗣之争', '七步诗']], ['xudu', ['屯田许下', '煮酒论英雄', '衣带诏', '汉帝禅让', '迎天子都许']], ['xiangyang', ['岘山', '三顾茅庐', '刘表病逝', '孙坚之死']],
  ['shouchun', ['孙策借兵', '移屯寿春', '称帝', '袁术称帝', '袁术移屯寿春', '袁术之死']], ['wan', ['宛城', '招揽张绣', '宛城之变', '张绣据宛', '张绣归降']], ['xiapi', ['水淹孤城', '白门楼', '水淹七军', '河水决溢', '水淹下邳']], ['ji', ['刘虞之死']], ['liucheng', ['北征乌桓']], ['chaisang', ['孙刘联盟', '舌战群儒', '赤壁']],
  ['jiangling', ['长坂坡', '借荆州', '白衣渡江']], ['jianye', ['孙刘联姻', '东吴招亲', '吴下阿蒙', '江东异动', '二宫之争', '楼船伐吴', '孙策渡江']], ['chengdu', ['张松献图', '取益州', '马超来投', '出师表']], ['jiange', ['葭萌反目', '偷渡阴平']], ['tongguan', ['潼关']], ['hefei', ['逍遥津']],
  ['nanzheng', ['定军山', '挥泪斩马谡', '魏延之乱']], ['baidi', ['火烧连营', '夷陵', '白帝托孤', '连营失火']], ['dianchi', ['七擒孟获']], ['g_xibei', ['街亭', '空城计', '西征凉州', '凉州之乱', '凉州再乱']], ['g_fort', ['星落五丈原', '关东会盟', '易京', '易京之战']], ['linxiang', ['长沙告急']], ['linzi', ['青州兵']],
  ['yamatai', ['倭女王遣使', '倭国之乱']], ['g_east', ['海外之洲', '出海寻夷洲']], ['linyi', ['象林之变']], ['longbian', ['大秦商人']], ['funan', ['宣化南海']], ['ferghana', ['天马来']], ['chigu', ['昆弥请婚']], ['ctesiphon', ['安息之亡']],
  ['wuxi', ['五溪蛮王', '蛮王请战', '五溪来使']], ['wandu', ['拔奇来奔', '束马悬车']], ['buyeo', ['夫余请婚']], ['g_steppe', ['赐支河曲之会', '羌渠被杀']], ['dunhuang', ['西域商胡', '复置西域长史']], ['g_hill', ['丹阳山民', '氐王叩关']],
] as [CityId, string[]][]) for (const n of names) PLACE[n] = id;

/** 事件或大事：左边没人时放什么景，背后铺哪座城 */
export function sceneOf(st: GameState, e: { title: string; portrait?: string; data?: Record<string, string | number> }): { pic: CityId; at: number; back?: CityId } {
  const s = e.portrait ? SCENE[e.portrait] : undefined;
  const at = typeof e.data?.c === 'string' ? st.counties.find((c) => c.id === e.data!.c) : undefined;
  const home = at ?? capitalOf(st, st.player);
  const pic = s?.id ?? PLACE[e.title] ?? (home ? cityArt(st, home) : 'g_xian');
  return { pic, at: s?.at ?? 50, back: PLACE[e.title] };
}
