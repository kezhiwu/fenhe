// 世家豪族与政令的静态数据（不依赖其他引擎模块，避免循环引用）
import type { Mods } from './mods';

export type EstId = 'shizu' | 'haoqiang' | 'jiangmen' | 'waiqi' | 'daomen';
export const EST_IDS: EstId[] = ['shizu', 'haoqiang', 'jiangmen', 'waiqi', 'daomen'];
export type Tier = 'loyal' | 'calm' | 'angry' | 'rebel';
export const TIER_NAME: Record<Tier, string> = { loyal: '拥戴', calm: '安分', angry: '不满', rebel: '怨望' };
export const tierOf = (app: number): Tier => (app >= 30 ? 'loyal' : app > -30 ? 'calm' : app > -60 ? 'angry' : 'rebel');

export interface EstDef {
  id: EstId;
  name: string;
  icon: string;
  note: string;
  /** 拥戴时的加成（按影响力缩放） */
  boon: Mods;
  /** 不满时的减益（怨望时再 ×1.5） */
  bane: Mods;
  ask: { name: string; text: string };
  crisis: { title: string; text: string; refuse: string };
  /** 赏赐用粮还是用钱 */
  giftRes: 'coin' | 'grain';
  giftName: string;
}

export const EST: Record<EstId, EstDef> = {
  shizu: {
    id: 'shizu', name: '士族', icon: 'academy', note: '累世经学、门生故吏遍天下的名门。看重名分、选官和学宫。',
    boon: { sci: 0.1, order: 2, charCost: -0.15 }, bane: { sci: -0.12, legit: -0.1, order: -2 },
    ask: { name: '举荐贤才', text: '学 +4 季所得；境内若有在野名士，随之出仕' },
    crisis: { title: '清议沸腾', text: '名士纷纷上书非议，太学生聚众，指斥我为不仁不义之主。', refuse: '两名士族人物挂冠而去，学 −30%，大义 −5' },
    giftRes: 'coin', giftName: '礼聘名士',
  },
  haoqiang: {
    id: 'haoqiang', name: '豪强', icon: 'pop', note: '田连阡陌、宗族部曲成群的地方大姓。看重田制赋役，掌握钱粮兵源。',
    boon: { grain: 0.08, man: 0.1, coin: 0.05 }, bane: { coin: -0.12, grain: -0.08, order: -3 },
    ask: { name: '劝输钱粮', text: '钱、粮各得 3 季的赋入' },
    crisis: { title: '宗贼据坞', text: '各大姓闭门据守坞堡，聚集宗族宾客，拒绝交租纳税。', refuse: '一处民心最低的郡县据坞自立，脱离治下' },
    giftRes: 'coin', giftName: '宽假租调',
  },
  jiangmen: {
    id: 'jiangmen', name: '将门', icon: 'swords', note: '世代领兵的武人。看重战事和兵制，影响士气与征兵。',
    boon: { moraleRegen: 2, recruit: -0.1, att: 0.04 }, bane: { moraleRegen: -2, upkeep: 0.12, att: -0.04 },
    ask: { name: '征召部曲', text: '诸将献出私兵，在治所立得一支步军（不耗兵源）' },
    crisis: { title: '诸将逼宫', text: '诸将以赏罚不公为名，拥兵不进，口出怨言。', refuse: '忠诚最低的一名将领带兵出走；全军士气 −15' },
    giftRes: 'coin', giftName: '犒赏三军',
  },
  waiqi: {
    id: 'waiqi', name: '宗亲外戚', icon: 'legit', note: '主公的骨肉、姻亲和同族。看重爵位与储位，关乎大义与人心。',
    boon: { legit: 0.12, loyalty: 3, prestige: 0.1 }, bane: { legit: -0.15, loyalty: -4 },
    ask: { name: '宗亲辅政', text: '大义 +8，名望 +10' },
    crisis: { title: '萧墙之祸', text: '宗室与外戚结党争权，宫中流言四起。', refuse: '大义 −10，名望 −15，宗亲忠诚 −20' },
    giftRes: 'coin', giftName: '封赏宗亲',
  },
  daomen: {
    id: 'daomen', name: '道门', icon: 'taiji', note: '太平道、五斗米道和各地祠祀方士。饥荒乱世时信众最多，关乎民心兵源。',
    boon: { order: 3, growth: 0.1 }, bane: { order: -4, man: -0.1 },
    ask: { name: '祈禳安民', text: '各郡民心 +8' },
    crisis: { title: '妖道惑众', text: '祭酒、方士聚众称神，饥民争相归附。', refuse: '一处民心最低的郡县起事自立，邻近郡县民心 −15，兵源 −20%' },
    giftRes: 'grain', giftName: '设醮施粥',
  },
};

