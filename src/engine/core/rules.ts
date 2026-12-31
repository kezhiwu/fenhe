// 规则参数（灰盒假设，批量跑局后再调）
export const RULES = {
  maxTurn: 388, // 从 184 年春算起，到 280 年冬
  // 经济
  foodPerPop: 2,
  grainTax: 0.6, // 余粮上缴比例，其余用于人口增长
  growthBase: 10,
  growthPerPop: 6,
  manPerPop: 0.06,
  manCapPerPop: 0.7,
  rushCoinPerProd: 3,
  queueMax: 3,
  orderDrift: 0.25,
  orderBase: 62,
  orderHeld: 30, orderFresh: 24, orderBack: 15, // 占据之地；新附之地（编户办一成，少减一成）；失而复得、奉命接管的，八季内恢复
  orderNotCore: 8, orderReg: 4, // 不是故土的；编过户以后减半
  // 军队
  grainPerBatt: 1.0,
  grainAbroad: 1.5, // 境外作战耗粮倍数
  coinPerBatt: 0.35,
  govSalary: 0.5,
  moraleRegen: 10,
  moraleBattleBase: 6,
  moraleLoserExtra: 18,
  moraleWinner: 2,
  recruitPerCounty: 1,
  starveMorale: 10,
  starveAttrition: 0.03,
  // 战斗（沿用 v1 公式）
  defenseBonus: 1.1,
  flankBonus: 0.8, // v1 为 0.2；兵力超过阵地宽度时的包抄加成上限
  flankSpan: 3, // 超出宽度多少倍时包抄加成封顶
  leadBonus: 0.03,
  noGeneralLead: 8,
  wallBonus: 0.12,
  siegeStarve: 0.08, // 围困：兵力是守方两倍以上时，即使攻不动，每季也推进围城
  riverMajor: 0.85, // 渡大河进攻
  riverMinor: 0.93,
  alien: 0.85, sea: 0.7, // 渡海进攻
  casualtyRate: 0.1,
  advanceRate: 2,
  garrisonBase: 1.5,
  garrisonPerPop: 0.3,
  garrisonPerWall: 1.0,
  garrisonCapital: 2,
  variance: 0.15,
  // 郡县
  wholeJunOut: 0.1, // 占全一郡：产出 +10%
  wholeJunOrder: 5,
  passDef: 0.5, // 关隘守方 +50%
  fortDef: 0.25, // 营垒守方 +25%
  // 外交
  unifyShare: 0.85, // 据有八成五的郡（不含塞外）即一统天下
  truceTurns: 8,
  warScoreBattle: 3, warScoreCap: 40, // 一阵输赢几分；战功至多算四十分
  declareLegitCost: 12,
  skirmish: 0.2, // 敌方兵力不到本国两成的，是边上的小仗：不添厌战，也不耽误另谋大事
  allyOpinion: 40,
  giftCoin: 60,
  giftOpinion: 15,
  // 人物
  loyaltyRate: 0.15,
  defectBelow: 20,
  rewardCoin: 50,
  rewardLoyalty: 15,
  titlePrestige: 12,
  titleLoyalty: 25,
  recruitPrestige: 15,
  recruitCoin: 80,
  policySwapPrestige: 15,
  // 粮的用处
  reliefGrain: 40, // 开仓赈济：民心 +15
  reliefOrder: 15,
  settleGrain: 80, // 募民屯垦：人口 +1
  settleCoin: 20,
  settleCooldown: 4,
  sellGrain: 100, // 粜：100 粮换 40 钱
  sellCoin: 40,
  buyCoin: 70, // 籴：70 钱换 100 粮
};

/** 粮道补给（v1.0）：每郡能供养多少营 */
export const SUPPLY = {
  alien: 0.35, sick: 0.04, // 外国地界：能供养的只剩三成半，每季病死百分之四
  capital: 10, // 治所是大粮源
  seat: 2, // 每个郡治是小粮源
  granary: 4, // 每级粮仓再加
  decay: 0.65, // 每隔一处，粮源送到的量打折
  maxHops: 5,
  local: 2, // 本地就食
  localPerPop: 1,
  allied: 0.5, // 在盟友、宗主地界就食打折
  roam: 0.6, // 无城可守的漂泊之军，所到之处就食打六折
  besieged: 0.5, // 被围的城只能就地就食
  loss: 0.03, // 缺粮时每季逃散：缺口 × 3%
  morale: 6, // 缺粮时士气：缺口 × 6
  battleMin: 0.7, // 完全断粮时战力只剩七成
  soft: 30, softRate: 0.35, // 漕运运力：一处收到的外粮超过 30 营，多出的只算三成五
};

