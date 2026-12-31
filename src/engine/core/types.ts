// 《分合》的状态类型。存档就是 GameState 的 JSON。
import type { House } from '../../data/houses';
import type { EstId, PolCat } from './estdata';
import type { GoodId } from './tradedata';
import type { Annal, HistRow, Mark } from '../world/annals';
import type { Buff } from '../world/mods';
import type { Cand } from '../people/home';
import type { TacId } from '../war/tactics';
import type { TreeState } from '../tree/model';

export type FacId = string;
export type Terrain = 'plain' | 'river' | 'hills' | 'mountain' | 'forest' | 'marsh' | 'coast' | 'steppe' | 'desert';
export type ImpId = 'farm' | 'pasture' | 'mine' | 'lumber' | 'fishery' | 'town' | 'colony';
export type BldId = 'walls' | 'academy' | 'barracks' | 'market' | 'granary' | 'office';
export type UnitType = 'inf' | 'cav' | 'arc';
export type ResId = 'grain' | 'coin' | 'manpower' | 'iron' | 'horse' | 'sci' | 'prestige' | 'legit';
export type SchemeId = 'jieliang' | 'lijian' | 'liuyan' | 'zhaoxiang' | 'jianmeng';

export interface Tile { t: Terrain; imp?: ImpId; lvl: number }
export type BuildTarget = { kind: 'imp'; tile: number; imp: ImpId } | { kind: 'bld'; b: BldId } | { kind: 'wonder'; w: string };
/** 一样落成的营建。gain 是每季净多的产出，tier 是城因此升到的等第 */
export interface Built { county: string; name: string; lvl?: number; tile?: number; gain?: Partial<Record<'F' | 'P' | 'C' | 'S' | 'iron' | 'horse' | 'man', number>>; tier?: number }
interface QueueItem { target: BuildTarget; cost: number; done: number }

type SiteKind = 'seat' | 'xian' | 'pass' | 'fort' | 'tribe';
export interface County {
  id: string;
  name: string;
  jun: string; // 所属的郡（郡治的 id）
  junName: string;
  kind: SiteKind; // 郡治、县城、关隘、营垒、部族
  zhou: string;
  seat: string;
  note?: string;
  lon: number;
  lat: number;
  readonly owner: FacId; // 'none' 表示无主。改归属只走 land.ts 的 setOwner
  core: FacId; // 开局归属，用来算“故地”
  pop: number;
  growth: number;
  housing: number; // 人口上限（不含粮仓等加成）
  order: number; // 民心 0–100
  tiles: Tile[]; // 0 号是郡城
  blds: Partial<Record<BldId, number>>;
  queue: QueueItem[];
  governor?: string;
  captured?: number; // 最近易手的回合
  held?: Held; // 占据之地：和约没定以前，名分上还是原主的（world/hold.ts）
  reg?: FacId; // 在哪一家名下编过户。编过户的、本是故土的，照常纳赋征兵
  tame?: number; // 编户办到几成，0–1
  riot?: number; // 民变之势，0–100
  siege?: { by: FacId; p: number }; // 被围攻的进度，到 1 城破
  raided?: number; // 粮道被劫，到该回合前不通粮
  terrain: Terrain; // 主要地形，决定阵地宽度
  rec?: number; // 本季已征兵营数
  relief?: number; // 上次赈济的回合
  settled?: number; // 上次募民的回合
  good?: GoodId; // 特产
  wonders?: Record<string, number>; // 奇观、古迹及其等级
  tend?: 'even' | 'grain' | 'coin' | 'war' | 'learn'; // 营建托付给太守，偏重哪一样
}

/** 占据：of 原主；cap 本是它的治所；up 它自己又是从谁手里占来的 */
export interface Held { of: FacId; cap?: boolean; up?: FacId }

