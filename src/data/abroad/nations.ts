// 海外诸国：谁占着哪些地方，开局谁做主，有多少兵马钱粮。
// 一片天下里总有几家对手：倭有狗奴、出云，三韩分四家，罗马边上是日耳曼与安息，天竺七八国并立。
import { EAST } from './east';
import { INDIA } from './india';
import { IRAN } from './iran';
import type { Region } from './kit';
import { ROME } from './rome';
import { STEPPE } from './steppe';
import type { TribeDef } from '../tribes';

export const REGIONS: Region[] = [EAST, STEPPE, INDIA, IRAN, ROME];
/** 某几个行省的全部城 */
const prov = (...names: string[]) => names.flatMap((n) => REGIONS.flatMap((r) => r.provs).find((p) => p.name === n)!.rows.map((x) => x[0]));
const zhous = (...z: string[]) => REGIONS.flatMap((r) => r.provs).filter((p) => z.includes(p.zhou) && !p.tribal).flatMap((p) => p.rows.map((x) => x[0]));
const less = (a: string[], ...b: string[]) => a.filter((x) => !b.includes(x));

const ROMAN = less(zhous('意大利', '高卢', '不列颠', '西班牙', '阿非利加', '多瑙', '希腊', '小亚细亚', '叙利亚', '埃及'), 'edessa');