/** 战争分的另外两笔：占据、目标（core/util.ts scoreOf，realm/cause.ts） */
export const SCORE = {
  share: 50, cap: 8, // 占了对方疆土的几成 × 50，另按地方大小加几分（郡治三、县城一）；占了治所再加八分
  aim: 3, aimBack: 1.5, aimWait: 4, aimCap: 25, aimPart: 0.6, aimWin: 10, // 据有目标每季几分；开战四季仍不得手，守方每季几分；至多几分；据有目标的几成算得手；“胜其军”要多少战功
};

/** 议和 */
export const PEACE = {
  seatBase: 12, seatPerPop: 1, siteBase: 4, sitePerPop: 0.4, tribe: 3, // 割地的价：郡治贵、县城关隘便宜
  heldX: 0.75, coreX: 0.7, capitalX: 1.6, // 已经占在手里的打七五折，故地、宣称之地、战争目标打七折，治所加倍
  maxCede: 3, // 没打下来的地方，一次议和最多索取三处
  slack: 5, // 要价可以超出战争分的余地
  payPerSeason: 12, // 赔款：对方一季的进项折几分
  vassalBase: 30, vassalPerSeat: 2, vassalPower: 0.5, // 称臣：兵力不到对方一半才肯
  hostage: 12, unally: 8, humble: 25, // 质子、断盟、谢罪（只有宿敌之间才索取）
  hostageTurns: 24, // 质子留六年
  greed: 0.7, tire: 0.4, long: 0.8, longMax: 20, base: 10, // 胜方要得到战争分的七成才肯停；厌战、历时使人倦；没有缘故谁也不愿先开口
  most: 0.85, scant: 15, pride: 1.5, // 要价至多是战争分的八成五；战果不到十五分的，每差一分多一分半的不甘心
  weak: 10, strong: 20, lead: 30, // 兵力不如人的肯让；强过对方的不肯；主战两家已罢兵的，跟着打的无心再战
  truce: 6, truceMax: 12, truceK: 0.1, // 停战六季，所让每十分多停一季
  hungry: 12, early: 6, finish: 14, // 电脑占优时：目标没到手又开战不满六季的，要价多十二分；对方只剩一两处的，十四季以内不谈
};

/** 占据、编户、未治之地（world/hold.ts） */
export const HOLD = {
  held: 0.2, fresh: 0.4, // 占据之地、还没编户的地方，赋税、粮、兵源、学识只收得到这几成
  turns: 10, pace: [0.65, 1, 1.8], // 编户照常办十季，有个像样的太守和官署大约八季；缓办、照办、急办的快慢
  claim: 2, gov: 0.03, office: 0.25, notCore: 0.04, // 宣称之地快一倍；太守之政（十以上每点）、官署、安抚新附的加成
  sour: 0.5, sourAt: 30, poor: 0.4, // 民心低于三十的、名望不够用的，打折
  seat: 0.8, site: 0.25, tribe: 0.15, // 每季耗多少名望
  rush: 2, // 急办：每季另付该城赋税的两倍
  meek: 0.5, // 招抚、来降、从叛军手里收复的，一上手就办好了几成
  room: 4, roomPer: 0.06, steward: 0.2, rank: 1, // 一时顾得过来多少：四，加上已治之地的六分、长史之政的两成、爵位每级一
  order: 8, orderMax: 16, from: 0.5, // 未治之地每满一倍，各地民心减几分；至多减几分；不到五成的不算多
  strain: 30, strainMax: 45, wary: 0.25, // 添多少内忧；取地招来的戒心多几成
  back: 45, // 归还原主时的民心
  most: 1.5, ease: 1, // 电脑要地，要到未治之地是顾得过来的一倍半为止；已经满了一倍的，改要对方称臣
};