type Order = { k: 'hold' } | { k: 'move'; to: string } | { k: 'attack'; to: string };
export interface Template { id: string; name: string; inf: number; cav: number; arc: number }
/** 在路上（日历制）：从 from 往 to，走了 p 天，全程 need 天；t0 是哪一天启程的 */
interface Leg { from: string; to: string; p: number; need: number; t0: number; said?: boolean } // said：动身时已向玩家报过信
export interface Army {
  readonly id: string;
  readonly fac: FacId; // 改归属、换地方只走 armies.ts 的 giveArmy、moveArmy
  gen?: string;
  supply?: number; // 上季补给满足率（1 为足）
  inf: number;
  cav: number;
  arc: number;
  morale: number;
  readonly loc: string;
  order: Order;
  dest?: string; // 远行的去处，每季自己走一程
  halt?: 'weak' | 'tired' | 'hungry'; // 途中停下的缘由
  aux?: { of: FacId; until: number }; // 借来的番兵：哪一族的、到哪一季为止
  leg?: Leg; // 日历制：正走在哪段路上
  corps?: { id: string; n: number }[]; // 编在军中的精兵：哪一支、几营（算在步骑弓的营数里）
}

export interface Faction {
  id: FacId;
  name: string; // 显示名：国号、史书固定叫法或“主公＋军”（names.ts）
  fixed?: string; // 史书固定叫法（汉廷、黄巾、南匈奴……），不随主公改
  ruler: string;
  color: string;
  capital: string;
  minor?: boolean;
  alive: boolean;
  grain: number;
  coin: number;
  manpower: number;
  iron: number;
  horse: number;
  sci: number; // 当前研究已积累的学
  prestige: number;
  legit: number;
  exhaustion: number; // 厌战
  research: string | null;
  techs: string[];
  boosts: string[];
  groups: string[]; // 理念槽里选定的理念组，按槽位顺序
  ideas: Record<string, number>; // 每个理念组已学几条
  buffs: Buff[]; // 任务书等给的增益（限时或永久）
  missions: string[]; // 旧任务书里做过的（开局以前的、旧存档的），起步时折算进任务树
  tree?: TreeState; // 任务树推行到哪里（tree/run.ts）；上面两样只给旧存档留着
  templates: Template[]; // 征兵编制
  muster?: string; // 默认集结地
  claims: string[]; // 宣称的郡（郡治 id），据此宣战不耗大义
  advisor?: string; // 军师
  steward?: string; // 长史
  offices?: Record<string, string>; // 各国自己的官职：哪一职、谁在任
  startCounties: number;
  birth?: number; // 立国时连同附庸就占着自己那片天下的几成；够大的才记（见 world/wary.ts）
  caps: number; // 累计攻下的郡
  wins: number; // 累计胜仗
  scheme?: { id: SchemeId; target: string } | null; // 本季要施行的计策
  mods?: { id: string; label: string; turns: number }[]; // 临时效果
  rank: number; // 0 州牧/将军，1 公，2 王，3 帝
  title?: string; // 国号
  heir?: string; // 指定的继承人
  overlord?: FacId; // 依附于谁
  vassalSince?: number;
  peace?: number; // 连续太平的季数（AI 用）
  idle?: number; // 有仗可打却按兵不动的季数（电脑用）
  strain?: number; // 内忧，0–100：每季由 realm/strain.ts 往该有的数走
  wary?: Record<FacId, number>; // 戒心：谁对我存了戒心、有多重（0–100）。只由 world/wary.ts 增减
  feast?: number; // 上次宴饮群臣的回合
  revenge?: FacId; // 誓报血仇的对象
  court?: boolean; // 汉室朝廷：只讨叛逆、不吞并附庸
  rebel?: boolean; // 叛军：不议和
  woo?: string; // 本季遣使招抚的地点（季末揭晓）
  guest?: Guest; // 客居别家：寄人篱下时的处境
  trips?: Trip[]; // 出使外国、还在路上的使团
  adrift?: number; // 失了最后一城、带兵漂泊的起始回合
  estates?: Partial<Record<EstId, EstState>>; // 世家豪族：好感与影响力
  policies?: Partial<Record<PolCat, { id: string; at: number }>>; // 现行政令与推行的回合
  calm?: number; // 连续无战事的季数
  income?: { coin: number; grain: number; sci: number };
  settle?: 0 | 1 | 2; // 编户之策：缓办、照办、急办；不写就是照办
  work?: { id: string; coin: number; grain: number; turns: number; done: number; pace: 1 | 2 }; // 正在兴办的国之大役
  works?: string[]; // 办成的大役
  grade?: Record<string, number>; // 办成以后又往下修的：修到第几期
  summon?: { to: FacId; bribe: boolean }; // 本季遣使招降谁（季末揭晓）
  routes?: Route[]; // 商路 // 上季各郡赋入（不计开支），按它定赏赐、政令的花费
  deeds?: { open?: Deed; dark?: Deed }; // 主公正在办的私事
  suits?: Suit[]; // 正在说的媒
  spurn?: Record<string, number>; // 说媒被拒：人选 → 到哪一季才好再提
  campaign?: Campaign; // 正在倾国出征
  camped?: number; // 上次倾国出征收兵的回合
  house?: House; // 从别国分出来的：国名、本土（读档时据此登记）
  ring?: Record<FacId, Ring>; // 细作：在各国经营的眼线（realm/spy.ts）
  guard?: string; // 在国中专司缉捕细作的人
  forged?: Record<string, number>; // 造作的名目：哪一郡、到哪一季失效
  framed?: number; // 上次有人伪造它将要用兵的边报，在哪一季
  rivals?: Rival[]; // 认定的宿敌（realm/rival.ts）
  vigor?: number; // 声势，0–100：压过宿敌得来，平日慢慢淡去
  bond?: Bond; // 身为附庸，与宗主之间的约（world/liege.ts、realm/liege.ts）
  broke?: { of: FacId; at: number }; // 背弃了哪家宗主、在哪一季
}

