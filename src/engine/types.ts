// 《分合》的状态类型。存档就是 GameState 的 JSON。
import type { Buff } from './mods';
import type { EstId, PolCat } from './estdata';
import type { GoodId } from './tradedata';

export type FacId = string;
export type Terrain = 'plain' | 'river' | 'hills' | 'mountain' | 'forest' | 'marsh' | 'coast' | 'steppe' | 'desert';
export type ImpId = 'farm' | 'pasture' | 'mine' | 'lumber' | 'fishery' | 'town' | 'colony';
export type BldId = 'walls' | 'academy' | 'barracks' | 'market' | 'granary' | 'office';
export type UnitType = 'inf' | 'cav' | 'arc';
export type ResId = 'grain' | 'coin' | 'manpower' | 'iron' | 'horse' | 'sci' | 'prestige' | 'legit';
export type SchemeId = 'jieliang' | 'lijian' | 'liuyan' | 'zhaoxiang';

export interface Tile { t: Terrain; imp?: ImpId; lvl: number }
export type BuildTarget = { kind: 'imp'; tile: number; imp: ImpId } | { kind: 'bld'; b: BldId } | { kind: 'wonder'; w: string };
export interface QueueItem { target: BuildTarget; cost: number; done: number }

export type SiteKind = 'seat' | 'xian' | 'pass' | 'fort' | 'tribe';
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
  owner: FacId; // 'none' 表示无主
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
  siege?: { by: FacId; p: number }; // 被围攻的进度，到 1 城破
  raided?: number; // 粮道被劫，到该回合前不通粮
  terrain: Terrain; // 主要地形，决定阵地宽度
  rec?: number; // 本季已征兵营数
  relief?: number; // 上次赈济的回合
  settled?: number; // 上次募民的回合
  good?: GoodId; // 特产
  wonders?: Record<string, number>; // 奇观、古迹及其等级
}

export type Order = { k: 'hold' } | { k: 'move'; to: string } | { k: 'attack'; to: string };
export interface Template { id: string; name: string; inf: number; cav: number; arc: number }
export interface Army {
  id: string;
  fac: FacId;
  gen?: string;
  supply?: number; // 上季补给满足率（1 为足）
  inf: number;
  cav: number;
  arc: number;
  morale: number;
  loc: string;
  order: Order;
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
  mission: { id: string; left: number; since: number } | null; // 进行中的任务
  missions: string[]; // 已完成的任务
  templates: Template[]; // 征兵编制
  muster?: string; // 默认集结地
  claims: string[]; // 宣称的郡（郡治 id），据此宣战不耗大义
  advisor?: string; // 军师
  steward?: string; // 长史
  startCounties: number;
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
  fronts?: Front[]; // 方面军（玩家用）
  threat?: number; // 威胁：扩张太快，邻国戒惧
  feast?: number; // 上次宴饮群臣的回合
  revenge?: FacId; // 誓报血仇的对象
  court?: boolean; // 汉室朝廷：只讨叛逆、不吞并附庸
  rebel?: boolean; // 叛军：不议和
  estates?: Partial<Record<EstId, EstState>>; // 世家豪族：好感与影响力
  policies?: Partial<Record<PolCat, { id: string; at: number }>>; // 现行政令与推行的回合
  calm?: number; // 连续无战事的季数
  income?: { coin: number; grain: number; sci: number };
  routes?: Route[]; // 商路 // 上季各郡赋入（不计开支），按它定赏赐、政令的花费
}

/** 商路：从本方有市坊的郡县通往本国或友邦的郡县 */
export interface Route { from: string; to: string; since: number }

/** 一个集团在某势力中的状态 */
export interface EstState {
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
  score: number; // 战争分，正数对键里排在前面的一方有利
  since?: number; // 开战回合
  kin?: boolean; // 两家联姻
  hostage?: { by: FacId; ch: string; until: number }; // 质子：by 手里扣着对方的人，对方不能向 by 宣战
}

/** 方面军：几支军团合为一路，指定目标后每季自动推进 */
export interface Front {
  id: string;
  name: string;
  armies: string[];
  target?: string;
  stance: 'attack' | 'steady' | 'hold'; // 猛进、稳进、固守
  obj?: string; // 上季在打的敌城
  note?: 'attack' | 'mass' | 'hungry' | 'hold' | 'wait';
}

/** 议和条款：by 是让出的一方 */
export type PeaceTerm =
  | { k: 'cede'; by: FacId; c: string }
  | { k: 'pay'; by: FacId; coin: number }
  | { k: 'vassal'; by: FacId }
  | { k: 'hostage'; by: FacId; ch: string }
  | { k: 'unally'; by: FacId };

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
  status: 'active' | 'dead' | 'captive' | 'free' | 'unborn';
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
  zz?: string; // 正史出处等级
  yy?: number; // 演义知名度 0–5
}

export interface EventOption {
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
  options: EventOption[];
  data?: Record<string, string | number>;
}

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
}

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
export interface TurnReport {
  turn: number;
  battles: BattleReport[];
  notes: string[];
  facs: Record<FacId, FacReport>;
}

export interface GameResult { win: boolean; title: string; text: string }

export interface Flags {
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

export interface GameState {
  version: 6;
  scenario: string; // 剧本 id
  t0: number; // 开局回合（184 年春为 1）
  tutorial?: number; // 新手教程进行到第几步，未开或已完为 undefined
  seed: number;
  rngState: number;
  turn: number;
  player: FacId;
  mode: 'random' | 'expected';
  facs: Record<FacId, Faction>;
  counties: County[];
  armies: Army[];
  chars: Character[];
  rels: Record<string, Rel>;
  flags: Flags;
  fired: string[];
  pending: GameEvent[];
  log: { turn: number; text: string }[];
  nextId: number;
  report?: TurnReport;
  over?: GameResult;
  auto?: boolean; // 玩家各郡自动建设
}
