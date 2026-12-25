// 十二个外国的脾性与物产：路有多远，拿什么来换，封什么王号，使者回来说些什么。
// 见闻据《后汉书·西域传》《三国志·乌丸鲜卑东夷传》裴注引《魏略》《梁书·诸夷传》等改写。
import type { Mods } from '../engine/mods';
import { VISITS } from './abroad/visits';

export interface Realm {
  mart: { coin: number; horse?: number; iron?: number; good: string }; // 每季互市所得
  boon: { label: string; mods: Mods }; // 互市期间的好处
  wang?: string; // 册封的王号；不写就是自大之国，不受封
  lend?: boolean; // 肯不肯借兵
  tribute: number; // 每年来贡，折钱
  seen: string; // 使者带回的见闻
  seek: { label: string; k: 'horse' | 'coin' | 'sci' | 'manpower' | 'order' | 'grain'; v: number }; // 使者可以求来的东西
}

export const REALM: Record<string, Realm> = {
  wo: {
    mart: { coin: 3, good: '班布、真珠、青玉' }, boon: { label: '倭人操舟', mods: { river: 0.1 } }, wang: '倭王', lend: true, tribute: 15,
    seen: '渡海千余里，历对马、一支、末卢诸国，始至女王之都。宫室楼观，城栅严设，常有人持兵守卫。女王少有见者，唯有男子一人给饮食、传辞出入。',
    seek: { label: '征求善织善渔之人', k: 'manpower', v: 2 },
  },
  linyi: {
    mart: { coin: 3, good: '象牙、翡翠、沉香' }, boon: { label: '林邑犀象', mods: { coin: 0.02 } }, wang: '林邑王', lend: true, tribute: 15,
    seen: '出日南，沿海南行，其地山高林密。居处为阁，门户皆北向。国王出则乘象，吹螺击鼓，以吉贝为伞与幡旗。',
    seek: { label: '征求驯象一头', k: 'order', v: 4 },
  },
  funan: {
    mart: { coin: 5, good: '象牙、沉香、金银器' }, boon: { label: '扶南大舶', mods: { routeC: 0.1 } }, wang: '扶南王', tribute: 25,
    seen: '其国在海大湾中，国王居重阁，以木栅为城。国王出行乘象，妇人亦能乘象。贡赋以金银珠香。所造船长八九丈，头尾似鱼。',
    seek: { label: '征求耐水稻种', k: 'grain', v: 80 },
  },
  shanguo: {
    mart: { coin: 3, good: '珂贝、帛叠、琥珀' }, boon: { label: '幻人乐舞', mods: { order: 1 } }, wang: '掸国王', tribute: 12,
    seen: '出永昌徼外，山深林密。国王设宴，席间有幻人献技，能吐火、自支解、易牛马头。问其来处，自称海西人。海西即大秦。',
    seek: { label: '请其乐工与幻人同行', k: 'order', v: 5 },
  },
  wusun: {
    mart: { coin: 1, horse: 1.5, good: '良马、皮毛' }, boon: { label: '乌孙良马', mods: { cav: 0.03 } }, wang: '乌孙王', lend: true, tribute: 12,
    seen: '昆弥居赤谷城，帐幕连野，蓄马甚多，其人多青眼赤须。昆弥向汉使出示相传为解忧公主所遗之物，并问及中原近况。',
    seek: { label: '征求种马数百匹', k: 'horse', v: 3 },
  },
  dawan: {
    mart: { coin: 2, horse: 1, good: '汗血马、葡萄酒' }, boon: { label: '汗血宝马', mods: { cav: 0.05 } }, wang: '大宛王', lend: true, tribute: 12,
    seen: '有城郭屋室，属邑大小七十余城。以葡萄酿酒，富人藏酒至万余石，久者数十年不败。国王引使者观其善马，马汗如血，号为天马之后。',
    seek: { label: '征求天马为种', k: 'horse', v: 4 },
  },
  kangju: {
    mart: { coin: 5, horse: 0.4, good: '毛皮、葡萄酒' }, boon: { label: '粟弋胡商', mods: { routeC: 0.1 } }, wang: '康居王', lend: true, tribute: 15,
    seen: '康居王冬居卑阗，夏逐水草。其属国粟弋多商贾，往来贩运。使者抵达后，胡商争相询问丝价。',
    seek: { label: '招其胡商入市', k: 'coin', v: 60 },
  },
  dingling: {
    mart: { coin: 1.5, horse: 1, good: '貂皮、马匹' }, boon: { label: '丁零高车', mods: { abroad: -0.08 } }, wang: '丁零王', lend: true, tribute: 8,
    seen: '北行至北海之南，其人乘高轮车，逐水草而居，冬季严寒。大人以马酪与貂裘款待使者，并述匈奴旧事。',
    seek: { label: '征求貂裘名马', k: 'horse', v: 2 },
  },
  guishuang: {
    mart: { coin: 6, good: '明珠、珊瑚、火浣布' }, boon: { label: '大月氏译经', mods: { sci: 0.04 } }, wang: '大月氏王', lend: true, tribute: 25,
    seen: '逾葱岭，过悬度，行人以绳索相引而度。其国土地和平，以金银为钱，钱文为王面。都城有高大浮屠，沙门众多，译写经文。',
    seek: { label: '延请沙门东来译经', k: 'sci', v: 40 },
  },
  tianzhu: {
    mart: { coin: 6, good: '胡椒、石蜜、琉璃' }, boon: { label: '浮屠之教', mods: { order: 1, growth: 0.03 } }, wang: '天竺王', tribute: 25,
    seen: '其国临大水，乘象而战。其人弱于月氏，修浮图道，不杀伐，遂以成俗。国中有医方、历算与咒术诸学，使者多有见闻。',
    seek: { label: '征求医方与历算之书', k: 'sci', v: 40 },
  },
  anxi: {
    mart: { coin: 8, good: '香罽、苏合、宝货' }, boon: { label: '安息宝货', mods: { coin: 0.03 } }, tribute: 30,
    seen: '其国地方数千里，属城数百。以银为钱，钱文为王面；画革旁行，以为书记。使者欲往大秦，船人称海水广大，往来者逢善风三月乃得度。',
    seek: { label: '征求珍宝与奇物', k: 'coin', v: 90 },
  },
  daqin: {
    mart: { coin: 10, good: '琉璃、珊瑚、织成金缕罽' }, boon: { label: '海西奇工', mods: { build: 0.05, prestige: 1 } }, tribute: 40,
    seen: '以石为城郭，列置邮亭，宫室皆以水精为柱。其王无有常人，皆简立贤者，国中有灾异则废而更立。国王问及丝的来历，使者答以蚕所吐，在座者多不信。',
    seek: { label: '询问琉璃与营造之法', k: 'sci', v: 60 },
  },
};