/** 附庸的贡赋：藩屏免贡，减免，加征；不写就是常例 */
export type Tax = 'shield' | 'light' | 'fair' | 'heavy';
/** 附庸与宗主之间的约。of 奉谁为宗主：换了宗主，旧约作废 */
export interface Bond {
  of: FacId;
  tax?: Tax; taxAt?: number; // 贡赋，哪一季定的
  tilt?: number; soothed?: number; lured?: number; // 一时之感添减的离心；上次抚慰、上次被人策动的季
  merge?: number; // 归并办到了几成，0–100；没有就是没在办
  fief?: number; // 本国所封的，在哪一季
  back?: { f: FacId; at: number; seen?: true }; // 谁暗许了外援；宗主知不知道
  brew?: number; // 对玩家：哪一季起显出反状
}

/** 在一国经营的眼线：n 深浅（0–100）；by 主持的人，没有就慢慢散去；at 哪一季起；cold 事泄之后到哪一季才接着长 */
export interface Ring { n: number; by?: string; at: number; cold?: number }
/** 宿敌：at 哪一季认定；hit 上次向它开战的季 */
export interface Rival { f: FacId; at: number; hit?: number }

/** 倾国出征：把府库和兵源押上去，几路大军同打一家，到期见分晓 */
export interface Campaign { foe: FacId; name: string; goals: string[]; own: number; since: number; until: number; camps: number }

/** 使团：往返都要时日。b 是途中遭际添减的胜算 */
export interface Trip { to: FacId; ch?: string; at: number; until: number; path: string[]; b?: number; met?: boolean }

/** 客军：投奔某家，借城屯驻，替他办差 */
interface Guest { host: FacId; since: number; site?: string; trust: number; done: number; next: number }

/** 天下事：与玩家不相干的大事，当天报一声，进季报，不弹卡片。h 标题 b 原委 p 画像 e 后果 l 流水里的同一句 d 哪一天 */
export interface News { t: number; h: string; b: string; p?: string; e?: string[]; l?: string[]; d?: number }

/** 商路：从本方有市坊的郡县通往本国或友邦的郡县 */
export interface Route { from: string; to: string; since: number }

/** 一个集团在某势力中的状态 */
interface EstState {
  app: number; // 好感 −100…100
  sh: number; // 影响力占比 0…1
  gift?: number; // 上次赏赐的回合
  ask?: number; // 上次借重的回合
  curb?: number; // 受抑到哪一回合
  crisis?: number; // 上次闹事的回合
}

