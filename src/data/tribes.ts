// 塞外与山中的部族：各有酋长、兵马和脾气的势力，不再是没有主人的空地。
// 首领取自《三国志》《后汉书》《魏略》《三国史记》与《三国演义》；史书没留下名字的，只写称号，不另编名字。
import type { EarlyRow } from './people_early';
import type { ArmyRow, FacSpec, Scenario } from './scenarios';

/** 部族的底色：骑射之民、山蛮、山越、羌、氐、东夷、西域城郭；倭、南海诸国、天竺与贵霜、安息与大秦 */
export type TribeKind = 'qi' | 'man' | 'yue' | 'qiang' | 'di' | 'dong' | 'xi' | 'wo' | 'nan' | 'zhu' | 'qin';
export interface TribeDef {
  id: string;
  name: string;
  kind: TribeKind;
  color: string;
  capital: string;
  sites: string[]; // 本部世居之地（被人占去后仍会思归）
  chief: string; // 后继者史书无名时的称号
  minor: string; // 无名小帅的称号
  temper: number; // 与中原诸侯平日的亲疏，好感慢慢回到这里
  note: string;
  far?: boolean; // 远方外国：平日不与诸侯争地，要遣使才说得上话
  /** 开局：主公、[粮 钱 兵员 铁 马 名望 大义]、军团 */
  start?: { ruler: Partial<Record<'184' | '190' | '200', string>>; r: [number, number, number, number, number, number, number]; armies: [gen: string | null, loc: string, inf: number, cav: number, arc: number][] };
}