/** 后加的各国，从紧凑写法展开 */
const MORE: Record<string, Realm> = Object.fromEntries(VISITS.trim().split('\n').map((line) => {
  const [id, mart, boon, wang, seek, seen] = line.split('|').map((x) => x.trim());
  const m = /^([\d.]+)(?: h([\d.]+))?(?: i([\d.]+))? (.+)$/.exec(mart)!, w = /^(\S*?)\s*(L )?\s*(\d+)$/.exec(wang)!, [name, mods] = boon.split(':'), [label, k, v] = seek.split(':');
  return [id, {
    mart: { coin: Number(m[1]), ...(m[2] ? { horse: Number(m[2]) } : {}), ...(m[3] ? { iron: Number(m[3]) } : {}), good: m[4] },
    boon: { label: name, mods: Object.fromEntries(mods.split(',').map((x) => x.split('=')).map(([a, b]) => [a, Number(b)])) as Mods },
    wang: w[1] && w[1] !== 'L' ? w[1] : undefined, lend: !!w[2] || w[1] === 'L', tribute: Number(w[3]), seen, seek: { label, k: k as Realm['seek']['k'], v: Number(v) },
  }];
}));
/** 夹在中间的高句丽、龟兹等国，跟汉地诸侯另有一套来往，这里只在远方各国看它们时用 */
const NEAR_REALMS = ['gaogouli', 'fuyu', 'shanshan', 'cheshi', 'yanqi', 'qiuci', 'yutian', 'shule'];
for (const [id, r] of Object.entries(MORE)) if (!NEAR_REALMS.includes(id)) REALM[id] = r;
/** 从海外看汉地：丝国 */
const SERES: Realm = {
  mart: { coin: 8, good: '缯帛、漆器、铁' }, boon: { label: '丝国缯帛', mods: { coin: 0.03, prestige: 0.3 } }, lend: true, tribute: 25,
  seen: '使者远行数万里，始抵汉地。其都城广大，街道平直，夜间有人击柝报时。使者得知丝并非生于树上，而是由蚕吐成。',
  seek: { label: '征求缯帛数百匹', k: 'coin', v: 110 },
};
for (const id of ['rm_sev', 'rm_nig', 'rm_alb']) REALM[id] = REALM.daqin; // 罗马分家以后，各家仍是那些货
export const realmOf = (id: string): Realm => REALM[id] ?? MORE[id] ?? SERES;