export interface Rel {
  war: boolean;
  ally: boolean;
  truce: number; // 停战剩余回合
  opinion: number; // −100 到 100，双向共用
  score: number; // 战功：野战、攻守的输赢，正数对键里排在前面的一方有利。战争分另加占据和目标两笔，查问用 util.ts 的 scoreOf
  aim?: Aim; // 这一仗的战争目标
  lead?: string; // 应别人之约参战的，记着主战的是哪两家（rk 的键）
  since?: number; // 开战回合
  kin?: boolean; // 两家联姻
  hostage?: { by: FacId; ch: string; until: number }; // 质子：by 手里扣着对方的人，对方不能向 by 宣战
  mart?: number; // 诸侯与部族互市：开市的季数
  envoy?: number; // 与远方外国通使：使者到达的回合
  bare?: FacId; // 这一仗是谁师出无名挑起的
  gift?: number; // 上次赠礼的回合
}

/** 战争目标：by 谁定的；cb 出兵的名目，没有就是师出无名；k 取一郡、取其治所、胜其军；at 哪一郡、哪座治所；ids 指的是哪几处；p 据有目标攒下的战争分，从 by 的角度 */
export interface Aim { by: FacId; cb?: string; k: 'jun' | 'cap' | 'win'; at?: string; ids: string[]; p: number }

/** 包围网：几家共防一家 */
export interface Net {
  on: FacId; // 所防的一家
  by: FacId[]; // 网里的各家
  head: FacId; // 盟主
  t: number; // 哪一季结成的
  war?: number; // 联兵共讨是哪一季开始的
  had?: number; // 共讨开始时对方有几城
  call?: boolean; // 被打上门来，各家的兵还没点齐
  warn?: number; // 对玩家：哪一季传了檄文，下一季发兵
  told?: boolean; // 对玩家：结网的事已经报过
  ask?: number; // 对玩家：上次邀其入网是哪一季
  end?: 'win' | 'lose' | 'draw'; // 对玩家：胜负已见，和约待其答复
  due?: number; // 对玩家：迟迟不答复的，到这一季按例收场
}

/** 大变局：每隔十几年一场，各家选边，疆界随之改变（realm/era.ts） */
export type EraKind = 'zheng' | 'hui' | 'huan' | 'bian' | 'fu';
export interface EraNow { k: EraKind; a: FacId; t: number; due: number; asked?: boolean; me?: string } // a 当事的一家；due 哪一季见分晓；me 玩家选了什么
export interface Era { next: number; last?: EraKind; now?: EraNow }

/** 议和条款：by 是让出的一方 */
export type PeaceTerm =
  | { k: 'cede'; by: FacId; c: string }
  | { k: 'pay'; by: FacId; coin: number }
  | { k: 'vassal'; by: FacId }
  | { k: 'hostage'; by: FacId; ch: string }
  | { k: 'unally'; by: FacId }
  | { k: 'humble'; by: FacId };

export interface Character {
  id: string;
  name: string;
  fac: FacId; // 'none' 是在野
  lead: number;
  war: number;
  wit: number;
  pol: number;
  loyalty: number;
  loyMod: number;
  status: 'active' | 'dead' | 'captive' | 'free' | 'unborn' | 'home'; // home：内眷，不任官职
  born: number;
  dies: number; // 若善终的大约卒年
  father?: string;
  traits: string[];
  debut?: number; // 登场年
  hint?: string; // 登场去向：势力或郡县
  sworn?: string; // 结义的主公
  loc?: string; // 在野时所在的郡县
  captor?: FacId;
  note?: string;
  rewarded?: number;
  titled?: boolean;
  adopted?: string; // 收为义子的主公
  inlaw?: string; // 与哪位主公家联姻
  regent?: string; // 受谁托孤（辅佐其继承人）
  studied?: number; // 上次劝学的回合
  capturedAt?: number; // 被俘的回合
  tales?: { t: number; x: string }[]; // 往事：与主公之间的大事，近的在后
  zz?: string; // 正史出处等级
  yy?: number; // 演义知名度 0–5
  retired?: boolean; // 乞骸骨归田（不再出仕）
  art?: string; // 无名之辈分到的通用立绘（genface.ts）
  // —— 家室（home.ts）——
  sex?: 'f'; // 不写就是男子
  mother?: string;
  spouse?: string; // 女子的夫君（人物 id）；男子的妻妾反过来查
  rank?: 'wife' | 'con'; // 正室、侧室
  wedAt?: number; // 成婚的回合
  wedTo?: string; // 夫君不在名册上时，只记名字
  house?: string; // 娘家：“颍川荀氏”
  kinOf?: string; // 娘家在朝的父兄（人物 id）
  kinFac?: FacId; // 出自哪家诸侯、哪一部族
  tutor?: string; // 授业的师傅
  // —— 性情与交情（ties.ts）——
  temper?: TemperId;
  ties?: Tie[]; // 我对别人的看法，一条一个缘由
  owes?: Debt[]; // 我欠谁的人情
  known?: boolean; // 玩家已摸清这人的性情
  grip?: Grip; // 有把柄落在谁手里
  clean?: boolean; // 查过，并无把柄
}