export const TRIBE_DEFS: TribeDef[] = [
  // 原有四家（开局写在剧本里）
  { id: 'xiongnu', name: '南匈奴', kind: 'qi', color: '#8D6E5A', capital: 'meiji', sites: ['meiji', 'hetao'], chief: '匈奴单于', minor: '匈奴骨都侯', temper: 0, note: '' },
  { id: 'wuhuan', name: '乌桓', kind: 'qi', color: '#8A7A66', capital: 'wuhuan_lx', sites: ['wuhuan_sg', 'wuhuan_yb', 'wuhuan_lx', 'wuhuan_ld'], chief: '乌桓大人', minor: '乌桓小帅', temper: -5, note: '' },
  { id: 'xianbei', name: '鲜卑', kind: 'qi', color: '#6A5A4A', capital: 'danhan', sites: ['xianbei_e', 'xianbei_c', 'xianbei_w', 'xianbei_h', 'danhan', 'mobei'], chief: '鲜卑大人', minor: '鲜卑小帅', temper: -20, note: '' },
  {
    id: 'nanman', name: '南蛮', kind: 'man', color: '#7A8C3E', capital: 'kunming', sites: ['kunming', 'sou', 'ailao', 'gouding', 'pu', 'yelang', 'zuodu'], chief: '南中大帅', minor: '南中洞主', temper: -10,
    note: '叟、濮、昆明诸种，散居南中山谷',
    start: { ruler: { 184: 'nanzhongshuai', 190: 'nanzhongshuai' }, r: [80, 20, 5, 2, 1, 8, 15], armies: [[null, 'kunming', 3, 0, 1]] },
  },
  // 新起的十家
  {
    id: 'wuxi', name: '五溪蛮', kind: 'man', color: '#B0673C', capital: 'wuxi', sites: ['wuxi', 'linjun'], chief: '五溪大帅', minor: '五溪小帅', temper: 0,
    note: '雄、樠、辰、酉、武五溪之民，蛮王沙摩柯勇冠诸部',
    start: { ruler: { 184: 'shamoke', 190: 'shamoke', 200: 'shamoke' }, r: [90, 20, 5, 2, 0, 12, 15], armies: [['shamoke', 'wuxi', 4, 0, 1], [null, 'linjun', 1.5, 0, 0.5]] },
  },
  {
    id: 'shanyue', name: '山越', kind: 'yue', color: '#6E8E6A', capital: 'shanyue', sites: ['shanyue', 'minyue', 'shanyue_kj', 'yueren'], chief: '山越宗帅', minor: '山越小帅', temper: -15,
    note: '丹阳、鄱阳、会稽深山里的宗部，自铸甲兵，不纳王租',
    start: { ruler: { 184: 'zulang', 190: 'zulang', 200: 'feizhan' }, r: [120, 30, 7, 5, 0, 10, 10], armies: [['zulang', 'shanyue', 4, 0, 1], ['jinqi', 'minyue', 2, 0, 0.5], ['panlin', 'shanyue_kj', 2, 0, 0]] },
  },
  {
    id: 'di', name: '武都氐', kind: 'di', color: '#8C6F9C', capital: 'di', sites: ['di', 'qiang_sl'], chief: '百顷氐王', minor: '氐中小帅', temper: 0,
    note: '杨氏世居仇池百顷，羊马织布，能与汉人通婚姻',
    start: { ruler: { 184: 'yangju', 190: 'yangju', 200: 'yangqianwan' }, r: [100, 30, 4, 2, 4, 10, 20], armies: [['yangqianwan', 'di', 3, 1, 0], ['agui', 'qiang_sl', 1.5, 1, 0]] },
  },
  {
    id: 'qiang', name: '西羌', kind: 'qiang', color: '#A98A52', capital: 'qiang_sd', sites: ['qiang_sd', 'qiang_mn', 'qiang_fa', 'qiang_bh', 'huangzhong'], chief: '羌中大豪', minor: '羌豪', temper: -10,
    note: '烧当、参狼、牦牛诸种，畜牧为生，合则为寇，散则为民',
    start: { ruler: { 184: 'cheliji', 190: 'cheliji', 200: 'cheliji' }, r: [90, 20, 6, 2, 12, 10, 10], armies: [['yueji', 'qiang_sd', 2, 3, 0], [null, 'qiang_bh', 0.5, 2, 0]] },
  },
  {
    id: 'wuhu', name: '乌浒', kind: 'yue', color: '#5F8F7C', capital: 'wuhu', sites: ['wuhu'], chief: '乌浒大帅', minor: '乌浒小帅', temper: -5,
    note: '郁林、合浦之间的峒民，以毒矢射鸟兽',
    start: { ruler: { 184: 'wuhushuai', 190: 'wuhushuai', 200: 'wuhushuai' }, r: [60, 10, 3, 1, 0, 5, 10], armies: [['wuhushuai', 'wuhu', 1.5, 0, 1.5]] },
  },
  {
    id: 'gaogouli', name: '高句丽', kind: 'dong', color: '#7C4A4A', capital: 'gaogouli', sites: ['gaogouli', 'woju', 'huimo'], chief: '高句丽王', minor: '高句丽大加', temper: -10,
    note: '貊人之国，依山谷而居，习战斗，沃沮、东濊皆属之',
    start: { ruler: { 184: 'nanwu', 190: 'nanwu', 200: 'yanyou' }, r: [140, 50, 7, 4, 4, 15, 30], armies: [['yanyou', 'gaogouli', 5, 1.5, 1], ['baqi', 'woju', 1.5, 0.5, 0]] },
  },
  {
    id: 'fuyu', name: '夫余', kind: 'dong', color: '#8F8A5C', capital: 'fuyu', sites: ['fuyu', 'yilou'], chief: '夫余王', minor: '夫余大加', temper: 15,
    note: '东夷之域最平敞，出名马、赤玉、貂狖，世世附汉',
    start: { ruler: { 184: 'weiqiutai', 190: 'weiqiutai', 200: 'weiqiutai' }, r: [160, 50, 5, 2, 8, 12, 35], armies: [['weiqiutai', 'fuyu', 1.5, 3, 0]] },
  },
  {
    id: 'shanshan', name: '鄯善', kind: 'xi', color: '#B59A5E', capital: 'shanshan', sites: ['shanshan', 'loulan', 'qiemo'], chief: '鄯善王', minor: '鄯善辅国侯', temper: 5,
    note: '西域南道大国，且末、小宛、精绝皆并属之',
    start: { ruler: { 184: 'shanshanwang', 190: 'shanshanwang', 200: 'shanshanwang' }, r: [90, 90, 3, 1, 4, 8, 30], armies: [[null, 'shanshan', 1.5, 1, 1]] },
  },
  {
    id: 'cheshi', name: '车师', kind: 'xi', color: '#9C7A5C', capital: 'cheshi', sites: ['cheshi', 'pulei'], chief: '车师王', minor: '车师都尉', temper: 5,
    note: '据交河、赖城，扼西域北道，汉与匈奴争之二百年',
    start: { ruler: { 184: 'cheshiwang', 190: 'cheshiwang', 200: 'cheshiwang' }, r: [80, 70, 3, 1, 6, 8, 30], armies: [[null, 'cheshi', 1, 2, 0]] },
  },
  {
    id: 'yanqi', name: '焉耆', kind: 'xi', color: '#8A5F4A', capital: 'yanqi', sites: ['yanqi'], chief: '焉耆王', minor: '焉耆左将', temper: 0,
    note: '四面有大山，有鱼盐蒲苇之利，尉犁、危须皆属之',
    start: { ruler: { 184: 'yanqiwang', 190: 'yanqiwang', 200: 'yanqiwang' }, r: [80, 80, 3, 1, 4, 8, 25], armies: [[null, 'yanqi', 2, 1, 0.5]] },
  },
  // 大地图上新来的近邻
  {
    id: 'han3', name: '三韩', kind: 'dong', color: '#5C8C9C', capital: 'mahan', sites: ['mahan', 'chenhan', 'bianhan'], chief: '辰王', minor: '韩中臣智', temper: 0,
    note: '马韩、辰韩、弁韩凡七十八国，各有长帅，辰王治月支国',
    start: { ruler: { 184: 'chenwang', 190: 'chenwang', 200: 'chenwang' }, r: [150, 40, 6, 6, 0, 10, 25], armies: [[null, 'mahan', 3, 0, 1], [null, 'bianhan', 1.5, 0, 0.5]] },
  },
  {
    id: 'qiuci', name: '龟兹', kind: 'xi', color: '#6C7FA0', capital: 'qiuci', sites: ['qiuci', 'gumo'], chief: '龟兹王', minor: '龟兹左将', temper: 5,
    note: '北道大国，白氏世为王，能铸冶，姑墨、温宿、尉头皆属之',
    start: { ruler: { 184: 'qiuciwang', 190: 'qiuciwang', 200: 'qiuciwang' }, r: [110, 110, 4, 5, 5, 10, 30], armies: [[null, 'qiuci', 2.5, 1.5, 1]] },
  },
  {
    id: 'yutian', name: '于阗', kind: 'xi', color: '#5E9A88', capital: 'yutian', sites: ['yutian', 'yumi'], chief: '于阗王', minor: '于阗辅国侯', temper: 5,
    note: '南道大国，多玉石，攻破拘弥，戎卢、渠勒、皮山皆属之',
    start: { ruler: { 184: 'anguo', 190: 'anguo', 200: 'shanxi' }, r: [110, 120, 4, 1, 5, 10, 30], armies: [[null, 'yutian', 2.5, 1.5, 1]] },
  },
  {
    id: 'shule', name: '疏勒', kind: 'xi', color: '#A0705E', capital: 'shule', sites: ['shule', 'suoju'], chief: '疏勒王', minor: '疏勒都尉', temper: -5,
    note: '当葱岭道口，西去大月氏、大宛、康居，莎车、桢中皆属之',
    start: { ruler: { 184: 'hede', 190: 'hede', 200: 'hede' }, r: [100, 90, 4, 1, 5, 10, 25], armies: [[null, 'shule', 2.5, 1.5, 0.5]] },
  },
  // —— 远方外国 ——
  {
    id: 'wo', name: '倭国', kind: 'wo', color: '#C0566A', capital: 'yematai', sites: ['yematai', 'touma', 'yidu'], chief: '倭王', minor: '倭国大率', temper: 10, far: true,
    note: '倭国乱，相攻伐历年，乃共立一女子为王，名曰卑弥呼',
    start: { ruler: { 184: 'beimihu', 190: 'beimihu', 200: 'beimihu' }, r: [160, 40, 6, 1, 0, 12, 35], armies: [[null, 'yematai', 3, 0, 1], [null, 'yidu', 1.5, 0, 0.5]] },
  },
  {
    id: 'linyi', name: '林邑', kind: 'nan', color: '#3F7F86', capital: 'linyi', sites: ['linyi', 'dianchong'], chief: '林邑王', minor: '林邑将', temper: -15, far: true,
    note: '本汉象林县，功曹之子区连杀令，自立为王',
    start: { ruler: { 200: 'oulian' }, r: [90, 40, 4, 2, 0, 8, 15], armies: [['oulian', 'linyi', 3, 0, 1]] },
  },
  {
    id: 'funan', name: '扶南', kind: 'nan', color: '#4F8A5E', capital: 'funan', sites: ['funan', 'dunxun', 'jiuzhi'], chief: '扶南王', minor: '扶南将', temper: 5, far: true,
    note: '在日南之南，海西大湾中，乘大舶往来，贡赋以金银珠香',
    start: { ruler: { 184: 'pankuang', 190: 'pankuang', 200: 'pankuang' }, r: [180, 120, 6, 3, 0, 14, 30], armies: [[null, 'funan', 5, 0, 1.5]] },
  },
  {
    id: 'shanguo', name: '掸国', kind: 'nan', color: '#88764A', capital: 'shan_c', sites: ['shan_c', 'piaoyue', 'dunrenyi'], chief: '掸国王', minor: '掸国小君', temper: 5, far: true,
    note: '永昌徼外，曾献乐及幻人，西南通大秦',
    start: { ruler: { 184: 'shanguowang', 190: 'shanguowang', 200: 'shanguowang' }, r: [120, 60, 4, 1, 0, 8, 25], armies: [[null, 'shan_c', 2.5, 0, 1]] },
  },
  {
    id: 'wusun', name: '乌孙', kind: 'qi', color: '#7E8A6A', capital: 'chigu', sites: ['chigu', 'yilie', 'wusun_e'], chief: '乌孙昆弥', minor: '乌孙翕侯', temper: 10, far: true,
    note: '随畜逐水草，国多马，汉室曾两嫁公主',
    start: { ruler: { 184: 'kunmi', 190: 'kunmi', 200: 'kunmi' }, r: [120, 40, 6, 2, 14, 12, 30], armies: [[null, 'chigu', 0.5, 5, 0], [null, 'yilie', 0, 2, 0]] },
  },
  {
    id: 'dawan', name: '大宛', kind: 'xi', color: '#A8803E', capital: 'guishan', sites: ['guishan', 'ershi', 'yucheng'], chief: '大宛王', minor: '大宛贵人', temper: 0, far: true,
    note: '城郭七十余，出汗血马，嗜酒，人善贾',
    start: { ruler: { 184: 'dawanwang', 190: 'dawanwang', 200: 'dawanwang' }, r: [110, 120, 4, 2, 10, 10, 30], armies: [[null, 'guishan', 2, 3, 1]] },
  },
  {
    id: 'kangju', name: '康居', kind: 'qi', color: '#7A6E94', capital: 'beitian', sites: ['beitian', 'suyi', 'yuni', 'aojian', 'yancai', 'yanguo'], chief: '康居王', minor: '康居小王', temper: 0, far: true,
    note: '行国，控弦者八九万，粟弋、奄蔡皆属之',
    start: { ruler: { 184: 'kangjuwang', 190: 'kangjuwang', 200: 'kangjuwang' }, r: [140, 90, 7, 2, 14, 12, 30], armies: [[null, 'beitian', 0.5, 6, 0]] },
  },
  {
    id: 'dingling', name: '丁零', kind: 'qi', color: '#7C8894', capital: 'dingling', sites: ['dingling', 'jiankun', 'hude'], chief: '丁零大人', minor: '丁零小帅', temper: -5, far: true,
    note: '北海之南，乘高轮车，逐水草，出名鼠皮',
    start: { ruler: { 184: 'dinglingwang', 190: 'dinglingwang', 200: 'dinglingwang' }, r: [80, 10, 4, 1, 10, 6, 15], armies: [[null, 'dingling', 0, 3, 0]] },
  },
  {
    id: 'guishuang', name: '贵霜', kind: 'zhu', color: '#B5762E', capital: 'lanshi', sites: ['lanshi', 'shuangmi', 'gaofu', 'jibin', 'shendu'], chief: '贵霜王', minor: '贵霜翕侯', temper: 5, far: true,
    note: '汉本其故号，言大月氏云，灭濮达、罽宾、天竺，最为富盛',
    start: { ruler: { 184: 'guishuangwang', 190: 'guishuangwang', 200: 'bodiao' }, r: [260, 260, 12, 6, 14, 26, 50], armies: [[null, 'lanshi', 5, 6, 2], [null, 'jibin', 5, 2, 2]] },
  },
  {
    id: 'tianzhu', name: '天竺', kind: 'zhu', color: '#9A8F3E', capital: 'tianzhu', sites: ['tianzhu', 'shaqi', 'liner', 'panyue', 'xitian', 'nantian', 'nantian_e', 'huangzhi', 'yichengbu'], chief: '天竺王', minor: '天竺小王', temper: 10, far: true,
    note: '乘象而战，修浮图道，不杀伐，与大秦、安息交市海中',
    start: { ruler: { 184: 'tianzhuwang', 190: 'tianzhuwang', 200: 'tianzhuwang' }, r: [300, 240, 10, 4, 4, 18, 40], armies: [[null, 'tianzhu', 6, 1, 2], [null, 'nantian', 4, 0, 2]] },
  },
  {
    id: 'anxi', name: '安息', kind: 'qin', color: '#5B7E8F', capital: 'fandou', sites: ['fandou', 'muluc', 'wuyi', 'aman', 'sibin', 'tiaozhi', 'anxi_n', 'anxi_s'], chief: '安息王', minor: '安息将', temper: 5, far: true,
    note: '地方数千里，小城数百，常欲以汉缯彩与大秦交市',
    start: { ruler: { 184: 'anxiwang', 190: 'anxiwang', 200: 'anxiwang' }, r: [320, 320, 14, 8, 16, 28, 50], armies: [[null, 'fandou', 4, 8, 3], [null, 'sibin', 5, 4, 3]] },
  },
  {
    id: 'daqin', name: '大秦', kind: 'qin', color: '#8F3F52', capital: 'daqin', sites: ['daqin', 'daqin_w', 'daqin_n', 'daqin_d', 'daqin_s', 'daqin_nw', 'daqin_sw', 'haidong', 'wuchisan', 'wudan', 'xiandu', 'qielan', 'yuluo', 'angu', 'zesan', 'lvfen'], chief: '大秦王', minor: '大秦将', temper: 10, far: true,
    note: '地方数千里，有四百余城，人民皆长大平正，有类中国，故谓之大秦',
    start: { ruler: { 184: 'daqinwang', 190: 'daqinwang', 200: 'daqinwang' }, r: [420, 480, 20, 14, 10, 34, 60], armies: [[null, 'daqin', 9, 2, 2], [null, 'angu', 8, 3, 3], [null, 'daqin_d', 8, 1, 2]] },
  },
];
export const TRIBE: Record<string, TribeDef> = Object.fromEntries(TRIBE_DEFS.map((d) => [d.id, d]));
/** 远方外国 */
export const isFar = (f: string | undefined): boolean => !!f && !!TRIBE[f]?.far;
/** 地点 → 世居其地的部族 */
export const HOME_TRIBE: Record<string, string> = Object.fromEntries(TRIBE_DEFS.flatMap((d) => d.sites.map((s) => [s, d.id])));