export const NATIONS: TribeDef[] = [
  // ———————— 海东 ————————
  {
    id: 'wo', name: '倭国', native: '女王国', kind: 'wo', cult: 'wa', sphere: 'hai', color: '#C0566A', capital: 'yematai', sites: prov('邪马台'), chief: '倭王', minor: '倭国大夫', temper: 10, far: true, foes: ['gounu'], rank: 1,
    note: '倭国乱，相攻伐历年，乃共立一女子为王，名曰卑弥呼',
    want: [...prov('伊都', '对马一支', '投马', '狗奴', '出云', '弥奴')],
    quest: prov('狗邪', '斯卢', '召文'), // 《宋书》倭王武上表自夸：“渡平海北九十五国”
    gain: { 190: [...prov('伊都', '对马一支', '投马')], 200: [...prov('伊都', '对马一支', '投马', '弥奴')] },
    start: { ruler: { 184: 'beimihu', 190: 'beimihu', 200: 'beimihu' }, r: [160, 60, 6, 2, 0, 12, 40], armies: [['nandi', 'yematai', 3, 0, 1], [null, 'bali', 1.5, 0, 0.5], [null, 'yidu', 1.5, 0, 0.5]] },
  },
  {
    id: 'yidu', name: '伊都国', kind: 'wo', cult: 'wa', sphere: 'hai', color: '#8C6AA8', capital: 'yidu', sites: [...prov('伊都', '对马一支')], chief: '伊都国王', minor: '伊都泄谟觚', temper: 10, far: true,
    note: '世有王，汉使往来常驻于此，掌握渡海船只与铁料', want: [...prov('投马', '狗奴', '邪马台')],
    start: { ruler: { 184: 'yidudashuai' }, r: [110, 90, 5, 6, 0, 10, 30], armies: [['yidudashuai', 'yidu', 2.5, 0, 1], [null, 'nuguo', 1.5, 0, 0.5]] },
  },
  {
    id: 'touma', name: '投马国', kind: 'wo', cult: 'wa', sphere: 'hai', color: '#5F8FA8', capital: 'touma', sites: prov('投马'), chief: '投马弥弥', minor: '弥弥那利', temper: 5, far: true,
    note: '五万余户，据有内海水道，坟丘上立有陶筒', want: [...prov('伊都', '邪马台', '出云')],
    start: { ruler: { 184: 'mimi' }, r: [130, 50, 5, 2, 0, 8, 25], armies: [['mimi', 'touma', 2.5, 0, 1], [null, 'yiyo', 1, 0, 0.5]] },
  },
  {
    id: 'gounu', name: '狗奴国', kind: 'wo', cult: 'wa', sphere: 'hai', color: '#7A5A3E', capital: 'gounu', sites: prov('狗奴'), chief: '狗奴国王', minor: '狗奴国官', temper: 0, far: true, foes: ['wo'],
    note: '有男子为王，不属女王，铁镞产量居诸国之首', want: [...prov('伊都', '投马', '对马一支')],
    start: { ruler: { 184: 'gouguzhi', 190: 'gouguzhi', 200: 'beimigong' }, r: [120, 40, 6, 5, 1, 10, 25], armies: [['gouguzhi', 'gounu', 3.5, 0, 1.5], [null, 'xiongxi', 1.5, 0, 0.5]] },
  },
  {
    id: 'chuyun', name: '出云', kind: 'wo', cult: 'wa', sphere: 'hai', color: '#4E7F6E', capital: 'chuyun', sites: prov('出云'), chief: '出云国主', minor: '出云祝', temper: 5, far: true,
    note: '位于日本海沿岸，以祭祀与铜剑、铜铎、勾玉著称', want: [...prov('投马', '邪马台')],
    start: { ruler: { 184: 'chuyunwang', 190: 'chuyunwang', 200: 'chuyunwang' }, r: [100, 60, 4, 5, 0, 9, 30], armies: [['chuyunwang', 'chuyun', 2.5, 0, 1]] },
  },
  {
    id: 'han3', name: '目支国', kind: 'dong', cult: 'kor', sphere: 'hai', color: '#5C8C9C', capital: 'mahan', sites: prov('马韩'), chief: '辰王', minor: '韩中臣智', temper: 0, far: true, rank: 2, drive: 0.4,
    note: '马韩五十余国共推为辰王，名分居三韩之上，兵力有限', want: [...prov('伯济', '斯卢', '召文', '狗邪')],
    start: { ruler: { 184: 'chenwang', 190: 'chenwang', 200: 'chenwang' }, r: [150, 50, 6, 4, 0, 14, 45], armies: [['chenwang', 'mahan', 2.5, 0, 1], [null, 'xinmi', 1, 0, 0.5]] },
  },
  {
    id: 'baiji', name: '伯济国', native: '百济', kind: 'dong', cult: 'kor', sphere: 'hai', color: '#8E4B6B', capital: 'baiji', sites: prov('伯济'), chief: '百济王', minor: '百济率善', temper: -5, far: true, foes: ['silu'], rank: 1,
    note: '夫余别种，据汉水筑城，北有乐浪，东有斯卢', want: [...prov('马韩', '召文'), 'shafa', 'daifang', 'lelang'],
    start: { ruler: { 184: 'xiaogu', 190: 'xiaogu', 200: 'xiaogu' }, r: [110, 40, 6, 3, 3, 10, 25], armies: [['xiaogu', 'baiji', 3, 1, 1]] },
  },
  {
    id: 'silu', name: '斯卢国', native: '徐罗伐', kind: 'dong', cult: 'kor', sphere: 'hai', color: '#B58A2E', capital: 'chenhan', sites: ['chenhan'], chief: '尼师今', minor: '斯卢大阿餐', temper: 0, far: true, foes: ['baiji'], rank: 1,
    note: '三姓相继为王，四面有诸小国与倭船侵扰', want: [...prov('斯卢', '召文', '狗邪')],
    start: { ruler: { 184: 'faxiu', 190: 'faxiu', 200: 'naijie' }, r: [110, 40, 5, 3, 1, 10, 35], armies: [['jiudao', 'chenhan', 2.5, 0.5, 1]] },
    gain: { 190: ['zhaowen', 'shafa'], 200: ['zhaowen', 'shafa'] },
  },
  {
    id: 'gouye', name: '狗邪国', native: '驾洛国', kind: 'dong', cult: 'kor', sphere: 'hai', color: '#3E6E8E', capital: 'bianhan', sites: prov('狗邪'), chief: '驾洛国王', minor: '驾洛九干', temper: 5, far: true,
    note: '弁韩出铁，诸市买皆用铁，如中国用钱', want: [...prov('斯卢'), 'duima'],
    start: { ruler: { 184: 'shoulu', 190: 'shoulu', 200: 'judeng' }, r: [90, 90, 4, 12, 0, 12, 35], armies: [['shoulu', 'bianhan', 2, 0, 1], [null, 'anxie', 1, 0, 0.5]] },
  },
  // ———————— 西域与草原 ————————
  {
    id: 'wusun', name: '乌孙', kind: 'qi', cult: 'nomad', sphere: 'xi', color: '#7E8A6A', capital: 'chigu', sites: ['chigu', 'yilie', 'wusun_e', 'wusun_w', 'wutanzili'], chief: '乌孙昆弥', minor: '乌孙翕侯', temper: 10, far: true, rank: 1, drive: 0.6,
    note: '随畜逐水草，国多马，汉室曾两嫁公主', want: ['yuniu', ...prov('姑墨'), 'pulei', 'cheshi'],
    start: { ruler: { 184: 'kunmi', 190: 'kunmi', 200: 'kunmi' }, r: [120, 40, 6, 2, 14, 12, 30], armies: [['kunmi', 'chigu', 0.5, 5, 0], ['xiaokunmi', 'wusun_e', 0, 2.5, 0]] },
  },
  {
    id: 'dawan', name: '大宛', native: '费尔干纳', kind: 'xi', cult: 'xi', sphere: 'xi', color: '#A8803E', capital: 'guishan', sites: prov('大宛'), chief: '大宛王', minor: '大宛贵人', temper: 0, far: true, rank: 1,
    note: '城郭七十余，出汗血马，嗜酒，人善贾', want: ['yuni', 'suyi', ...prov('疏勒')],
    start: { ruler: { 184: 'dawanwang', 190: 'dawanwang', 200: 'dawanwang' }, r: [110, 120, 4, 2, 10, 10, 30], armies: [['dawanwang', 'guishan', 2, 3, 1]] },
  },
  {
    id: 'kangju', name: '康居', kind: 'qi', cult: 'nomad', sphere: 'xi', color: '#7A6E94', capital: 'beitian', sites: ['beitian', 'yuniu', 'yanguo', ...prov('康居五小王')], chief: '康居王', minor: '康居小王', temper: 0, far: true, foes: ['dawan'], rank: 1,
    note: '行国，控弦者八九万，粟弋属之，五小王分治诸城', want: ['wusun_w', ...prov('大宛'), 'tami', 'yancai'],
    start: { ruler: { 184: 'kangjuwang', 190: 'kangjuwang', 200: 'kangjuwang' }, r: [140, 110, 7, 2, 14, 12, 30], armies: [['kangjuwang', 'beitian', 0.5, 5, 0], ['suxiewang', 'suyi', 1.5, 0.5, 1]] },
  },
  {
    id: 'yancai', name: '奄蔡', native: '阿兰', kind: 'qi', cult: 'nomad', sphere: 'west', color: '#6C8A9A', capital: 'yancai', sites: ['yancai', 'alan', 'alan_d'], chief: '阿兰聊王', minor: '奄蔡小王', temper: 0, far: true, foes: ['yibiliya'],
    note: '临大泽，逐水草而居，常越高加索侵掠亚美尼亚', want: ['mtskheta', 'gabala', 'artaxata', 'tanais', 'yanguo'],
    start: { ruler: { 184: 'alanwang', 190: 'alanwang', 200: 'alanwang' }, r: [90, 30, 6, 3, 14, 10, 20], armies: [['alanwang', 'yancai', 0, 4.5, 0], [null, 'alan', 0, 2, 0]] },
  },
  {
    id: 'dingling', name: '丁零', kind: 'qi', cult: 'nomad', sphere: 'xi', color: '#7C8894', capital: 'dingling', sites: ['dingling', 'hunyu'], chief: '丁零大人', minor: '丁零小帅', temper: -5, far: true, drive: 0.5,
    note: '居北海之南，乘高轮车，逐水草，出名鼠皮', want: ['mobei', 'jiankun'],
    start: { ruler: { 184: 'dinglingwang', 190: 'dinglingwang', 200: 'dinglingwang' }, r: [80, 10, 4, 1, 10, 6, 15], armies: [['dinglingwang', 'dingling', 0, 3, 0]] },
  },
  {
    id: 'jiankun', name: '坚昆', kind: 'qi', cult: 'nomad', sphere: 'xi', color: '#9A6E5A', capital: 'jiankun', sites: ['jiankun', 'hude'], chief: '坚昆大人', minor: '坚昆小帅', temper: -5, far: true, foes: ['dingling'],
    note: '居剑水流域，冬月踏木马逐鹿，地出铁', want: ['hunyu', 'wusun_e', 'wutanzili'],
    start: { ruler: { 184: 'jiankunwang', 190: 'jiankunwang', 200: 'jiankunwang' }, r: [80, 10, 5, 5, 9, 6, 15], armies: [['jiankunwang', 'jiankun', 0.5, 3, 0]] },
  },
  // ———————— 南海 ————————
  {
    id: 'linyi', name: '林邑', native: '占婆', kind: 'nan', cult: 'nan', sphere: 'nan', color: '#3F7F86', capital: 'linyi', sites: prov('林邑'), chief: '林邑王', minor: '林邑将', temper: -15, far: true, foes: ['funan'], rank: 1,
    note: '本汉日南郡象林县，汉末自立为国', want: ['rinan', 'jiuzhen', 'zhenla', 'tangming'],
    start: { ruler: { 190: 'oulian', 200: 'oulian' }, r: [100, 50, 5, 2, 0, 9, 18], armies: [['oulian', 'linyi', 3, 0, 1], [null, 'gudan', 1, 0, 0.5]] },
  },
  {
    id: 'funan', name: '扶南', kind: 'nan', cult: 'nan', sphere: 'nan', color: '#4F8A5E', capital: 'funan', sites: prov('扶南'), chief: '扶南王', minor: '扶南将', temper: 5, far: true, rank: 1,
    note: '在日南之南，海西大湾中，乘大舶往来，贡赋以金银珠香', want: [...prov('顿逊', '堂明'), ...prov('林邑'), 'zhitong'],
    start: { ruler: { 184: 'pankuang', 190: 'pankuang', 200: 'pankuang' }, r: [180, 140, 7, 3, 0, 14, 35], armies: [['fanman', 'funan', 4, 0, 1.5], [null, 'eo', 2, 0, 0.5]] },
  },
  {
    id: 'dunxun', name: '顿逊', kind: 'nan', cult: 'nan', sphere: 'nan', color: '#A87C4E', capital: 'dunxun', sites: prov('顿逊'), chief: '顿逊王', minor: '顿逊小王', temper: 5, far: true, drive: 0.4,
    note: '城去海十里，有五王，东界通交州，西界接天竺安息，珍物宝货无所不有', want: ['zhitong', 'eo'],
    start: { ruler: { 184: 'dunxunwang', 190: 'dunxunwang', 200: 'dunxunwang' }, r: [90, 160, 4, 1, 0, 8, 25], armies: [['dunxunwang', 'dunxun', 2, 0, 1]] },
  },
  {
    id: 'shanguo', name: '掸国', kind: 'nan', cult: 'nan', sphere: 'nan', color: '#88764A', capital: 'shan_c', sites: prov('掸国'), chief: '掸国王', minor: '掸国小君', temper: 5, far: true, rank: 1,
    note: '永昌徼外，曾献乐及幻人，西南通大秦', want: [...prov('僄越'), 'ailao', 'tangming', 'jiamolubo'],
    start: { ruler: { 184: 'shanguowang', 190: 'shanguowang', 200: 'shanguowang' }, r: [110, 60, 5, 1, 0, 8, 25], armies: [['shanguowang', 'shan_c', 2.5, 0, 1]] },
  },
  {
    id: 'piao', name: '僄越', native: '骠国', kind: 'nan', cult: 'nan', sphere: 'nan', color: '#6E7F3E', capital: 'piaoyue', sites: prov('僄越'), chief: '骠王', minor: '骠国城主', temper: 5, far: true, rank: 1,
    note: '居伊洛瓦底江谷地，《西南异方志》称其俗有君臣之礼', want: [...prov('掸国'), 'jinlin'],
    start: { ruler: { 184: 'piaowang', 190: 'piaowang', 200: 'piaowang' }, r: [150, 80, 5, 1, 0, 9, 35], armies: [['piaowang', 'piaoyue', 2.5, 0, 1]] },
  },
  // ———————— 贵霜与天竺 ————————
  {
    id: 'guishuang', name: '贵霜', kind: 'zhu', cult: 'kush', sphere: 'zhu', color: '#B5762E', capital: 'lanshi', sites: zhous('贵霜'), chief: '贵霜王', minor: '贵霜翕侯', temper: 5, far: true, rank: 3, drive: 0.5,
    note: '汉本其故号，言大月氏云，灭濮达、罽宾、天竺，最为富盛', want: [...prov('约德亚', '憍赏弥', '中天竺', '塞种西国', '塞斯坦', '木鹿'), ...prov('疏勒'), 'suxie', 'ji_kj'],
    start: { ruler: { 184: 'huvishka', 190: 'huvishka', 200: 'bodiao' }, r: [280, 320, 14, 8, 16, 28, 50], armies: [[null, 'lanshi', 4, 6, 2], ['xiumi', 'fulousha', 5, 3, 2], [null, 'moduluo', 5, 1, 2]] },
  },
  {
    id: 'yuedeya', name: '约德亚', kind: 'zhu', cult: 'ind', sphere: 'zhu', color: '#9C5A3A', capital: 'yodha', sites: prov('约德亚'), chief: '约德亚会首', minor: '约德亚武士', temper: 0, far: true, foes: ['guishuang'],
    note: '不设国王的武士之国，受贵霜压制已有百年', want: [...prov('秣菟罗', '磔迦')],
    start: { ruler: { 184: 'yodha_c', 190: 'yodha_c', 200: 'yodha_c' }, r: [100, 50, 7, 4, 4, 9, 30], armies: [['yodha_c', 'yodha', 4, 1, 1]] },
  },
  {
    id: 'jiaoshangmi', name: '憍赏弥', kind: 'zhu', cult: 'ind', sphere: 'zhu', color: '#A79A56', capital: 'kosambi', sites: prov('憍赏弥'), chief: '憍赏弥王', minor: '憍赏弥小王', temper: 5, far: true, rank: 1,
    note: '摩伽家诸王据阎牟那河，处于贵霜与中天竺之间', want: [...prov('秣菟罗', '中天竺')],
    start: { ruler: { 184: 'vaisravana', 190: 'vaisravana', 200: 'bhimavarman' }, r: [120, 90, 5, 2, 2, 8, 30], armies: [['vaisravana', 'kosambi', 3, 0.5, 1]] },
  },
  {
    id: 'tianzhu', name: '天竺', native: '摩揭陀', kind: 'zhu', cult: 'ind', sphere: 'zhu', color: '#9A8F3E', capital: 'tianzhu', sites: [...prov('中天竺', '羯陵伽'), 'tamolidi'], chief: '天竺王', minor: '天竺小王', temper: 5, far: true, rank: 1,
    note: '乘象而战，修浮图道，据恒河旧都，与扶南通使', want: [...prov('憍赏弥', '盘越', '秣菟罗'), 'tuona'],
    start: { ruler: { 184: 'tianzhuwang', 190: 'tianzhuwang', 200: 'tianzhuwang' }, r: [240, 180, 8, 3, 3, 16, 40], armies: [['tianzhuwang', 'tianzhu', 5, 1, 2], [null, 'nantian_e', 3, 0, 1]] },
  },
  {
    id: 'saizhong', name: '塞种西国', native: '西总督国', kind: 'zhu', cult: 'ind', sphere: 'zhu', color: '#6F6A9C', capital: 'ujjain', sites: prov('塞种西国'), chief: '大总督', minor: '塞种总督', temper: 5, far: true, foes: ['baicheng'], rank: 2,
    note: '塞人的大总督，钱币刻有年份与父名，与案达罗交战百年', want: [...prov('案达罗', '约德亚'), 'shendu', 'barbarikon'],
    start: { ruler: { 184: 'rudrasimha', 190: 'jivadaman', 200: 'rudrasena' }, r: [160, 200, 7, 3, 7, 14, 35], armies: [['rudrasimha', 'ujjain', 3, 3, 1], [null, 'xitian', 2, 1, 1]] },
  },
  {
    id: 'baicheng', name: '案达罗', native: '百乘', kind: 'zhu', cult: 'ind', sphere: 'zhu', color: '#3E7E5E', capital: 'nantian', sites: prov('案达罗'), chief: '百乘王', minor: '案达罗长官', temper: 5, far: true, foes: ['saizhong'], rank: 2,
    note: '百乘王室据有德干，传承四百年', want: [...prov('塞种西国', '羯陵伽'), 'huangzhi'],
    start: { ruler: { 184: 'yajnasri', 190: 'yajnasri', 200: 'yajnasri' }, r: [220, 190, 8, 4, 3, 18, 45], armies: [['yajnasri', 'nantian', 5, 1, 2], [null, 'tuona', 3, 0, 1.5]] },
  },
  {
    id: 'zhuluo', name: '朱罗', kind: 'zhu', cult: 'tam', sphere: 'zhu', color: '#C2783A', capital: 'uraiyur', sites: prov('朱罗'), chief: '朱罗王', minor: '朱罗酋', temper: 5, far: true, foes: ['pandiya', 'zheluo'], rank: 1,
    note: '以虎为旗，据高韦里河两岸，都乌赖尤尔', want: [...prov('潘地亚', '哲罗'), 'mahatittha'],
    start: { ruler: { 184: 'killivalavan', 190: 'killivalavan', 200: 'killivalavan' }, r: [150, 130, 6, 2, 0, 12, 30], armies: [['killivalavan', 'uraiyur', 3.5, 0, 1], [null, 'puhar', 1.5, 0, 0.5]] },
  },
  {
    id: 'pandiya', name: '潘地亚', kind: 'zhu', cult: 'tam', sphere: 'zhu', color: '#5A7E9E', capital: 'madurai', sites: prov('潘地亚'), chief: '潘地亚王', minor: '潘地亚酋', temper: 5, far: true, foes: ['zhuluo'], rank: 1,
    note: '以鱼为旗，据半岛南端，都马杜赖', want: [...prov('朱罗', '哲罗'), 'mahatittha'],
    start: { ruler: { 184: 'nedunjeliyan', 190: 'nedunjeliyan', 200: 'nedunjeliyan' }, r: [150, 150, 6, 2, 0, 12, 35], armies: [['nedunjeliyan', 'madurai', 4, 0, 1.5]] },
  },
  {
    id: 'zheluo', name: '哲罗', kind: 'zhu', cult: 'tam', sphere: 'zhu', color: '#7E9A4E', capital: 'vanji', sites: prov('哲罗'), chief: '哲罗王', minor: '哲罗酋', temper: 5, far: true, foes: ['zhuluo'], rank: 1,
    note: '以弓为旗，据西海岸与山地，都梵吉', want: [...prov('潘地亚', '朱罗')],
    start: { ruler: { 184: 'senguttuvan', 190: 'senguttuvan', 200: 'senguttuvan' }, r: [140, 190, 6, 2, 0, 12, 35], armies: [['senguttuvan', 'vanji', 3.5, 0, 1.5]] },
  },
  {
    id: 'shizi', name: '师子国', kind: 'zhu', cult: 'tam', sphere: 'zhu', color: '#A0486A', capital: 'yichengbu', sites: prov('师子国'), chief: '师子国王', minor: '师子国将', temper: 10, far: true, rank: 2, drive: 0.4,
    note: '海中大岛，气候和适，五谷随时可种', want: [...prov('潘地亚')],
    start: { ruler: { 184: 'kanittha', 190: 'kudda', 200: 'sirinaga' }, r: [170, 130, 5, 1, 0, 12, 45], armies: [['sirinaga', 'yichengbu', 3, 0, 1]] },
  },
  // ———————— 安息与属国 ————————
  {
    id: 'anxi', name: '安息', native: '帕提亚', kind: 'qin', cult: 'pers', sphere: 'west', color: '#5B7E8F', capital: 'sibin', sites: [...prov('巴比伦尼亚', '阿迪亚波纳', '查拉塞尼', '米底', '阿特罗帕特尼', '帕提亚', '木鹿'), 'anxi_s', 'ormuz'], chief: '安息王', minor: '安息将', temper: 5, far: true, foes: ['daqin'], rank: 3, drive: 0.5,
    note: '地方数千里，小城数百，七大家族各领其兵，国王居其首', want: [...prov('亚美尼亚', '美索不达米亚', '奥斯若恩', '法尔斯', '埃利迈斯', '哈特拉', '塞斯坦', '叙利亚'), 'lanshi'],
    quest: [...zhous('小亚细亚', '埃及'), ...prov('伊比利亚')], // 阿尔达班二世向罗马讨过居鲁士的旧疆（塔西佗《编年史》六.31）
    start: { ruler: { 184: 'vologases4', 190: 'vologases4', 200: 'vologases5' }, r: [340, 360, 16, 8, 20, 28, 45], armies: [['suren', 'sibin', 3, 6, 3], ['karen', 'aman', 2, 4, 2], [null, 'fandou', 2, 3, 2], [null, 'arbela', 2, 2, 2]] },
  },
  {
    id: 'bosi', name: '波斯', kind: 'qin', cult: 'pers', sphere: 'west', color: '#A4553A', capital: 'istakhr', sites: prov('法尔斯'), chief: '法尔斯王', minor: '法尔斯城主', temper: 5, far: true, rank: 1, vassal: 'anxi',
    note: '居鲁士与大流士的故土，掌管圣火的祭司家族图谋王位', want: [...prov('巴比伦尼亚', '卡尔马尼亚', '埃利迈斯', '查拉塞尼', '米底', '帕提亚', '木鹿')],
    start: { ruler: { 184: 'gochihr', 190: 'gochihr', 200: 'gochihr' }, r: [130, 110, 7, 4, 8, 12, 40], armies: [['pabag', 'istakhr', 3, 3, 1]] },
  },
  {
    id: 'elimai', name: '埃利迈斯', kind: 'qin', cult: 'pers', sphere: 'west', color: '#8A7A4A', capital: 'susa', sites: prov('埃利迈斯'), chief: '埃利迈斯王', minor: '埃利迈斯将', temper: 5, far: true, rank: 1, vassal: 'anxi',
    note: '埃兰人后裔建立的王国，臣属安息', want: [],
    start: { ruler: { 184: 'orodes', 190: 'orodes', 200: 'orodes' }, r: [90, 90, 4, 2, 3, 8, 25], armies: [['orodes', 'susa', 2, 1, 1]] },
  },
  {
    id: 'hatela', name: '哈特拉', kind: 'qin', cult: 'arab', sphere: 'west', color: '#B09A5A', capital: 'hatra', sites: ['hatra'], chief: '阿拉伯人之王', minor: '哈特拉将', temper: 5, far: true, rank: 1, vassal: 'anxi',
    note: '沙漠中的圆城，有双重城墙，以石脑油与弓骑守御', want: ['nisibis', 'yuluo', 'arbela'],
    start: { ruler: { 184: 'abdsamiya', 190: 'abdsamiya', 200: 'abdsamiya' }, r: [80, 130, 5, 2, 6, 12, 40], armies: [['abdsamiya', 'hatra', 2, 2, 3]] },
  },
  {
    id: 'yameiniya', name: '亚美尼亚', kind: 'qin', cult: 'pers', sphere: 'west', color: '#7A4A7E', capital: 'artaxata', sites: prov('亚美尼亚'), chief: '亚美尼亚王', minor: '亚美尼亚侯', temper: 5, far: true, rank: 1,
    note: '国王出自安息王室，由罗马加冕', want: [...prov('伊比利亚', '阿特罗帕特尼'), 'satala', 'melitene', 'nisibis'],
    start: { ruler: { 184: 'vologases5', 190: 'vologases5', 200: 'khosrov' }, r: [130, 100, 6, 4, 10, 12, 35], armies: [['vologases5', 'artaxata', 2.5, 3, 1]] },
  },
  {
    id: 'yibiliya', name: '伊比利亚', kind: 'qin', cult: 'pers', sphere: 'west', color: '#9E6A4A', capital: 'mtskheta', sites: prov('伊比利亚'), chief: '伊比利亚王', minor: '伊比利亚将', temper: 5, far: true, rank: 1,
    note: '据守高加索山口，与阿兰人时和时战', want: ['gabala', 'karin'],
    start: { ruler: { 184: 'amazasp', 190: 'rev', 200: 'rev' }, r: [90, 60, 5, 3, 6, 9, 30], armies: [['rev', 'mtskheta', 2, 1.5, 1]] },
  },
  {
    id: 'wuyi', name: '乌弋山离', native: '塞斯坦', kind: 'qin', cult: 'pers', sphere: 'west', color: '#8C8250', capital: 'wuyi', sites: prov('塞斯坦'), chief: '乌弋王', minor: '乌弋将', temper: 5, far: true, rank: 1, vassal: 'anxi',
    note: '绝远，汉使希至；钱币一面为人头，一面为骑马者', want: ['aria', 'gaofu'],
    start: { ruler: { 184: 'sakastan', 190: 'sakastan', 200: 'sakastan' }, r: [90, 70, 5, 2, 7, 8, 25], armies: [['sakastan', 'wuyi', 1.5, 2.5, 1]] },
  },
  // ———————— 大秦与四邻 ————————
  {
    id: 'daqin', name: '大秦', native: '罗马', kind: 'qin', cult: 'rome', sphere: 'west', color: '#8F3F52', capital: 'daqin', sites: ROMAN, chief: '大秦王', minor: '大秦将', temper: 5, far: true, foes: ['anxi', 'maka'], rank: 3, drive: 0.25,
    note: '地方数千里，有四百余城，人民皆长大平正，有类中国，故谓之大秦', want: [...prov('阿迪亚波纳', '哈特拉', '奥斯若恩'), 'marobudum', 'quadi', 'iazyges', 'carpi'],
    // 图拉真走到过的东方，和奥勒留没来得及设省的北方；做了藩属也算
    quest: [...prov('巴比伦尼亚', '查拉塞尼', '埃利迈斯', '米底', '阿特罗帕特尼', '亚美尼亚', '伊比利亚', '博斯普鲁斯'), 'hermunduri', 'chatti', 'frisii', 'semnones', 'roxolani'],
    start: { ruler: { 184: 'commodus', 190: 'commodus', 200: 'severus' }, r: [620, 760, 34, 20, 14, 40, 45], armies: [['laetus', 'daqin', 6, 1, 1], ['albinus', 'daqin_nw', 6, 1, 1], [null, 'mogontiacum', 6, 1, 1], ['severus', 'carnuntum', 8, 1.5, 1.5], [null, 'novae', 5, 1, 1], ['niger', 'angu', 7, 1.5, 2], [null, 'nisibis', 3, 0.5, 1], [null, 'wuchisan', 2, 0.5, 0.5], [null, 'lambaesis', 3, 1, 0.5]] },
  },
  {
    id: 'osroene', name: '奥斯若恩', kind: 'qin', cult: 'arab', sphere: 'west', color: '#6A8E7A', capital: 'edessa', sites: ['edessa'], chief: '奥斯若恩王', minor: '奥斯若恩将', temper: 5, far: true, rank: 1, drive: 0.5, vassal: 'daqin',
    note: '埃德萨的阿拉伯王室，处于罗马与安息之间', want: ['nisibis'],
    start: { ruler: { 184: 'abgar', 190: 'abgar', 200: 'abgar' }, r: [70, 90, 3, 1, 4, 8, 35], armies: [['abgar', 'edessa', 1.5, 1, 1.5]] },
  },
  {
    id: 'maka', name: '马科曼尼', kind: 'qin', cult: 'ger', sphere: 'west', color: '#4E6A3E', capital: 'marobudum', sites: ['marobudum', 'quadi', 'hermunduri'], chief: '马科曼尼王', minor: '马科曼尼酋', temper: -5, far: true, foes: ['daqin'], rank: 1,
    note: '多瑙河北岸的强邻，曾与马可·奥勒留交战十四年', want: ['vandali', 'carnuntum', 'vindelicum', 'virunum', 'semnones', 'aquileia', 'savaria'],
    start: { ruler: { 184: 'ballomar', 190: 'ballomar', 200: 'ballomar' }, r: [110, 30, 10, 5, 5, 12, 25], armies: [['ballomar', 'marobudum', 5, 1.5, 0.5], [null, 'quadi', 3, 1, 0]] },
  },
  {
    id: 'ger', name: '日耳曼诸部', native: '苏维汇', kind: 'qin', cult: 'ger', sphere: 'west', color: '#6E7A4A', capital: 'semnones', sites: ['semnones', 'chatti', 'frisii', 'saxones'], chief: '苏维汇王', minor: '日耳曼酋', temper: -5, far: true,
    note: '莱茵河以东林地的数十部落，正逐渐结为联盟', want: ['hermunduri', 'mogontiacum', 'colonia', 'argentorate', 'burgundiones', 'treveri'],
    start: { ruler: { 184: 'ariogaesus', 190: 'ariogaesus', 200: 'ariogaesus' }, r: [110, 20, 10, 4, 3, 10, 20], armies: [['ariogaesus', 'semnones', 4.5, 0.5, 0.5], [null, 'chatti', 3, 0.5, 0]] },
  },
  {
    id: 'gete', name: '哥特', kind: 'qin', cult: 'ger', sphere: 'west', color: '#4A5E7E', capital: 'gothi', sites: ['gothi', 'gepidae', 'burgundiones', 'vandali'], chief: '哥特王', minor: '哥特酋', temper: -5, far: true, foes: ['sarmat'],
    note: '自波罗的海渡海而来的部族，正乘车南迁', want: ['carpi', 'roxolani', 'olbia', 'tanais', 'tomis', 'daqin_d', 'porolissum'],
    start: { ruler: { 184: 'berig', 190: 'filimer', 200: 'filimer' }, r: [120, 20, 10, 4, 6, 10, 25], armies: [['filimer', 'gothi', 5, 1.5, 0.5], [null, 'vandali', 2.5, 1, 0]] },
  },
  {
    id: 'sarmat', name: '萨尔马提亚', native: '雅济吉斯', kind: 'qi', cult: 'nomad', sphere: 'west', color: '#8E7A5E', capital: 'iazyges', sites: ['iazyges', 'carpi', 'roxolani'], chief: '雅济吉斯王', minor: '萨尔马提亚酋', temper: -5, far: true, foes: ['daqin'],
    note: '骑兵之民，分居罗马多瑙诸省两侧', want: ['daqin_d', 'apulum', 'porolissum', 'sirmium', 'aquincum'],
    start: { ruler: { 184: 'zanticus', 190: 'zanticus', 200: 'zanticus' }, r: [90, 30, 7, 3, 12, 10, 20], armies: [['zanticus', 'iazyges', 0.5, 4.5, 0], [null, 'roxolani', 0, 2.5, 0]] },
  },
  {
    id: 'bosporus', name: '博斯普鲁斯', kind: 'qin', cult: 'rome', sphere: 'west', color: '#4E8A9A', capital: 'pantikapaion', sites: prov('博斯普鲁斯'), chief: '博斯普鲁斯王', minor: '博斯普鲁斯将', temper: 5, far: true, rank: 1, vassal: 'daqin',
    note: '海峡两岸的希腊王国，国王自称恺撒之友、罗马人之友', want: ['roxolani', 'phasis'],
    start: { ruler: { 184: 'sauromates', 190: 'sauromates', 200: 'sauromates' }, r: [140, 120, 5, 2, 6, 10, 40], armies: [['sauromates', 'pantikapaion', 2, 2, 1]] },
  },
  // ———————— 红海两岸 ————————
  {
    id: 'saba', name: '萨巴', kind: 'qin', cult: 'arab', sphere: 'west', color: '#B8923E', capital: 'marib', sites: prov('萨巴'), chief: '萨巴王', minor: '萨巴部长', temper: 5, far: true, rank: 1,
    note: '南阿拉伯最早称雄之国，相传为示巴女王故土', want: [...prov('希木叶尔', '哈德拉毛'), 'yathrib'],
    start: { ruler: { 184: 'alhan', 190: 'alhan', 200: 'shair' }, r: [110, 150, 6, 2, 3, 12, 40], armies: [['shair', 'marib', 3, 1, 1.5]] },
  },
  {
    id: 'ximuye', name: '希木叶尔', kind: 'qin', cult: 'arab', sphere: 'west', color: '#6E4E3E', capital: 'zafar', sites: prov('希木叶尔'), chief: '希木叶尔王', minor: '希木叶尔部长', temper: 5, far: true, foes: ['saba'], rank: 1,
    note: '据有高地与红海口，自称萨巴与赖丹之王', want: [...prov('萨巴', '哈德拉毛'), 'avalites'],
    start: { ruler: { 184: 'tharan', 190: 'tharan', 200: 'tharan' }, r: [120, 160, 6, 2, 2, 11, 35], armies: [['tharan', 'zafar', 3, 0.5, 1.5]] },
  },
  {
    id: 'hadalamao', name: '哈德拉毛', kind: 'qin', cult: 'arab', sphere: 'west', color: '#9E8A6E', capital: 'shabwa', sites: prov('哈德拉毛'), chief: '哈德拉毛王', minor: '哈德拉毛部长', temper: 5, far: true, rank: 1, drive: 0.5,
    note: '乳香产地，罗马神庙所用多出于此', want: [...prov('希木叶尔'), 'omana'],
    start: { ruler: { 184: 'yadail', 190: 'yadail', 200: 'iliazz' }, r: [90, 200, 5, 1, 2, 10, 35], armies: [['yadail', 'shabwa', 2.5, 0.5, 1.5]] },
  },
  {
    id: 'akesumu', name: '阿克苏姆', kind: 'qin', cult: 'arab', sphere: 'west', color: '#4E4E7E', capital: 'aksum', sites: prov('阿克苏姆'), chief: '阿克苏姆王', minor: '阿克苏姆将', temper: 5, far: true, foes: ['ximuye'], rank: 1,
    note: '红海西岸的新兴强国，据高原而有海港', want: [...prov('希木叶尔', '萨巴', '库施')],
    start: { ruler: { 184: 'zoskales', 190: 'gadarat', 200: 'gadarat' }, r: [120, 140, 7, 3, 1, 12, 35], armies: [['gadarat', 'aksum', 4, 0.5, 1.5]] },
  },
  {
    id: 'kushi', name: '库施', native: '麦罗埃', kind: 'qin', cult: 'arab', sphere: 'west', color: '#7E3E3E', capital: 'meroe', sites: prov('库施'), chief: '库施王', minor: '库施将', temper: 5, far: true, rank: 2, drive: 0.5,
    note: '以弓手著称，国中金字塔多于埃及', want: ['wudan', 'berenice', 'aksum'],
    start: { ruler: { 184: 'amanitenmemide', 190: 'amanitenmemide', 200: 'amanitenmemide' }, r: [110, 100, 5, 8, 2, 11, 40], armies: [['amanitenmemide', 'meroe', 2, 0.5, 2.5]] },
  },
  // ———————— 半路才有的：一九三年罗马诸将争位（engine/tales/abroad_big.ts 里拉起来，开局没有）————————
  ...([['rm_sev', '塞维鲁军', '#A8683C', 'daqin', 'severus'], ['rm_nig', '尼格尔军', '#B8963C', 'angu', 'niger'], ['rm_alb', '阿尔比努斯军', '#7C8CA8', 'daqin_n', 'albinus']] as const).map(([id, name, color, capital]): TribeDef => ({
    id, of: 'daqin', name, kind: 'qin', cult: 'rome', sphere: 'west', color, capital, sites: [], chief: '罗马将军', minor: '罗马副将', temper: 0, far: true, rank: 2, foes: ['daqin', 'rm_sev', 'rm_nig', 'rm_alb'].filter((x) => x !== id),
    note: '由军团拥立的皇帝，自居罗马正统', want: ROMAN,
  })),
];
/** 罗马三支军团各据的行省 */
export const ROMAN_PARTS = { sev: less(zhous('意大利', '多瑙', '希腊', '阿非利加'), 'byzantium'), nig: [...less(zhous('小亚细亚', '叙利亚', '埃及'), 'edessa'), 'byzantium'], alb: zhous('不列颠', '高卢', '西班牙') };