export type TemperId = 'hao' | 'jing' | 'gang' | 'yuan' | 'ming' | 'tan' | 'ji' | 'yi';
/** 一条看法：对谁、因为什么、多少；keep 为真的终身不忘，别的六年里慢慢淡去 */
export interface Tie { to: string; v: number; why: string; t: number; keep?: boolean }
export interface Debt { to: string; why: string; t: number }
/** 把柄：k 是哪一桩，by 是捏着它的那一家 */
interface Grip { by: FacId; k: string; t: number }
/** 正在办的私事：明里来往、暗中动作各一件；d0、due 是起止的日子（absDay） */
export interface Deed { k: string; to: string; x?: string; g?: string; d0: number; due: number; p: number }
/** 正在说的媒：谁、哪位、名分、聘礼 */
export interface Suit { who: string; key: string; c: Cand; rank: 'wife' | 'con'; gift: 0 | 1 | 2; d0: number; due: number; p: number }

interface EventOption {
  id: string;
  label: string;
  effects: string[];
  disabled?: string;
}
export interface GameEvent {
  id: string;
  def: string;
  title: string;
  body: string;
  portrait?: string;
  with?: string; // 事关两人时的另一位（人物名），与 portrait 并列
  options: EventOption[];
  data?: Record<string, string | number>;
  at?: number; // 日历制：哪一天送到案前（absDay）
  soon?: boolean; // 等不得的事（主公去世之类），不往后排
  on?: number; // 旧存档：本季第几天
}
/** 事件的节奏（pace.ts）：last 上一件事是哪天看的；due 攒了几件的份；seen 哪件事哪一季来过；turn、tried 这一季问过、不必再问的；skip 这一季整个不问（开局时问过了）；ready 已经报过“可以推行”的任务 */
export interface Pace { last: number; due: number; seen: Record<string, number>; turn: number; tried: string[]; skip?: number }

export interface Side {
  fac: FacId;
  armies: string[];
  n: number; // 营数
  E: number; // 战力
  loss: number;
  lead: number;
  general?: string;
  flank: number;
}
export interface BattleReport {
  county: string;
  att: Side;
  def: Side;
  d: number;
  p: number; // 围城进度
  captured: boolean;
  garrison: boolean; // 守方只有守备
  mods: { label: string; v: number }[];
  tac?: BattleTac; // 大仗：两边的打法和战况
}
/** 大仗的打法、成败和一段战况。acts、ranks 只给战斗画面用（旧档没有）：每句话演哪一段，两边各是哪些兵、几营（步弓骑或精兵的代号） */
export interface BattleTac {
  att: TacId; def: TacId; okA: boolean | null; okD: boolean | null; why?: 'foil' | 'seen' | 'luck';
  genA?: string; genD?: string; lossA: number; lossD: number; duel?: { win: string; lose: string };
  story: string[]; acts?: string[]; ranks?: [Ranks, Ranks];
  /** 写下这段经过的那一仗：优劣、两边兵力、城破没有。季报把一处几天的仗并成一条，看战况要照这个 */
  mark?: { d: number; n: [number, number]; captured: boolean };
}
export type Ranks = [kind: string, n: number][];

export interface Ledger { label: string; v: number }
export interface FacReport {
  grain: Ledger[];
  coin: Ledger[];
  manpower: Ledger[];
  iron: Ledger[];
  horse: Ledger[];
  sci: Ledger[];
  prestige: Ledger[];
  legit: Ledger[];
}
interface TurnReport {
  turn: number;
  battles: BattleReport[];
  notes: string[];
  facs: Record<FacId, FacReport>;
  built?: Built[]; // 本季玩家落成的营建
}