/** 民变（realm/settle.ts） */
export const RIOT = {
  at: 40, k: 0.6, fresh: 1.3, old: 0.5, over: 0.5, // 民心低于四十才酿得成；新得之地快，已治之地慢；未治之地过多时更快
  camp: 2.5, campMax: 25, gov: 0.6, cool: 15, // 驻军每营、太守之政压下去多少；民心回来了每季消几分
  warn: 60, mob: 1.5, mobPop: 0.4, hurt: 0.35, // 到六十要留神；起事的有几营；弹压折损几成
  far: 3, order: 55, // 原主离得几程以内才归得回去；事后的民心
};

/** 戒心（world/wary.ts 记账）与包围网（realm/league.ts 结网） */
export const WARY = {
  seat: 7, site: 2.5, tribe: 1, // 取一郡治、一县城关隘、一部族之地，紧邻的各记多少
  how: { take: 1.5, cede: 1.6, yield: 0.6, vassal: 0.4, annex: 0.35 }, // 攻取、割让、来降、称臣、吞并附庸；招抚无主之地不招忌。占据不算，写进和约才算，所以每处比 v3.4 重五成
  near: [1, 0.9, 0.75, 0.6, 0.45, 0.35, 0.3, 0.25], far: 0.2, farthest: 14, abroad: 2, // 离那座城隔几程；更远的；远到听不见；海外之国只管两程以内的
  core: 0.25, claim: 0.55, edict: 0.8, bare: 1.3, // 收复故地、宣称之地、奉天子之命、师出无名
  lost: 1.6, friend: 1.3, rival: 0.5, empty: 0.35, wild: 0.5, // 丢的是自己的城、盟友的城、对头的城、无主之城、部族之地
  small: 0.6, grown: 1.6, // 家业越大越招忌：0.6 + 1.6 × 占天下几成
  ally: 0.5, kin: 0.75, warm: 0.8, cold: 1.2, // 本是盟友、姻亲、交好、交恶
  once: 40, // 一件事至多添这么多
  fade: 1.2, fadeWar: 0.5, creep: 1.5, // 每季淡去多少：太平时、用兵时；低于底子时每季回升多少
  big: 0.26, used: 0.03, bigK: 220, apart: 0.7, allyBig: 0.5, homeSeat: 4, homeSite: 1.5, homeMax: 30, floorMax: 80, friendly: 50, // 淡不掉的底子：家业过天下的二成六起（立国时就更大的，比那时多出 0.03 起）；不接壤的打七折，盟友对半；占着人家的故土；好感到五十的不计较
  join: 50, follow: 40, stay: 30, // 到这里肯挑头结网；已有网的，到这里就肯来投；低于这里就退出
  shy: 0.5, break: 60, breakK: 100, fear: 40, gift: 4, // 结盟意愿减去戒心的一半，到六十的连现有的盟约也要解除（对方家业过三成的，每多一成就早十分）；两家都忌着同一家（到四十）则愿结好；赠一回礼消去多少
};

/** 细作（world/ring.ts 查，realm/spy.ts 办） */
export const SPY = {
  coin: 30, most: 2, // 派人入一国经营的花费；同时经营几家，称王以后多一家
  grow: 5, wit: 0.5, trait: 2, guest: 9, // 眼线每季长几分：底数、主持者谋略十以上每点、奇谋；门客的谋略
  foe: 0.25, guard: 0.5, // 对方军师谋略十以上每点压去多少；对方有人专司缉捕，打对折
  rot: 3, // 没人主持，每季散去几分
  from: 20, risk: 0.04, riskGuard: 0.08, riskWit: 0.004, // 深到二十才露得出马脚：每季事泄的可能，对方专司缉捕的添多少，两边谋略每差一点添减多少
  drop: 25, cold: 2, sour: 12, caught: 0.3, // 事泄：折去多少、几季不长、好感减多少、主持的人被擒的可能
  see: 20, siege: 0.2, odds: 0.15, // 看得见其军情；满一百时围城快几成、计策胜算添多少
  claim: 20, claimMore: 0.25, claimFor: 40, claimSour: 10, // 造作名目：耗多少眼线，手里每有一桩没过期的多两成半；十年为期；好感减多少
  stir: 30, riot: 45, order: 8, // 煽动民变：耗多少眼线，民变添多少，民心减多少
  lure: 30, tilt: 20, lureGap: 8, // 策动附庸：耗多少眼线，离心添多少；同一家隔几季才能再来
  smear: 35, dread: 10, smearGap: 8, // 伪造边报：耗多少眼线，四邻对它的戒心添多少；隔几季才能再来
};

