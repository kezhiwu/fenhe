// 十二个外国的脾性与物产：路有多远，拿什么来换，封什么王号，使者回来说些什么。
// 见闻据《后汉书·西域传》《三国志·乌丸鲜卑东夷传》裴注引《魏略》《梁书·诸夷传》等改写。
import type { Mods } from '../engine/mods';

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
    seen: '渡海千余里，历对马、一支、末卢诸国，方到女王之都。宫室楼观，城栅严设，常有人持兵守卫。女王深居，见者甚少，只有男弟一人出入传话。',
    seek: { label: '求其善织善渔之人', k: 'manpower', v: 2 },
  },
  linyi: {
    mart: { coin: 3, good: '象牙、翡翠、沉香' }, boon: { label: '林邑犀象', mods: { coin: 0.02 } }, wang: '林邑王', lend: true, tribute: 15,
    seen: '出日南，缘海南行，山高林密，瘴气连日不散。其人居处为阁，门户皆北向。国王出则乘象，吹螺击鼓，前后以吉贝为伞。',
    seek: { label: '求驯象一头，与民同观', k: 'order', v: 4 },
  },
  funan: {
    mart: { coin: 5, good: '象牙、沉香、金银器' }, boon: { label: '扶南大舶', mods: { routeC: 0.1 } }, wang: '扶南王', tribute: 25,
    seen: '其国在海大湾中，城邑宫室皆筑木栅，国王与妇人都能乘象。市上金银珠香堆积，大舶长八九丈，头尾似鱼，能载数百人。',
    seek: { label: '求其耐水稻种', k: 'grain', v: 80 },
  },
  shanguo: {
    mart: { coin: 3, good: '珂贝、帛叠、琥珀' }, boon: { label: '幻人乐舞', mods: { order: 1 } }, wang: '掸国王', tribute: 12,
    seen: '出永昌徼外，山深箐密。王设宴于庭，有幻人吐火，自支解，易牛马头，满座惊呼。问其所从来，说是海西人，海西便是大秦。',
    seek: { label: '请其乐工幻人同来', k: 'order', v: 5 },
  },
  wusun: {
    mart: { coin: 1, horse: 1.5, good: '良马、皮毛' }, boon: { label: '乌孙良马', mods: { cav: 0.03 } }, wang: '乌孙王', lend: true, tribute: 12,
    seen: '昆弥居赤谷城，帐幕连野，马以千万计，其人多青眼赤须。闻有汉使，取出当年解忧公主遗下的旧物相示，问起中原近事，叹息良久。',
    seek: { label: '求种马数百匹', k: 'horse', v: 3 },
  },
  dawan: {
    mart: { coin: 2, horse: 1, good: '汗血马、葡萄酒' }, boon: { label: '汗血宝马', mods: { cav: 0.05 } }, wang: '大宛王', lend: true, tribute: 12,
    seen: '城郭屋室七十余处，家家藏葡萄酒，富人藏至万余石，久者数十年不败。王引使者看厩中天马，汗从肩头渗出，殷红如血。',
    seek: { label: '求天马为种', k: 'horse', v: 4 },
  },
  kangju: {
    mart: { coin: 5, horse: 0.4, good: '毛皮、葡萄酒' }, boon: { label: '粟弋胡商', mods: { routeC: 0.1 } }, wang: '康居王', lend: true, tribute: 15,
    seen: '康居王冬居卑阗，夏逐水草。其属粟弋多商贾，驼队相望于道。胡商听说来了汉使，争着来问丝价，一夜之间帐外挤满了人。',
    seek: { label: '引其胡商入市', k: 'coin', v: 60 },
  },
  dingling: {
    mart: { coin: 1.5, horse: 1, good: '貂皮、马匹' }, boon: { label: '丁零高车', mods: { abroad: -0.08 } }, wang: '丁零王', lend: true, tribute: 8,
    seen: '北行至北海之南，其人乘高轮车，逐水草而居。入夜雪光如昼，大人以马酪、貂裘相待，说起匈奴旧事，如数家珍。',
    seek: { label: '求貂裘名马', k: 'horse', v: 2 },
  },
  guishuang: {
    mart: { coin: 6, good: '明珠、珊瑚、火浣布' }, boon: { label: '大月氏译经', mods: { sci: 0.04 } }, wang: '大月氏王', lend: true, tribute: 25,
    seen: '逾葱岭，过悬度，人皆以绳索相引。至其都，土地和平，以金银为钱，文为王面。城中浮屠高数十丈，沙门数千人，日夜译写经文。',
    seek: { label: '延请译经沙门', k: 'sci', v: 40 },
  },
  tianzhu: {
    mart: { coin: 6, good: '胡椒、石蜜、琉璃' }, boon: { label: '浮屠之教', mods: { order: 1, growth: 0.03 } }, wang: '天竺王', tribute: 25,
    seen: '其国临大水，乘象而战；其人却比月氏人柔弱，修浮屠道，不杀伐。国中有医方、历算、咒术诸学，使者得见，不能尽解。',
    seek: { label: '求其医方历算', k: 'sci', v: 40 },
  },
  anxi: {
    mart: { coin: 8, good: '香罽、苏合、宝货' }, boon: { label: '安息宝货', mods: { coin: 0.03 } }, tribute: 30,
    seen: '其国地方数千里，小城数百。以银为钱，文为王面；画革旁行，以为书记。闻使者欲往大秦，都说海水广大，逢善风也要三月乃得度。',
    seek: { label: '求其宝货珍玩', k: 'coin', v: 90 },
  },
  daqin: {
    mart: { coin: 10, good: '琉璃、珊瑚、织成金缕罽' }, boon: { label: '海西奇工', mods: { build: 0.05, prestige: 1 } }, tribute: 40,
    seen: '以石为城郭，列置邮亭，宫室皆以水精为柱。其王无有常人，皆简立贤者，国中有灾异，便另立一个。王问汉地之丝生于何树，使者笑答以蚕，满座不信。',
    seek: { label: '问其琉璃、营造之法', k: 'sci', v: 60 },
  },
};