/** 终局。kind：一统、大势已定、鼎足会盟、归命、覆灭、天下归人、岁月已尽 */
export type EndKind = 'tree' | 'unify' | 'settle' | 'tripod' | 'submit' | 'fall' | 'other' | 'time';
/** node：由任务树的哪一项最终结局收场 */
interface GameResult { win: boolean; title: string; text: string; kind?: EndKind; node?: string }

interface Flags {
  xuyou?: 'cao' | 'yuan';
  wuchao?: string;
  succession?: 'elder' | 'younger';
  split?: boolean;
  guanyuLeft?: boolean;
  sunceDead?: boolean;
  zhangheDefect?: boolean;
  emperor?: string; // 汉帝在谁手里：势力 id，'gone' 表示汉已亡
  [k: string]: string | number | boolean | undefined;
}

export type CounselKind = 'take' | 'strike' | 'guard' | 'lijian' | 'ally' | 'kin' | 'peace' | 'drill' | 'calm' | 'farm' | 'build' | 'recruit' | 'appoint' | 'reward' | 'rest' | 'feast' | 'works' | 'thrift';
export interface Counsel { by: string; k: CounselKind; t: string; x?: string; cost?: number; turn: number }

/** 教学局：哪一课、走到第几步（−1 是还没开讲）、最远到过第几步。open 是这一课放开的几样，平时军议不问、任务不走 */
/** 教到第几步。left 是跳过没做的几步，退回去还能补 */
export interface Teach { id: string; i: number; top: number; left?: number[]; open?: ('council' | 'tree')[] }

/** 难度：从容、寻常、艰难（见 level.ts） */
export type Level = 'easy' | 'mid' | 'hard';
/** 存档格式的版本。改了 GameState 的结构就加一，并在 game/upgrade.ts 的 STEPS 里写明旧档怎么变过来 */
export const SAVE = 9;
export interface GameState {
  version: number; // 存档格式的版本，见 SAVE
  scenario: string; // 剧本 id
  t0: number; // 开局回合（184 年春为 1）
  tactics?: Record<string, TacId>; // 本季各处大仗玩家定下的打法，打完清空
  tacLog?: [number, FacId, FacId, TacId][]; // 哪一季、谁、对谁、用了什么打法
  tutorial?: Teach; // 教学局才有，见 teach.ts
  level?: Level; // 难度；不写就是寻常
  seed: number;
  rngState: number;
  turn: number;
  player: FacId;
  mode: 'random' | 'expected';
  facs: Record<FacId, Faction>;
  counties: County[];
  readonly armies: readonly Army[]; // 增减只走 armies.ts 的 addArmy、dropArmy、keepArmies
  chars: Character[];
  rels: Record<string, Rel>;
  nets?: Net[]; // 眼下的几张包围网
  eras?: Record<string, Era>; // 每片天下下一场大变局的日子，和正在酝酿的那一场
  flags: Flags;
  fired: string[];
  pending: GameEvent[];
  log: { turn: number; text: string }[];
  nextId: number;
  report?: TurnReport;
  news?: News[]; // 天下事，近的在后
  counsels?: Counsel[]; // 本季谋士所献之策，至多两条：一兵一民（只给玩家）
  decree?: { t: string; by: string; until: number }; // 采纳攻取之策后立下的军令
  over?: GameResult;
  annals?: Annal[]; // 起居注：终局写史评用
  hist?: HistRow[]; // 历年疆域
  tally?: Record<string, number>; // 行事的分寸：恤民几次、大战多大……
  mark?: Mark; // 上季的爵位、主公、治所，比出变化来记事
  auto?: boolean; // 玩家各郡自动建设
  day: number; // 本季第几天（0–89）
  asked?: number; // 日历制：哪一天的军议已经问过
  books?: Record<FacId, FacReport>; // 日历制：本季前两个月的账，季末并进季报
  built?: Built[]; // 本季玩家已落成的营建
  told?: number; // 其中前几件已经报过
  summed?: number; // 其中前几件已经并进月底那一条
  pace?: Pace; // 日历制：事件的节奏
  fights?: BattleReport[]; // 日历制：本季打过的仗，同一处并成一条
}