export type PolCat = 'land' | 'office' | 'tax' | 'army' | 'faith';
export const POL_CATS: { id: PolCat; name: string }[] = [
  { id: 'land', name: '田制' }, { id: 'office', name: '选官' }, { id: 'tax', name: '财赋' }, { id: 'army', name: '兵制' }, { id: 'faith', name: '教化' },
];
export interface PolDef {
  id: string;
  cat: PolCat;
  name: string;
  note: string;
  year?: number; // 最早可行的年份
  mods: Mods;
  likes: Partial<Record<EstId, number>>; // 各集团好感
  clout?: Partial<Record<EstId, number>>; // 各集团影响力倍数
  ai: number; // 电脑眼中的本身价值
}

export const POLICIES: PolDef[] = [
  // 田制
  { id: 'mingtian', cat: 'land', name: '名田自占', note: '汉家旧例，任民占田，豪强兼并不禁', mods: {}, likes: { haoqiang: 10, shizu: 3 }, ai: 0 },
  { id: 'tuntian', cat: 'land', name: '屯田制', year: 194, note: '募流民屯垦官田，官给牛种，分成收租', mods: { grain: 0.12, colonyF: 1 }, likes: { haoqiang: -10, jiangmen: 5, daomen: 5 }, clout: { haoqiang: 0.85 }, ai: 8 },
  { id: 'dutian', cat: 'land', name: '度田清丈', note: '核实田亩户口，括出豪强隐匿的田客', mods: { coin: 0.08, grain: 0.06, man: 0.08 }, likes: { haoqiang: -25, shizu: -5 }, clout: { haoqiang: 0.7 }, ai: 5 },
  // 选官
  { id: 'chaju', cat: 'office', name: '察举孝廉', note: '郡国按户口岁举孝廉，名门子弟易得', mods: {}, likes: { shizu: 8, haoqiang: 3 }, ai: 0 },
  { id: 'weicai', cat: 'office', name: '唯才是举', year: 205, note: '不问出身品行，有治国用兵之术即用', mods: { charCost: -0.3, sci: 0.05 }, likes: { shizu: -15, jiangmen: 8, haoqiang: 5 }, clout: { shizu: 0.85 }, ai: 6 },
  { id: 'jiupin', cat: 'office', name: '九品官人', year: 218, note: '州郡设中正，以家世才德评定九品授官', mods: { order: 3, legit: 0.15, charCost: 0.15 }, likes: { shizu: 25, haoqiang: -8, jiangmen: -5 }, clout: { shizu: 1.3 }, ai: 6 },
  // 财赋
  { id: 'jiufa', cat: 'tax', name: '汉家旧制', note: '田租三十税一，另有算赋口钱、更赋', mods: {}, likes: {}, ai: 0 },
  { id: 'qingyao', cat: 'tax', name: '轻徭薄赋', note: '减免租赋徭役，与民休息', mods: { coin: -0.1, growth: 0.15, order: 4 }, likes: { haoqiang: 8, daomen: 10, jiangmen: -5 }, ai: 3 },
  { id: 'yantie', cat: 'tax', name: '盐铁官营', note: '盐铁收归官府专卖，夺豪商之利', mods: { coin: 0.15, tradeC: 1, iron: 1 }, likes: { haoqiang: -20, shizu: -5 }, ai: 7 },
  { id: 'hudiao', cat: 'tax', name: '户调之制', year: 200, note: '田租亩四升，户出绢二匹绵二斤，余皆不得擅兴', mods: { coin: 0.06, grain: 0.05, order: 2 }, likes: { haoqiang: -8, shizu: 3 }, ai: 6 },
  // 兵制
  { id: 'mubing', cat: 'army', name: '募兵', note: '临战募兵，事毕遣散', mods: {}, likes: {}, ai: 0 },
  { id: 'shibing', cat: 'army', name: '世兵制', year: 200, note: '士家世代为兵，别立户籍', mods: { man: 0.15, recruit: -0.1, upkeep: -0.1, growth: -0.05 }, likes: { jiangmen: 15, haoqiang: -5, daomen: -5 }, clout: { jiangmen: 1.3 }, ai: 6 },
  { id: 'buqu', cat: 'army', name: '部曲私兵', note: '许诸将、大姓自领部曲，世袭领兵', mods: { forceLimit: 0.15, garrison: 0.2, loyalty: -3 }, likes: { haoqiang: 15, jiangmen: 8, shizu: -5 }, clout: { haoqiang: 1.25, jiangmen: 1.1 }, ai: 5 },
  // 教化
  { id: 'zunru', cat: 'faith', name: '尊崇儒学', note: '立五经博士，以经术取士', mods: {}, likes: { shizu: 5, daomen: -5 }, ai: 0 },
  { id: 'rongdao', cat: 'faith', name: '宽容道门', note: '许设义舍、祭酒治民，借道门安抚流民', mods: { order: 3, man: 0.05 }, likes: { daomen: 25, shizu: -10 }, clout: { daomen: 1.8 }, ai: 2 },
  { id: 'jinsi', cat: 'faith', name: '禁绝淫祀', note: '毁坏祠屋，禁止官吏百姓祭祀鬼神', mods: { legit: 0.1, prestige: 0.1, order: -2 }, likes: { daomen: -30, shizu: 10 }, clout: { daomen: 0.4 }, ai: 2 },
];
export const POLICY: Record<string, PolDef> = Object.fromEntries(POLICIES.map((p) => [p.id, p]));
export const DEFAULT_POLICY: Record<PolCat, string> = { land: 'mingtian', office: 'chaju', tax: 'jiufa', army: 'mubing', faith: 'zunru' };
export const POL_RAMP = 4; // 新政推行几季见全效
export const POL_COOLDOWN = 12; // 同一类政令改了以后几季内不能再改