/** 宿敌与声势（world/rival.ts 查，realm/rival.ts 办） */
export const RIVAL = {
  most: 3, weak: 0.4, gone: 0.25, // 至多几家；军力不到本方四成的不能认，跌到两成半的自然除名
  keep: 20, fame: 10, // 认定五年以内改换，名望减多少
  sour: 20, cool: -40, // 认定之时好感减多少；此后好感慢慢落到哪里
  common: 15, side: 25, // 同有一家宿敌的，结盟意愿添多少；与宿敌为盟的，减多少
  base: 4, fade: 1, // 每有一家宿敌，声势的底子；每季向底子消长多少
  war: 8, again: 8, // 向宿敌开战得多少；隔几季才再算
  win: 3, winMost: 9, // 每季每胜其一阵；一季至多
  land: 2.5, // 取其一处，按地方大小
  humble: 30, shame: 15, // 使其谢罪；谢罪的一方名望减多少
  fall: 20, wane: 10, // 灭其国；其国势衰而除名
  full: { prestige: 1, moraleRegen: 5, loyalty: 6 }, high: 50, more: { sci: 0.08, idea: -0.1 }, // 满一百时的好处；过了五十另有的好处
};

/** 附庸：离心（world/liege.ts 查），贡赋、抚慰、归并、外援、自立（realm/liege.ts 办） */
export const LIEGE = {
  wait: 25, off: 50, free: 75, // 离心到几分：观望；不从征、贡赋减半、归并停顿；随时可能举兵
  base: 30, own: 70, ownMost: 45, all: 25, allMost: 20, // 底子；军力与宗主相当时添多少、至多多少；其余附庸合起来的军力，同上
  love: 0.35, years: 0.3, yearsMost: 9, // 好感每一点减多少；归附以来每季减多少、至多多少
  right: 0.3, weary: 20, wearyK: 0.3, strain: 0.2, reign: 8, // 宗主大义离五十每一点；厌战过二十每一点；内忧每一点；宗主新立六季之内
  rank: 4, kin: 15, wed: 8, pawn: 15, fief: 12, fiefFor: 40, // 宗主位号每一级；宗亲、姻亲、质子；受封之恩，十年之内渐渐淡去
  proud: 15, bold: 8, loyal: 8, tribe: 8, fold: 8, // 其主志在天下、野心、忠义；部族；正在归并
  tax: { shield: { rate: 0, v: -20 }, light: { rate: 0.06, v: -8 }, fair: { rate: 0.15, v: 0 }, heavy: { rate: 0.25, v: 15 } }, taxGap: 4, // 贡赋几成、离心添减多少；隔几季才能再改
  shield: { forceLimit: 0.3, def: 0.08, garrison: 0.2 }, // 立为藩屏：免贡，兵额、守备见长，不能归并
  fade: 1.5, tiltMin: -25, tiltMax: 60, // 一时之感每季淡去多少；上下限
  soothe: { fame: 8, tilt: -15, love: 8, gap: 4 }, // 抚慰
  merge: { term: 12, tribeTerm: 20, love: 40, tribeLove: 50, base: 8, per: 0.9, pol: 0.03, kin: 0.25, tribe: -0.35, fame: 2, most: 1, gloom: 12, sour: 10 }, // 归并：归附满几季、好感几分；八季起，每一分地多办 0.9 季；长史之政十以上每点；每季名望；同时几家，称王后多一家；办成以后其余附庸的离心、好感
  back: { coin: 40, most: 2, from: 30, k: 25, max: 20, seen: 0.1, seenGuard: 0.12, sour: 25 }, // 许以外援：花费；至多许几家；对方离心几分以上；按军力添多少离心、至多多少；每季走漏的可能；事泄后宗主对它的好感
  rise: { free: 0.08, half: 0.06, even: 0.08, busy: 0.04, follow: 0.6, most: 0.3 }, // 每季举兵的可能：将叛的；连同应和者军力过半、相当；宗主另有大敌；离心者相从的可能
  sting: 20, // 背弃之后几季之内，旧宗主可据此讨伐
};
