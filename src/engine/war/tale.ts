// 战况：大仗打完，按两边的打法、成败、主将和天时写成一段话。每句都是整句；用哪个写法由地点和季节定，不耗随机数。
import type { BattleReport, GameState } from '../core/types';
import { men } from '../core/units';
import { char, facName } from '../core/util';
import type { Ctx, TacId } from './tactics';

type Say = (a: string, d: string, c: string) => string;
/** 攻方打法：[得手, 不成]；正攻没有成败，按仗打赢没有来分 */
const ATT: Record<string, [Say[], Say[]]> = {
  zheng: [
    [(a, _d, c) => `${a}在${c}城外列阵，前军三度进攻，阵形始终保持完整。`, (a) => `${a}架设云梯强攻，各部轮番登城，自清晨持续至日落。`],
    [() => `前军三次以冲车攻城，均被击退。`, (a) => `两军自清晨交战至黄昏，${a}的中军首先动摇。`],
  ],
  ye: [
    [(a) => `${a}选派精锐于三更时分秘密接近，制服更夫后放火，守军营中陷入混乱，人马自相践踏。`, (a, _d, c) => `${a}乘无月之夜率轻骑绕至${c}城后发起攻击，守军未及披甲。`],
    [(a) => `${a}夜间接近营栅，守军已有防备，以弓弩齐射将其击退。`, (_a, _d, c) => `夜袭部队途中迷路，抵达${c}时天已微明，行动暴露。`],
  ],
  duan: [
    [(a) => `${a}派轻骑由小路迂回，焚毁城外存粮，守军当夜开始宰杀战马充食。`, (_a, _d, c) => `粮队在山口遭到截击，${c}守军等候三日，补给仍未抵达。`],
    [() => `截粮部队在途中遭遇敌军接应的主力，损失战马数十匹后撤回。`, (_a, d) => `${d}已提前将粮草运入城中，截粮部队仅焚毁少量草料。`],
  ],
  you: [
    [(a, d) => `${a}佯称粮尽，拔营撤退，沿途丢弃旗鼓。${d}出城追击，中途遭到反攻。`, (a, d) => `${a}连续三日仅派老弱士兵到城下挑战，${d}于第四日出城迎战，落入圈套。`],
    [(a, _d, c) => `${a}后撤三十里诱敌，${c}守军始终闭门不出。`, () => `诈败引发前军混乱，波及后军，整顿多时方才恢复秩序。`],
  ],
  huo: [
    [(a) => `${a}乘风势以芦苇纵火，火势迅速蔓延，城外连营尽毁。`, () => `入夜后火箭齐发，营栅、草垛与营帐相继起火。`],
    [(a) => `点火后风向突变，浓烟倒灌本阵，${a}被迫下令后撤。`, () => `纵火当日降雨，柴草受潮，未能引燃。`],
  ],
  shui: [
    [(a, _d, c) => `${a}征发民夫决堤，引水灌入${c}，一夜之间城内积水，居民登上屋顶避水。`, (_a, _d, c) => `攻军筑坝蓄水十日后放水，${c}城墙一角被浸塌，守军以门板代舟往来。`],
    [() => `决堤尚未完成，上游水势已退，流抵城下之水仅没过脚背。`, (_a, d) => `${d}夜间派人堵塞决口，并缴获一船锹镐。`],
  ],
  xin: [
    [(a, _d, c) => `${a}释放俘虏，每人发给三升米。数日之后，${c}守军士气明显下降。`, () => `攻军在城下传唱本地乡歌，守军思乡，陆续有人缒城出降。`],
    [(_a, d) => `${d}将射入城中的劝降书当众宣读后焚毁，守军斗志不减。`, () => `使者在城下劝降一日，守军未作回应。`],
  ],
};
/** 守方打法：[得手（或必成）, 不成] */
const DEF: Record<string, [Say[], Say[]]> = {
  jian: [[(_a, d) => `${d}深沟高垒，不理会城下挑战，持续增筑城防。`, (_a, d) => `${d}与士卒同在城上食宿，夜间亲自巡视。`], []],
  ying: [
    [(a, d) => `${d}乘敌军立足未稳，开城突击${a}的中军，往返冲杀两次。`, (_a, d) => `${d}率先出城突击，攻军未料到守军会主动出战。`],
    [(_a, d) => `${d}出城追击过远，归路被敌军切断。`, (_a, d) => `${d}在野外苦战半日，伤亡甚重，退回城中。`],
  ],
  fu: [
    [(_a, d, c) => `${d}在${c}城外山谷设伏，待敌前军过半后发动攻击。`, (a) => `${a}的前锋行至林间遭到伏击，未及列阵。`],
    [(a) => `${a}在谷口止步，以弓弩试探，伏兵被迫提前现身。`, () => `伏兵守候一昼夜，敌军改由他路行进。`],
  ],
  jie: [
    [(a, d) => `${d}于四更派五百人缒城而下，突袭${a}的中军大帐，敌营陷入混乱，自相攻杀。`, (_a, d) => `${d}率百余骑夜袭敌营，天明前全数返回。`],
    [(a) => `劫营部队发现敌营为空帐，随即遭到${a}伏击。`, (_a, d) => `缒城绳索断裂，惊动敌军哨兵，${d}派出的部队遭到围攻。`],
  ],
  qing: [[(a, _d, c) => `${c}城外三十里内水井填塞，庄稼收割，房屋拆除，${a}的部队难以就地补给。`, (_a, d) => `${d}将城外居民迁入城中，无法运走的物资全部焚毁。`], []],
  kong: [
    [(a, d, c) => `${a}兵临城下，见${c}四门大开，老兵数人清扫街道，${d}在城楼上抚琴。${a}疑有伏兵，下令退兵。`, (a, d) => `${d}偃旗息鼓，大开营门。${a}疑有埋伏，引兵撤退。`],
    [(a) => `${a}判断城中兵力空虚，识破空城之计，下令进攻。`, (a, d) => `${a}未受空城之计迷惑，挥军直入，${d}弃城楼撤退。`],
  ],
};