/** 出身明确的人物（其余按属性推断；主公同姓、骨肉、姻亲、义子算宗亲外戚） */
export const ORIGIN: Record<string, EstId> = {};
const put = (g: EstId, ids: string) => { for (const id of ids.split(' ')) ORIGIN[id] = g; };
put('shizu', 'xunyu xunyou xunchen chenqun zhongyao simayi simalang simashi simazhao simayan cuiyan huaxin wanglang kongrong yuanshao yuanshu yuantan yuanshang yuanxi yangbiao caiyong xinping xinpi chendeng chengui zhugeliang zhugejin zhugeke zhugezhan zhugedan luxun lukang zhangzhao zhanghong yufan pangtong maliang fazheng huangquan zhangsong kuaiyue kuailiang liuye jiangji chentai zhonghui duyu yanghu jiachong wangcan yiji jiangwan feiyi dongyun buzhi zhuhuan guanqiujian tianfeng jushou shenpei luzhi wangyun hanfu kongzhou zhangmiao zhangchao qiaomao yuanyi zanghong chengong maojie xushu guoyuan duji hansong zhaowei yanpu liuyu liudai liuyao liubiao liuyan taoqian xizhicai zaozhi chenlin');
put('haoqiang', 'caocao xuchu lidian zangba sunguan changxi wudun yinli ganning lusu mizhu mifang caimao quancong zhangyan sunqing suigu guotai tianyu yanrou xianyufu xianyuyin tianchou mengda pangxi zhubao yongkai gaoding liyan wuyi handang jiangqin weizi baoxin');
put('jiangmen', 'sunjian sunce huangfusong zhujun dongzhuo lijue guosi zhangjiz fanchou niufu huaxiong xurong huzhen duanwei mateng machao madai hansui yangfeng hanxian dingyuan lvbu gaoshun zhangliao zhanghe dianwei');
put('daomen', 'zhangjiao zhangbao zhangliang zhanglu zhangwei zhangxiuz bocai zhangmancheng zhaohong hanzhong sunzhong pengtuo buji chengyuanzhi dengmao guanhai peiyuanshao zhoucang heyi huangshao heman liupi gongdu zerong yangang yangren');
/** 外姓而算主公宗亲的：夏侯氏之于曹氏 */
export const CLAN_ALIAS: Record<string, string[]> = { 曹: ['夏侯'], 夏侯: ['曹'] };
/** 复姓 */
export const DOUBLE_SURNAMES = ['夏侯', '诸葛', '司马', '公孙', '太史', '淳于', '皇甫', '毌丘', '鲜于', '北宫', '成公', '东方', '欧阳', '上官', '令狐', '尉迟', '呼厨', '轲比'];
export const surnameOf = (name: string) => DOUBLE_SURNAMES.find((s) => name.startsWith(s)) ?? name[0];