const UNNAMED = '名字史书不载';
/** 部族人物（格式同 people_early.ts） */
export const TRIBE_CHARS: EarlyRow[] = [
  ['shamoke', '沙摩柯', 13, 16, 7, 6, 10, 163, 236, 184, 'wuxi', undefined, ['勇猛'], '五溪蛮王，《三国志》称“胡王沙摩柯”；演义：使铁蒺藜骨朵，一箭射中甘宁', 'j', 3],
  ['zulang', '祖郎', 12, 13, 8, 6, 5, 155, 214, 184, 'shanyue', undefined, ['勇猛'], '丹阳宗帅，围过孙策，险些取他性命；后为孙策所擒，署门下贼曹', 'j', 1],
  ['feizhan', '费栈', 11, 12, 8, 5, -5, 170, 226, 194, 'shanyue', undefined, ['野心'], '丹阳山越帅，受曹操印绶，扇动山越为内应，为陆逊所破', 'j', 1],
  ['jinqi', '金奇', 10, 12, 6, 5, 0, 165, 212, 184, 'shanyue', undefined, undefined, '歙县帅，率万户屯安勒山，为贺齐所破', 'j', 0],
  ['maogan', '毛甘', 10, 11, 6, 5, 0, 168, 213, 190, 'shanyue', undefined, undefined, '歙县帅，率万户屯乌聊山，后降于贺齐', 'j', 0],
  ['panlin', '潘临', 10, 11, 7, 5, 0, 160, 210, 184, 'shanyue', undefined, undefined, '会稽山贼大帅，为患多年，为陆逊所平', 'j', 0],
  ['pengqi', '彭绮', 11, 11, 9, 6, -10, 184, 230, 217, 'shanyue', undefined, ['野心'], '鄱阳大帅，自称将军，攻没诸县，众数万人', 'j', 1],
  ['yangju', '杨驹', 10, 11, 8, 8, 10, 138, 196, 180, 'di', undefined, undefined, '氐人大帅，勇健多计略，始迁仇池，其上百顷', 'j', 0],
  ['yangqianwan', '杨千万', 12, 13, 7, 7, 5, 168, 228, 184, 'di', 'yangju', undefined, '百顷氐王，有部落万余，从马超攻陇上，败后入蜀', 'j', 1],
  ['agui', '阿贵', 11, 13, 6, 5, 0, 162, 216, 184, 'di', undefined, ['勇猛'], '兴国氐王，有部落万余，从马超，为夏侯渊所灭', 'j', 1],
  ['doumao', '窦茂', 11, 12, 6, 5, 0, 170, 224, 196, 'di', undefined, ['善守'], '河池氐王，恃险不服，曹操西征张鲁时攻屠之', 'j', 1],
  ['cheliji', '彻里吉', 13, 12, 8, 9, 5, 160, 234, 184, 'qiang', undefined, ['骑将'], '演义：西羌国王', 'y', 2],
  ['yadan', '雅丹', 8, 7, 13, 12, 10, 163, 235, 188, 'qiang', undefined, undefined, '演义：西羌丞相，彻里吉的谋主', 'y', 2],
  ['yueji', '越吉', 12, 15, 5, 4, 10, 165, 230, 184, 'qiang', undefined, ['骑将'], '演义：西羌元帅，使铁锤，统铁车兵', 'y', 2],
  ['midang', '迷当', 12, 12, 8, 7, 0, 203, 262, 224, 'qiang', undefined, ['骑将'], '羌中大豪，数与姜维相应', 'j', 2],
  ['wuhushuai', '乌浒大帅', 10, 12, 6, 5, 0, 148, 214, 180, 'wuhu', undefined, undefined, UNNAMED, 'j', 0],
  ['bogu', '伯固', 11, 11, 9, 11, 0, 100, 179, 165, 'gaogouli', undefined, undefined, '高句丽新大王', 'j', 0],
  ['nanwu', '男武', 13, 14, 12, 13, 0, 150, 197, 179, 'gaogouli', 'bogu', undefined, '高句丽故国川王，亲率精骑破辽东兵，举乙巴素为相', 'j', 0],
  ['baqi', '拔奇', 12, 13, 7, 6, -10, 158, 222, 180, 'gaogouli', 'bogu', ['野心'], '男武之弟，长而不得立，怨而奔辽东公孙氏', 'j', 0],
  ['yanyou', '延优', 12, 11, 13, 12, 0, 168, 227, 184, 'gaogouli', 'bogu', undefined, '高句丽山上王，《三国志》作伊夷模，徙都丸都', 'j', 0],
  ['yibasu', '乙巴素', 7, 4, 15, 17, 20, 140, 203, 191, 'gaogouli', undefined, ['治世'], '出于田间，故国川王举为国相，政教大明', 'j', 0],
  ['weigong', '位宫', 14, 14, 12, 10, 0, 209, 248, 225, 'gaogouli', 'yanyou', ['野心'], '高句丽东川王，生而能视，善射猎，数寇西安平，为毌丘俭所破', 'j', 1],
  ['weiqiutai', '尉仇台', 11, 11, 11, 12, 10, 152, 212, 180, 'fuyu', undefined, undefined, '夫余王，附于辽东，公孙度以宗女妻之', 'j', 0],
  ['jianweiju', '简位居', 10, 10, 10, 11, 10, 178, 234, 196, 'fuyu', 'weiqiutai', undefined, '夫余王，尉仇台之后', 'j', 0],
  ['mayu', '麻余', 9, 9, 9, 10, 5, 207, 246, 224, 'fuyu', 'jianweiju', undefined, '简位居庶子，诸加共立为王', 'j', 0],
  ['shanshanwang', '鄯善王', 9, 9, 10, 11, 5, 150, 214, 180, 'shanshan', undefined, undefined, UNNAMED, 'j', 0],
  ['cheshiwang', '车师王', 10, 11, 8, 8, 5, 155, 216, 180, 'cheshi', undefined, undefined, UNNAMED, 'j', 0],
  ['yiduoza', '壹多杂', 11, 11, 9, 9, 10, 183, 246, 208, 'cheshi', undefined, undefined, '车师后部王，治于赖城；魏赐其守魏侍中，号大都尉', 'j', 0],
  ['yanqiwang', '焉耆王', 10, 10, 9, 9, -5, 152, 218, 180, 'yanqi', undefined, undefined, UNNAMED, 'j', 0],
  // 三韩、西域
  ['chenwang', '辰王', 9, 9, 9, 10, 0, 150, 216, 180, 'han3', undefined, undefined, '治月支国，辰韩十二国属之；名字史书不载', 'j', 0],
  ['qiuciwang', '龟兹王', 10, 10, 10, 10, 5, 152, 218, 180, 'qiuci', undefined, undefined, '白氏；名字史书不载', 'j', 0],
  ['anguo', '安国', 12, 12, 9, 8, 0, 138, 196, 160, 'yutian', undefined, ['野心'], '于阗王，熹平四年攻拘弥，大破之，杀其王', 'j', 0],
  ['shanxi', '山习', 9, 9, 10, 12, 10, 170, 236, 194, 'yutian', undefined, undefined, '于阗王，遣使献名马于魏', 'j', 0],
  ['hede', '和得', 11, 12, 11, 7, -10, 136, 204, 160, 'shule', undefined, ['野心'], '建宁元年于猎中射杀疏勒王，自立为王；凉州发兵三万攻桢中城，四十余日不能下', 'j', 0],
  // 远方外国
  ['beimihu', '卑弥呼', 7, 2, 14, 15, 10, 167, 248, 180, 'wo', undefined, ['治世'], '倭女王，事鬼道，能惑众，年长不嫁，有男弟佐治国', 'j', 1],
  ['nanshengmi', '难升米', 8, 8, 11, 12, 15, 196, 252, 218, 'wo', undefined, undefined, '倭大夫，景初中渡海诣带方，拜率善中郎将', 'j', 0],
  ['yiyu', '壹与', 6, 2, 11, 13, 10, 235, 292, 248, 'wo', undefined, undefined, '卑弥呼宗女，年十三为王，国中遂定', 'j', 0],
  ['oulian', '区连', 12, 13, 10, 8, -10, 160, 222, 190, 'linyi', undefined, ['野心'], '象林功曹之子，杀县令，自立为林邑王', 'j', 0],
  ['pankuang', '盘况', 9, 8, 13, 11, 0, 110, 202, 150, 'funan', undefined, undefined, '扶南王混填之后，诈力并诸小邑，年九十余乃死', 'j', 0],
  ['panpan', '盘盘', 6, 5, 8, 8, 0, 158, 206, 180, 'funan', 'pankuang', undefined, '盘况中子，以国事委其大将范蔓', 'j', 0],
  ['fanman', '范蔓', 15, 14, 12, 11, 5, 168, 228, 190, 'funan', undefined, ['野心'], '扶南大将，国人共举为王，治作大船，穷涨海，攻十余国', 'j', 1],
  ['fanzhan', '范旃', 11, 11, 13, 9, 5, 190, 244, 214, 'funan', undefined, ['野心'], '范蔓姊子，篡立，遣使诣天竺，又献乐人方物于吴', 'j', 0],
  ['fanxun', '范寻', 10, 10, 11, 12, 5, 212, 288, 240, 'funan', undefined, undefined, '扶南大将，代立为王，康泰、朱应尝见之', 'j', 0],
  ['shanguowang', '掸国王', 8, 8, 9, 10, 5, 150, 214, 180, 'shanguo', undefined, undefined, UNNAMED, 'j', 0],
  ['kunmi', '乌孙昆弥', 12, 12, 9, 10, 5, 152, 218, 180, 'wusun', undefined, ['骑将'], UNNAMED, 'j', 0],
  ['dawanwang', '大宛王', 9, 9, 10, 10, 0, 150, 216, 180, 'dawan', undefined, undefined, UNNAMED, 'j', 0],
  ['kangjuwang', '康居王', 12, 12, 9, 9, 0, 152, 217, 180, 'kangju', undefined, ['骑将'], UNNAMED, 'j', 0],
  ['dinglingwang', '丁零大人', 10, 11, 7, 6, -5, 152, 214, 180, 'dingling', undefined, undefined, UNNAMED, 'j', 0],
  ['guishuangwang', '贵霜王', 13, 11, 13, 14, 5, 135, 193, 160, 'guishuang', undefined, undefined, '名字史书不载', 'j', 0],
  ['bodiao', '波调', 13, 11, 13, 14, 10, 160, 233, 190, 'guishuang', undefined, ['治世'], '大月氏王，太和三年遣使奉献，魏以为亲魏大月氏王', 'j', 1],
  ['tianzhuwang', '天竺王', 10, 8, 12, 13, 10, 150, 217, 180, 'tianzhu', undefined, undefined, UNNAMED, 'j', 0],
  ['anxiwang', '安息王', 14, 13, 12, 12, 5, 150, 219, 180, 'anxi', undefined, undefined, UNNAMED, 'j', 0],
  ['daqinwang', '大秦王', 14, 12, 13, 14, 5, 150, 216, 180, 'daqin', undefined, undefined, '桓帝时大秦王安敦曾遣使来；此王名字史书不载', 'j', 0],
  ['nanzhongshuai', '南中大帅', 10, 12, 7, 6, 0, 148, 201, 180, 'nanman', undefined, undefined, UNNAMED, 'j', 0],
];

