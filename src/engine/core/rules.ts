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
  orderCaptured: 30, // 刚易手的郡民心降低，8 季内恢复
  orderNotCore: 8,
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
  tributeRate: 0.15, // 附庸每季把赋税的 15% 纳给宗主
  unifyShare: 0.85, // 据有八成五的郡（不含塞外）即一统天下
  truceTurns: 8,
  warScoreCounty: 10,
  warScoreBattle: 2,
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

/** 议和（v1.0） */
export const PEACE = {
  seatBase: 14, seatPerPop: 4, siteBase: 5, sitePerPop: 2, capitalX: 2, coreX: 0.7, // 割郡：郡治贵、县城关隘便宜，治所加倍，收复故地打七折
  maxCede: 3, // 一次议和最多割三处
  slack: 5, // 要价可以超出战争分的余地
  coinPerScore: 12, // 每 1 战争分换 12 钱
  vassalBase: 30, vassalPerSeat: 2, vassalPower: 0.5, // 称臣：兵力不到对方一半才肯
  hostage: 12, unally: 8,
  hostageTurns: 24, // 质子留六年
};

/** 戒心（world/wary.ts 记账）与包围网（realm/league.ts 结网） */
export const WARY = {
  seat: 7, site: 2.5, tribe: 1, // 取一郡治、一县城关隘、一部族之地，紧邻的各记多少
  how: { take: 1, cede: 1.1, yield: 0.6, vassal: 0.4, annex: 0.35 }, // 攻取、割让、来降、称臣、吞并附庸；招抚无主之地不招忌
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