export function tell(st: GameState, x: Ctx, b: BattleReport): string[] {
  const T = b.tac!, c = x.c.name, A = x.A.gen?.name ?? '军司马', D = x.D.gen?.name ?? '守将';
  const h = [...(x.c.id + st.turn)].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 7);
  let i = 0;
  const pick = (L: Say[]) => (L.length ? L[(h >>> (3 * i++)) % L.length](A, D, c) : '');
  const n = men(x.A.n), m = men(x.D.n), out: string[] = [];
  const v = (h >>> 9) % 2;
  if (x.siege > 0.05) out.push(v ? `${A}率${n}人继续围攻${c}，壕沟逐日向前推进。` : `${c}被围已久，${A}所部尚有${n}人，双方再度交战。`);
  else if (x.season === 0) out.push(v ? `春季水涨，${A}率${n}人进抵${c}。` : `春耕时节，${A}率${n}人进攻${c}，城外农民撤入城中。`);
  else if (x.season === 1) out.push(v ? `入夏后降雨不断，${A}率${n}人沿泥泞道路进抵${c}。` : `时值盛夏，${A}率${n}人于傍晚抵达${c}城下。`);
  else if (x.season === 2) out.push(v ? `秋粮入仓之后，${A}率${n}人进攻${c}。` : `秋季，${c}守军发现敌踪时，${A}所部${n}人距城已不足十里。`);
  else if (x.c.lat < 30.5) out.push(v ? `南方冬季湿冷，${A}率${n}人在${c}城外扎营，薪柴短缺。` : `冬雨持续半月，${A}率${n}人抵达${c}时，兵甲多已受潮生锈。`);
  else out.push(v ? `时值严冬，${A}率${n}人在${c}城外扎营，冻土难掘，工事进展缓慢。` : `大雪之后，${A}率${n}人进抵${c}，在城外设立营寨。`);
  out.push(x.D.field >= 1 && x.D.gen ? `城中${D}有${m}人。` : x.D.field >= 1 ? `城中守军${m}人，无将领统率。` : x.D.gen ? `城中仅有守备${m}人，由${D}指挥。` : `城中仅有守备${m}人。`);
  const mineAtt = b.att.fac === st.player, foe = mineAtt ? D : A;
  if (T.why === 'seen') out.push(h % 2 ? `${foe}预料到对方的部署，事先作了准备。` : `${foe}发现敌营炊烟减少，判断对方另有部署。`);
  const att = (T.att as TacId) === 'zheng' ? pick(ATT.zheng[b.d > 0 ? 0 : 1]) : T.okA === null ? '' : pick(ATT[T.att][T.okA ? 0 : 1]);
  const def = T.def === 'fu' && T.okD && x.cross ? `${D}在渡口两岸设伏，待${A}的前军半渡时发动攻击。` : pick(DEF[T.def][T.okD === false ? 1 : 0]);
  // 守方先动的（设伏、清野、空城）写在前面
  if (T.def === 'kong' && T.okD) out.push(def);
  else out.push(...(['fu', 'qing', 'kong', 'jian'].includes(T.def) ? [def, att] : [att, def]).filter(Boolean));
  if (T.duel) { const w = char(st, T.duel.win)?.name ?? '', l = char(st, T.duel.lose)?.name ?? ''; out.push(h % 2 ? `交战中，${w}斩杀${l}。` : `${w}认出${l}的旗号，突入阵中将其斩杀。`); }
  if (T.def === 'kong' && T.okD) { out.push(`${D}事后说明，敌将用兵谨慎，见城门不设防，必疑有伏。`); return out; }
  // 计成而仗没打赢，或计不成而仗打赢了，补一句交代
  if (T.okA === false && b.d >= 0.06) out.push(h % 3 === 0 && x.A.n > x.D.n * 1.2 ? '计策未能奏效，攻军仍凭兵力优势逐步推进。' : h % 3 === 1 ? `${A}转为正面强攻。` : `${A}亲临城下督战，后退者处斩。`);
  else if (T.okA && b.d <= 0) out.push(h % 2 ? '后军未能及时跟进，战果未能扩大。' : `计策奏效，但${D}所部防守顽强，城池未能攻克。`);
  if (b.captured) out.push(h % 3 ? `日落时城门开启，${A}率军入城，下令不得侵扰居民。` : `${c}失守，由${facName(st, b.att.fac)}接管。`);
  else if (T.def === 'ying' && T.okD && b.d <= 0) out.push(`攻军营垒被击破，${c}解围。`);
  else if (Math.abs(b.d) < 0.06) out.push('双方均未取得优势，各自收兵。');
  else if (b.d > 0) out.push(b.p >= 0.6 ? `外城失守，守军退入内城。${c}可能在下一季内失陷。` : `守军退回城内，${A}将围城营垒向前推进一里。`);
  else out.push(b.d > -0.3 ? `${A}进攻受阻，收兵。` : `${A}兵败撤退，遗弃大量旗鼓辎重。`);
  out.push(`此战攻军损失${men(T.lossA)}人，守军损失${men(T.lossD)}人。`);
  return out;
}
/** 从 f 这一方看，这一仗算什么 */
export function outcome(b: BattleReport, f: string): { t: string; good: boolean } {
  const att = b.att.fac === f, d = att ? b.d : -b.d;
  if (b.captured) return att ? { t: '攻克', good: true } : { t: '失守', good: false };
  if (b.tac?.def === 'kong' && b.tac.okD) return att ? { t: '退兵', good: false } : { t: '退敌', good: true };
  if (Math.abs(d) < 0.06) return { t: '相持', good: !att };
  return d > 0.3 ? { t: '大捷', good: true } : d > 0 ? { t: '小胜', good: true } : d > -0.3 ? { t: '失利', good: false } : { t: '大败', good: false };
}