/** 把部族编进剧本：谁开局没有写明归属，就归世居其地的部族 */
export function withTribes(sc: Scenario): Scenario {
  const facs: FacSpec[] = [...sc.facs], own = { ...sc.own };
  const armies: ArmyRow[] = [...sc.armies];
  const opinion = [...sc.opinion];
  for (const d of TRIBE_DEFS) {
    const has = facs.some((f) => f.id === d.id);
    const ruler = d.start?.ruler[sc.id];
    if (!has && !ruler) continue;
    for (const s of d.sites) if (own[s] === undefined) own[s] = d.id;
    if (has) continue;
    const r = d.start!.r;
    facs.push({ id: d.id, name: d.name, ruler: ruler!, color: d.color, capital: d.capital, grain: r[0], coin: r[1], manpower: r[2], iron: r[3], horse: r[4], prestige: r[5], legit: r[6], minor: true, note: d.note });
    for (const [g, loc, i, c, a] of d.start!.armies) if (own[loc] === d.id) armies.push([d.id, g ?? '', loc, i, c, a]);
  }
  // 开局的亲疏
  const lords = facs.filter((f) => !TRIBE[f.id]);
  for (const d of TRIBE_DEFS) if (d.temper && facs.some((f) => f.id === d.id)) for (const f of lords) if (!opinion.some(([a, b]) => (a === f.id && b === d.id) || (a === d.id && b === f.id))) opinion.push([f.id, d.id, d.temper]);
  return { ...sc, facs, own, armies, opinion };
}
