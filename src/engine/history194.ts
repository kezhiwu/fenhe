// 兴平元年到建安五年（194–200）：吕布袭兖州、三让徐州、孙策借兵、李郭之乱与天子东归、迎天子、
// 吕布夺下邳、辕门射戟、张绣据宛、宛城之变、袁术称帝、白门楼、易京、煮酒论英雄、衣带诏。
// 184、190 两个开局都有；前提不满足（人物已死、地盘不在）就不发生。
import type { FacSpec } from '../data/scenarios';
import { enlist, raise, spawnArmy, transfer } from './factions';
import { addBuff } from './mods';
import { kill } from './life';
import { active, alive, endWar, type EventDef, hurtPct, inZhou, largest, makeWar, mergeInto, moveChar, owns, ruledBy, tell, touches } from './evkit';
import type { FacId, GameState } from './types';
import { allied, char, countiesOf, county, facName, log, rand, rel, turnOf as T } from './util';

const early = (st: GameState) => st.scenario === '184' || st.scenario === '190';
const say = (st: GameState, title: string, body: string, portrait?: string, effects: string[] = []) => tell(st, st.player, title, body, portrait, effects);
const within = (st: GameState, a: number, b: number) => early(st) && st.turn >= a && st.turn <= b;
const seatsOf = (st: GameState, f: FacId) => countiesOf(st, f).filter((c) => c.kind === 'seat').length;
const dist = (st: GameState, a: string, b: string) => { const p = county(st, a), q = county(st, b); return Math.hypot(p.lon - q.lon, p.lat - q.lat); };
/** 吕布能否另立门户：活着、没被俘、不在玩家帐下、不是别家之主 */
const lvbuLoose = (st: GameState) => {
  const c = char(st, 'lvbu');
  if (!c || c.status === 'dead' || c.status === 'captive' || c.status === 'unborn') return false;
  if (c.status === 'free') return true;
  return c.fac !== st.player && st.facs[c.fac]?.ruler !== c.id;
};
const LVBU: FacSpec = { id: 'lvbu', name: '吕布', ruler: 'lvbu', color: '#6B4E8A', capital: 'dongjun', grain: 300, coin: 120, manpower: 8, iron: 4, horse: 10, prestige: 30, legit: 25, note: '人中吕布，马中赤兔' };
/** 吕布袭兖州时倒向他的地方：曹操在兖州除治所和就近两城（鄄城优先）以外的地方，加上张邈的地盘 */
function puyangSites(st: GameState, f: FacId): string[] {
  const F = st.facs[f];
  const yz = inZhou(st, f, '兖州');
  const keep = new Set<string>([F.capital]);
  if (owns(st, f, 'juancheng')) keep.add('juancheng');
  for (const c of [...yz].sort((a, b) => dist(st, a.id, F.capital) - dist(st, b.id, F.capital))) { if (keep.size >= 3) break; keep.add(c.id); }
  const out = yz.filter((c) => !keep.has(c.id)).map((c) => c.id);
  if (alive(st, 'zhangmiao') && st.player !== 'zhangmiao' && !rel(st, 'zhangmiao', f).ally) out.push(...countiesOf(st, 'zhangmiao').map((c) => c.id));
  return out;
}
/** 刘备拨给吕布屯驻的地方：小沛；没有小沛就挑徐州一座不是治所的县城 */
function tunSite(st: GameState, f: FacId): string | null {
  if (owns(st, f, 'xiaopei')) return 'xiaopei';
  const F = st.facs[f];
  const c = countiesOf(st, f).filter((x) => x.id !== F.capital && x.kind === 'xian').sort((a, b) => (b.zhou === '徐州' ? 1 : 0) - (a.zhou === '徐州' ? 1 : 0))[0];
  return c?.id ?? null;
}
const ZHANGXIU: FacSpec = { id: 'zhangxiu', name: '张绣', ruler: 'zhangxiu', color: '#7D6B4F', capital: 'nanyang', grain: 150, coin: 60, manpower: 5, iron: 3, horse: 6, prestige: 15, legit: 30, minor: true, note: '北地枪王，贾诩为之谋主' };

export const HISTORY194: EventDef[] = [
  // —— 兴平元年：吕布袭兖州 ——
  {
    id: 'h_puyang',
    who: (st) => ruledBy(st, 'caocao'),
    when: (st, f) => within(st, T(194, 0), T(195, 1)) && lvbuLoose(st) && !alive(st, 'lvbu') && puyangSites(st, f).length >= 1,
    make: (st, f) => ({
      title: '吕布袭兖州', portrait: '陈宫',
      body: `${active(st, 'chengong', f) ? '你东征之际，东郡留守陈宫' : '你东征之际，'}与陈留太守张邈${active(st, 'chengong', f) ? '' : '、陈宫'}叛变，迎吕布为兖州牧，各郡县纷纷响应。只有荀彧、程昱守住鄄城，与范县、东阿共三城坚守待援。吕布屯驻濮阳，兖州震动。`,
      options: [
        { id: 'back', label: '回师兖州', effects: ['兖州除治所和两城外尽归吕布，吕布与你开战', '与陶谦罢兵（停战 8 季）', '陈宫随吕布而去'] },
        { id: 'press', label: '不顾兖州，先破徐州', effects: ['兖州除治所和两城外尽归吕布，吕布与你开战', '复仇之战继续', '陈宫随吕布而去'] },
      ],
    }),
    apply: (st, f, opt) => {
      const give = puyangSites(st, f).map((id) => county(st, id));
      const cap = (give.find((c) => c.id === 'dongjun') ?? give.find((c) => c.id === 'chenliu') ?? give.find((c) => c.kind === 'seat') ?? give[0])?.id;
      if (!cap) return;
      // 陈宫在曹营的，就此叛去
      const cg = active(st, 'chengong', f);
      if (cg) moveChar(st, 'chengong', 'free');
      const ok = raise(st, { ...LVBU, capital: cap }, {
        sites: give.map((c) => c.id), from: [f, 'zhangmiao'], officers: ['zhangliao', 'gaoshun', 'chengong', 'diaochan', 'weixu', 'songxian', 'houcheng'],
        armies: [['lvbu', 'lvbu', cap, 4, 4, 0], ['lvbu', 'gaoshun', cap, 4, 0, 1], ['lvbu', 'zhangliao', cap, 2, 2, 0]], wars: [f],
      });
      if (!ok) { if (cg) moveChar(st, 'chengong', f); return; }
      if (alive(st, 'zhangmiao') && st.player !== 'zhangmiao') mergeInto(st, 'zhangmiao', 'lvbu');
      if (alive(st, 'yuanshu')) rel(st, 'lvbu', 'yuanshu').opinion += 20;
      if (opt === 'back') { const tq = ruledBy(st, 'taoqian'); if (tq && rel(st, f, tq).war) endWar(st, f, tq, 8); }
      log(st, '张邈、陈宫叛迎吕布，兖州郡县皆应');
      if (f !== st.player) say(st, '吕布袭兖州', '曹操东征徐州，陈宫、张邈叛变，迎吕布为兖州牧，各郡县纷纷响应。只有荀彧、程昱守住鄄城、范县、东阿三城。', '吕布');
    },
    ai: () => 'back',
  },
  // —— 兴平二年：定陶、巨野，曹操复兖州 ——
  {
    id: 'h_dingtao',
    who: (st) => (ruledBy(st, 'lvbu') === 'lvbu' ? ruledBy(st, 'caocao') : null),
    when: (st, f) => within(st, T(195, 0), T(196, 3)) && rel(st, f, 'lvbu').war && countiesOf(st, 'lvbu').length >= 2,
    make: (st, f) => {
      const mine = st.armies.filter((a) => a.fac === f).reduce((s, a) => s + a.inf + a.cav + a.arc, 0);
      const his = st.armies.filter((a) => a.fac === 'lvbu').reduce((s, a) => s + a.inf + a.cav + a.arc, 0);
      const p = mine >= his ? 0.8 : 0.55;
      return {
        title: '定陶之战', portrait: '吕布', data: { p },
        body: '蝗灾突起，百姓大饥，你与吕布在濮阳相持百余日，各自退兵。次年麦熟，你再次进军，屯驻定陶、巨野。吕布领万余人来战，你在堤内埋伏精兵，堤外故作疲弱之态，吕布轻敌冒进……',
        options: [
          { id: 'fight', label: '设伏决战', effects: [`约${Math.round(p * 10)}成：大破吕布，收复兖州（吕布只剩一城，东奔徐州）`, '失败则主力折损两成'] },
          { id: 'wait', label: '据鄄城固守', effects: ['无事'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      if (opt !== 'fight') return;
      const F = st.facs[f];
      if (rand(st) >= Number(ev.data?.p ?? 0.6)) { const a = largest(st, f); hurtPct(a, 0.2); if (a) a.morale = Math.max(0, a.morale - 15); log(st, '曹操与吕布战于定陶，不利'); return; }
      const sites = countiesOf(st, 'lvbu').sort((a, b) => dist(st, a.id, F.capital) - dist(st, b.id, F.capital));
      const last = sites.pop()!;
      for (const c of sites) transfer(st, c.id, f);
      st.facs.lvbu.capital = last.id;
      for (const a of st.armies.filter((x) => x.fac === 'lvbu')) { hurtPct(a, 0.4); a.loc = last.id; a.morale = Math.max(0, a.morale - 20); }
      F.prestige += 10;
      log(st, '曹操大破吕布于定陶、巨野，复兖州');
      if (f !== st.player) say(st, '定陶之战', '曹操在堤内设伏，诱吕布轻进，在定陶、巨野大破吕布。吕布连夜东逃投奔刘备，兖州平定。', '曹操');
    },
    ai: () => 'fight',
  },
  // —— 兴平元年：三让徐州 ——
  {
    id: 'h_sanrang',
    who: (st) => (ruledBy(st, 'taoqian') && ruledBy(st, 'taoqian') !== st.player ? ruledBy(st, 'liubei') : null),
    when: (st, f) => within(st, T(194, 2), T(196, 0)) && !rel(st, f, ruledBy(st, 'taoqian')!).war,
    make: (st) => ({
      title: '三让徐州', portrait: '陶谦',
      body: `陶谦病重，对别驾糜竺说：“除了刘备，没人能安定徐州。”陶谦死后，糜竺率州中官民来迎你。你再三推辞：“袁术就在寿春，家中四代出了五位三公，天下归心，可把徐州交给他。”陈登说：“袁术骄横，不是平定乱世之主。我们愿为您聚集步骑十万，上可匡扶天子、救济百姓，下可割据一方、保境安民。”${alive(st, 'kongrong') ? '北海相孔融也劝：“袁术哪是忧国忘家之人？不过是坟中枯骨，何必在意！”' : ''}`,
      options: [
        { id: 'take', label: '受徐州牧', effects: ['陶谦的地盘、兵马、人物并入本方，治所移到下邳', '糜竺、陈登等归你', alive(st, 'yuanshu') ? '袁术好感 −30（他也觊觎徐州）' : ''].filter(Boolean) },
        { id: 'no', label: '三让不受', effects: ['名望 +10，大义 +5', '徐州由陶谦旧部自守'] },
      ],
    }),
    apply: (st, f, opt) => {
      const Tq = ruledBy(st, 'taoqian')!;
      const tq = char(st, 'taoqian')!;
      const F = st.facs[f];
      if (opt !== 'take') { F.prestige += 10; F.legit = Math.min(100, F.legit + 5); kill(st, tq, '病逝'); return; }
      const big = seatsOf(st, Tq) >= seatsOf(st, f);
      mergeInto(st, Tq, f);
      kill(st, tq, '病逝', true);
      if (big || !county(st, F.capital) || county(st, F.capital).owner !== f) F.capital = owns(st, f, 'xiapi') ? 'xiapi' : owns(st, f, 'pengcheng') ? 'pengcheng' : F.capital;
      for (const id of ['mizhu', 'chendeng']) { const c = char(st, id); if (c && c.fac === f) c.loyalty = Math.max(c.loyalty, 80); }
      if (alive(st, 'yuanshu')) rel(st, f, 'yuanshu').opinion -= 30;
      log(st, '陶谦卒，刘备领徐州牧');
      if (f !== st.player) say(st, '三让徐州', '陶谦病重，留下遗言“除了刘备，没人能安定徐州”。陶谦死后，糜竺、陈登率州中官民迎刘备，刘备再三推辞，最终出任徐州牧。', '刘备');
    },
    ai: () => 'take',
  },
  // —— 兴平二年：孙策借兵渡江 ——
  {
    id: 'h_jiebing',
    who: (st) => (alive(st, 'yuanshu') ? ruledBy(st, 'sunce') : null),
    when: (st, f) => within(st, T(194, 1), T(196, 3)) && f !== 'yuanshu' && !rel(st, f, 'yuanshu').war && seatsOf(st, f) <= 4,
    make: (st, f) => ({
      title: '孙策借兵', portrait: '孙策',
      body: `父亲死后，你投靠舅舅吴景、堂兄孙贲，辗转于江淮之间，又去见袁术，流泪说道：“先父当年从长沙北上讨伐董卓，与您在南阳结盟，不幸遇难，功业未成……”袁术很赏识你，却不肯归还你父亲的旧部。朱治劝你回江东，以图大业。${st.flags.yuxi === f ? '你手中还有先父所得的传国玉玺。' : ''}`,
      options: [
        ...(st.flags.yuxi === f ? [{ id: 'yuxi', label: '以玉玺为质，借兵渡江', effects: ['袁术得玉玺（日后恐生僭越之心）', '得兵 4 步 1 骑，周瑜引兵来会', '宣称丹阳、吴郡、会稽'] }] : []),
        { id: 'beg', label: '以父旧部为请', effects: ['得兵 2 步 1 骑，周瑜来会', '宣称丹阳、吴郡、会稽'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'yuxi') { st.flags.yuxi = 'yuanshu'; rel(st, f, 'yuanshu').opinion += 20; }
      const at = county(st, F.capital).owner === f ? F.capital : countiesOf(st, f)[0]?.id;
      if (at) spawnArmy(st, f, at, opt === 'yuxi' ? 4 : 2, 1, 0, 'sunce', 80);
      enlist(st, 'zhouyu', f, true);
      for (const j of ['danyang', 'wujun', 'kuaiji']) if (!F.claims.includes(j)) F.claims.push(j);
      log(st, '孙策借兵于袁术，渡江东略');
      if (f !== st.player) say(st, '孙策渡江', `孙策${opt === 'yuxi' ? '以传国玉玺为质，' : ''}向袁术借回其父旧部千余人，渡江向东攻略，周瑜领兵来会。所到之处无不攻破，无人敢挡，人称“小霸王”。`, '孙策');
    },
    ai: (st, f) => (st.flags.yuxi === f ? 'yuxi' : 'beg'),
  },
  // —— 兴平二年：李郭之乱，天子东归 ——
  {
    id: 'h_donggui',
    who: (st) => (st.flags.emperor === 'dong' && alive(st, 'dong') ? 'dong' : null),
    when: (st) => within(st, T(195, 0), T(196, 1)) && st.facs.dong.ruler !== 'dongzhuo',
    make: () => ({
      title: '李郭之乱', portrait: '李傕',
      body: '李傕、郭汜互相攻杀，李傕把天子劫到营中，烧了宫殿官府；郭汜扣押公卿作人质。连战数月，死者上万，长安城中白骨成堆。杨奉、董承护送天子东归，渡过黄河到安邑，又辗转回到洛阳。',
      options: [
        { id: 'let', label: '纵天子东去', effects: ['天子东归洛阳（谁占洛阳，天子就在谁手里）', '大义 −5', '各军士气 −10'] },
        { id: 'keep', label: '发兵追还天子（幻想）', effects: ['天子仍在你手', '大义 −15，各家好感 −15', '各军折损一成半、士气 −15'] },
      ],
    }),
    apply: (st, f, opt) => {
      const D = st.facs[f];
      if (opt === 'keep') {
        D.legit = Math.max(0, D.legit - 15);
        for (const o of Object.keys(st.facs)) if (o !== f && st.facs[o].alive) rel(st, f, o).opinion -= 15;
        for (const a of st.armies.filter((x) => x.fac === f)) { hurtPct(a, 0.15); a.morale = Math.max(0, a.morale - 15); }
        return;
      }
      D.legit = Math.max(0, D.legit - 5);
      for (const a of st.armies.filter((x) => x.fac === f)) a.morale = Math.max(0, a.morale - 10);
      st.flags.emperorAt = 'henan';
      const o = county(st, 'henan').owner;
      if (o !== f && st.facs[o]?.alive) st.flags.emperor = o;
      st.flags.donggui = true;
      log(st, '天子东归洛阳');
      say(st, '天子东归', `李傕、郭汜互相攻杀，长安大乱。杨奉、董承护送天子东归，一路被追兵紧逼，公卿死了很多，终于回到洛阳。洛阳宫室已被烧尽，百官只能在断壁残垣、荆棘丛中栖身。${o !== f && st.facs[o]?.alive ? `洛阳眼下在${facName(st, o)}手中。` : '谁占了洛阳，天子就在谁手里。'}`, '董承');
    },
    ai: () => 'let',
  },
  // —— 建安元年春：曹操略定颍川、汝南 ——
  {
    id: 'h_yuzhou',
    who: (st) => ruledBy(st, 'caocao'),
    when: (st, f) => within(st, T(195, 3), T(196, 3)) && countiesOf(st, f).some((c) => ['兖州', '豫州', '司隶'].includes(c.zhou))
      && ((alive(st, 'kongzhou') && st.player !== 'kongzhou' && !st.facs.kongzhou.overlord) || ['none', 'han', 'huangjin'].includes(county(st, 'yingchuan').owner)),
    make: (st) => ({
      title: '略定豫州', portrait: '曹操',
      body: `${alive(st, 'kongzhou') ? `豫州刺史孔伷卒后，州中无主，${facName(st, 'kongzhou')}不能制。` : ''}汝南、颍川的黄巾何仪、刘辟、黄邵、何曼等，各有数万人，先响应袁术，后又依附孙坚。你进军讨伐，斩了黄邵等人，何仪率众投降。`,
      options: [
        { id: 'take', label: '进军颍川、汝南', effects: [alive(st, 'kongzhou') ? `${facName(st, 'kongzhou')}的地盘、兵马并入本方` : '颍川归你', '许褚率宗族来投', '黄巾降众：兵源 +6'] },
        { id: 'no', label: '无暇南顾', effects: ['无事'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt !== 'take') return;
      const F = st.facs[f];
      if (alive(st, 'kongzhou') && st.player !== 'kongzhou') mergeInto(st, 'kongzhou', f);
      for (const id of ['yingchuan', 'changshe', 'yangzhai']) if (st.counties.some((c) => c.id === id) && ['none', 'han', 'huangjin'].includes(county(st, id).owner)) transfer(st, id, f);
      enlist(st, 'xuchu', f, true);
      F.manpower += 6;
      log(st, '曹操破汝南、颍川黄巾，略定豫州');
      if (f !== st.player) say(st, '曹操略定豫州', '曹操进军汝南、颍川，斩黄巾首领黄邵等人，何仪率众投降。豫州郡县多归曹操，谯县人许褚带着宗族来投。', '曹操');
    },
    ai: () => 'take',
  },
  // —— 建安元年：迎天子都许 ——
  {
    id: 'h_yingtianzi',
    who: (st) => ruledBy(st, 'caocao'),
    when: (st, f) => within(st, T(196, 0), T(198, 3)) && !!st.flags.emperor && st.flags.emperor !== 'gone' && st.flags.emperor !== f
      && st.flags.emperor !== st.player && (!!st.flags.donggui || !alive(st, String(st.flags.emperor))) && countiesOf(st, f).some((c) => ['司隶', '豫州', '兖州'].includes(c.zhou)),
    make: () => ({
      title: '奉迎天子', portrait: '荀彧',
      body: '天子东归洛阳，宫室已被烧尽，百官在断壁残垣间栖身；各州郡拥兵自重，不送钱粮，尚书郎以下的官员只得自己去挖野菜。荀彧劝你：“当年晋文公迎回周襄王，诸侯纷纷追随；汉高祖为义帝发丧，天下归心……如今奉迎天子，顺应民心，这是大顺；秉公行事，令群雄敬服，这是大略；扶持大义，招揽英才，这是大德。”',
      options: [
        { id: 'ying', label: '奉迎天子，移驾许县', effects: ['天子迁到你的颍川许县（若不占颍川，则迁到你的治所）', '大义 +10，名望 +10', '可“奉天子以讨不臣”'] },
        { id: 'no', label: '天子乃累赘，不迎', effects: ['无事'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt !== 'ying') return;
      const F = st.facs[f];
      const prev = String(st.flags.emperor);
      st.flags.emperor = f;
      st.flags.emperorAt = owns(st, f, 'yingchuan') ? 'yingchuan' : F.capital;
      F.legit = Math.min(100, F.legit + 10); F.prestige += 10;
      if (st.facs[prev]?.alive) rel(st, f, prev).opinion -= 30;
      enlist(st, 'dongcheng', f, true);
      log(st, '曹操迎天子都许');
      if (f !== st.player) say(st, '迎天子都许', '曹操用荀彧之计，奉迎天子，迁都于许，自为大将军，“奉天子以讨伐不臣”。', '曹操');
    },
    ai: () => 'ying',
  },
  {
    id: 'h_yingtianzi_yuan',
    who: (st) => (ruledBy(st, 'yuanshao') === 'yuan' ? 'yuan' : null),
    when: (st) => within(st, T(197, 0), T(199, 3)) && !!st.flags.emperor && st.flags.emperor !== 'gone' && st.flags.emperor !== 'yuan'
      && st.flags.emperor !== st.player && st.flags.emperor !== ruledBy(st, 'caocao') && (!!st.flags.donggui || !alive(st, String(st.flags.emperor))),
    make: () => ({
      title: '沮授劝迎天子', portrait: '沮授',
      body: '沮授进言：“将军家世代辅佐汉室，忠义相传。如今天子流离，宗庙毁坏，应当迎天子到邺城安顿，挟天子以令诸侯，蓄养兵马讨伐不臣，谁能抵挡！”郭图、淳于琼却说：“迎来天子，事事都要上奏请示。听他的，权力就小了；不听，就是抗命。这不是好主意。”',
      options: [
        { id: 'ying', label: '从沮授之议，迎天子于邺', effects: ['天子迁到你的治所', '大义 +10，名望 +5'] },
        { id: 'no', label: '从郭图之议，不迎', effects: ['沮授忠诚 −5'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt !== 'ying') { const j = char(st, 'jushou'); if (j) j.loyalty = Math.max(0, j.loyalty - 5); return; }
      const prev = String(st.flags.emperor);
      st.flags.emperor = f; st.flags.emperorAt = F.capital;
      F.legit = Math.min(100, F.legit + 10); F.prestige += 5;
      if (st.facs[prev]?.alive) rel(st, f, prev).opinion -= 30;
      log(st, '袁绍迎天子于邺');
      if (f !== st.player) say(st, '袁绍迎天子', '袁绍从沮授之议，迎天子于邺。', '袁绍');
    },
    ai: (st) => (rand(st) < 0.5 ? 'ying' : 'no'),
  },
  // —— 兴平二年至建安元年：吕布东奔，刘备使屯小沛 ——
  {
    id: 'h_lvbu_tou',
    who: (st) => (ruledBy(st, 'lvbu') === 'lvbu' ? ruledBy(st, 'liubei') : null),
    when: (st, f) => within(st, T(195, 1), T(197, 3)) && (seatsOf(st, 'lvbu') <= 1 || !county(st, st.facs.lvbu.capital) || county(st, st.facs.lvbu.capital).owner !== 'lvbu')
      && !rel(st, f, 'lvbu').war && (owns(st, f, 'xiapi') || owns(st, f, 'pengcheng')) && !!tunSite(st, f),
    make: () => ({
      title: '吕布来投', portrait: '吕布',
      body: '吕布被曹操打败，东来徐州投奔你，对你十分恭敬，说：“我和你都是边地出身……”请你进入内帐，坐在他妻子的床上，让妻子向你下拜，称你为弟。张飞大怒：“吕布是虎狼之辈，不能留！”',
      options: [
        { id: 'take', label: '收留吕布，使屯小沛', effects: ['吕布放弃兖州残地（归曹操），移屯小沛', '与吕布好感 +20', '日后恐有不测'] },
        { id: 'no', label: '拒而不纳', effects: ['吕布好感 −30'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt !== 'take') { rel(st, f, 'lvbu').opinion -= 30; return; }
      const cao = ruledBy(st, 'caocao');
      for (const c of countiesOf(st, 'lvbu')) transfer(st, c.id, cao && rel(st, 'lvbu', cao).war ? cao : 'none');
      const tun = tunSite(st, f)!;
      transfer(st, tun, 'lvbu');
      st.facs.lvbu.capital = tun;
      for (const a of st.armies.filter((x) => x.fac === 'lvbu')) { a.loc = tun; a.order = { k: 'hold' }; }
      rel(st, f, 'lvbu').opinion += 20;
      st.flags.lvbuXiaopei = f;
      log(st, '吕布东奔，刘备使屯小沛');
      if (f !== st.player) say(st, '吕布投刘备', '吕布被曹操打败，东来徐州。刘备收留了他，让他屯驻小沛。', '吕布');
    },
    ai: () => 'take',
  },
  // —— 建安元年：张飞失下邳 ——
  {
    id: 'h_xiapi',
    who: (st) => (st.flags.lvbuXiaopei && ruledBy(st, 'lvbu') === 'lvbu' ? ruledBy(st, 'liubei') : null),
    when: (st, f) => within(st, T(196, 0), T(198, 0)) && st.flags.lvbuXiaopei === f && owns(st, 'lvbu', st.facs.lvbu.capital) && owns(st, f, 'xiapi') && !rel(st, f, 'lvbu').war,
    make: (st) => ({
      title: '下邳之变', portrait: '张飞',
      body: `${alive(st, 'yuanshu') ? '袁术来攻，你领兵在盱眙、淮阴迎战，' : '你领兵出征，'}留${active(st, 'zhangfei') ? '张飞' : '部将'}守下邳。下邳相曹豹与张飞不和，张飞杀了他，城中大乱。袁术写信给吕布，劝他偷袭下邳，答应送他军粮。`,
      options: [
        { id: 'trust', label: '信任张飞', effects: ['七成可能：吕布袭取下邳，你移屯小沛', active(st, 'zhangfei') ? '张飞忠诚 −5' : ''].filter(Boolean) },
        { id: 'guard', label: '分兵回守下邳（幻想）', effects: ['吕布不敢动手', '前线最大一支军团士气 −15'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (alive(st, 'yuanshu') && !allied(st, f, 'yuanshu') && st.facs.yuanshu.ruler === 'yuanshu') makeWar(st, f, 'yuanshu');
      if (opt === 'guard') { const a = largest(st, f); if (a) a.morale = Math.max(0, a.morale - 15); return; }
      if (rand(st) >= 0.7) return;
      const F = st.facs[f];
      const z = char(st, 'zhangfei'); if (z && z.fac === f) z.loyalty = Math.max(0, z.loyalty - 5);
      const take = st.counties.filter((c) => c.jun === 'xiapi' && c.owner === f).map((c) => c.id);
      const tun = st.facs.lvbu.capital;
      for (const id of take) transfer(st, id, 'lvbu');
      transfer(st, tun, f);
      st.facs.lvbu.capital = 'xiapi';
      if (!owns(st, f, F.capital)) F.capital = owns(st, f, 'pengcheng') ? 'pengcheng' : tun;
      rel(st, f, 'lvbu').opinion -= 40;
      st.flags.xiapiLost = true;
      log(st, '吕布袭取下邳，刘备还屯小沛');
      say(st, '吕布夺徐州', '刘备在淮河一带抵御袁术，张飞守下邳，与下邳相曹豹内斗。吕布乘虚夺了下邳，俘虏刘备妻儿。刘备退守小沛，与吕布讲和。', '吕布');
    },
    ai: () => 'trust',
  },
  // —— 建安元年：辕门射戟 ——
  {
    id: 'h_yuanmen',
    who: (st) => (ruledBy(st, 'lvbu') === 'lvbu' && st.flags.xiapiLost ? 'lvbu' : null),
    when: (st) => within(st, T(196, 0), T(198, 0)) && !!ruledBy(st, 'liubei') && alive(st, 'yuanshu') && rel(st, 'yuanshu', ruledBy(st, 'liubei')!).war,
    make: () => ({ title: '辕门射戟', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st, f) => {
      const L = ruledBy(st, 'liubei')!;
      endWar(st, 'yuanshu', L, 8);
      st.facs[f].prestige += 10;
      log(st, '吕布辕门射戟，解刘备之围');
      say(st, '辕门射戟', '袁术派纪灵等率步骑三万攻打小沛的刘备。吕布屯在小沛西南，请纪灵、刘备一同饮酒，让人在营门竖起一支戟，说：“诸位看我射那戟上的小枝，一箭射中，诸位就各自罢兵；射不中，再去决战。”一箭正中小枝，众将大惊：“将军真是天威！”次日又一同宴饮，然后各自退兵。', '吕布', ['袁术与刘备罢兵（停战 8 季）']);
    },
  },
  // —— 建安元年：张济之死，张绣据宛 ——
  {
    id: 'h_zhangji',
    who: (st) => {
      const c = char(st, 'zhangjiz');
      return c && c.status === 'active' && c.fac !== st.player && alive(st, c.fac) && active(st, 'zhangxiu', c.fac) && st.facs[c.fac].ruler !== 'zhangjiz' ? c.fac : null;
    },
    when: (st) => within(st, T(196, 0), T(197, 3)) && !alive(st, 'zhangxiu') && ['none', 'han', 'liubiao', 'dong'].includes(county(st, 'nanyang').owner) && county(st, 'nanyang').owner !== st.player,
    make: () => ({ title: '张济之死', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st, f) => {
      kill(st, char(st, 'zhangjiz')!, '中流矢而死', true);
      const from = ['none', 'han', 'liubiao', f];
      const sites = ['nanyang', 'bowang'].filter((id) => from.includes(county(st, id).owner) && county(st, id).owner !== st.player);
      const ok = raise(st, ZHANGXIU, {
        sites, from, officers: ['jiaxu', 'hucheer'], armies: [['zhangxiu', 'zhangxiu', 'nanyang', 3, 3, 0]],
        allies: alive(st, 'liubiao') && st.player !== 'liubiao' ? ['liubiao'] : [],
      });
      if (!ok) return;
      log(st, '张济中流矢死，从子张绣领其众，屯宛城');
      say(st, '张绣据宛', '张济从关中领兵进入荆州地界，攻打穰城时中流箭而死。侄子张绣接管其部众，屯驻宛城，与刘表联合，贾诩为他出谋划策。', '张绣');
    },
  },
  // —— 建安二年：宛城之变 ——
  {
    id: 'h_wancheng',
    who: (st) => (ruledBy(st, 'zhangxiu') === 'zhangxiu' ? ruledBy(st, 'caocao') : null),
    when: (st, f) => within(st, T(196, 2), T(199, 3)) && (touches(st, f, 'zhangxiu') || rel(st, f, 'zhangxiu').war) && seatsOf(st, 'zhangxiu') <= 3 && !rel(st, f, 'zhangxiu').ally,
    make: (st) => ({
      title: '宛城', portrait: '张绣',
      body: `你南征张绣，大军到了淯水，张绣率众投降。张济的遗孀邹氏颇有姿色，左右告诉了你；你又用金子收买张绣的猛将胡车儿，张绣听说后又疑又惧。${active(st, 'jiaxu', 'zhangxiu') ? '贾诩在张绣帐下。' : ''}`,
      options: [
        { id: 'zou', label: '纳张济之妻邹氏（演义）', effects: ['七成可能：张绣夜袭，典韦死战营门，曹昂让马救父而死，主力折损三成，名望 −10', '三成可能：张绣真心归附，为你附庸'] },
        { id: 'li', label: '严整军纪，厚待张绣', effects: ['胜算六成：张绣归附，为你附庸', '四成可能：贾诩劝张绣复叛，主力折损两成'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      const a = st.armies.find((x) => x.gen === 'caocao') ?? largest(st, f);
      const betray = rand(st) < (opt === 'zou' ? 0.7 : 0.4);
      if (!betray) {
        endWar(st, f, 'zhangxiu', 0);
        st.facs.zhangxiu.overlord = f; st.facs.zhangxiu.vassalSince = st.turn;
        rel(st, f, 'zhangxiu').opinion = Math.max(rel(st, f, 'zhangxiu').opinion, 30);
        log(st, `张绣降${F.name}`);
        if (f !== st.player) say(st, '张绣归降', `${F.name}南征，张绣举众归降。`, '张绣');
        return;
      }
      makeWar(st, f, 'zhangxiu');
      hurtPct(a, opt === 'zou' ? 0.3 : 0.2);
      if (a) a.morale = Math.max(0, a.morale - 20);
      if (opt === 'zou') {
        F.prestige = Math.max(0, F.prestige - 10);
        for (const [id, how] of [['dianwei', '死战于营门'], ['caoang', '让马救父，战死于宛城']] as const) { const c = char(st, id); if (c && c.status === 'active' && c.fac === f) kill(st, c, how, false, 'zhangxiu'); }
      }
      log(st, '张绣复叛，夜袭曹营于宛城');
      if (f !== st.player) say(st, '宛城之变', '曹操南征张绣，张绣降而复叛，用贾诩之计夜袭曹营。典韦死守营门，曹操长子曹昂把马让给父亲而战死，曹操只身逃脱。', '典韦');
    },
    ai: () => 'zou',
  },
  // —— 建安二年：袁术称帝 ——
  {
    id: 'h_chengdi',
    who: (st) => ruledBy(st, 'yuanshu'),
    when: (st, f) => within(st, T(197, 0), T(199, 0)) && st.facs[f].rank < 3 && st.flags.emperor !== 'gone' && (st.flags.yuxi === f || st.turn >= T(197, 2)) && seatsOf(st, f) >= 2,
    make: (st, f) => ({
      title: '称帝', portrait: '袁术',
      body: `${st.flags.yuxi === f ? '你得传国玉玺，' : ''}又认为预言“代汉者当涂高”说的就是自己，想要称帝。主簿阎象进谏：“当年周朝从后稷到文王，世代积德，已据天下三分之二，仍臣服于殷商。您家虽世代显赫，比不上周朝之盛；汉室虽衰，也不像殷纣那般暴虐。”`,
      options: [
        { id: 'di', label: '即皇帝位，国号仲', effects: ['称帝：大义 −30，天下各家好感 −30', '各家可以“讨伐僭逆”为由来攻', '盟友多半与你绝交'] },
        { id: 'no', label: '从阎象之谏', effects: ['大义 +5'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt !== 'di') { F.legit = Math.min(100, F.legit + 5); return; }
      F.rank = 3; F.title = '仲'; F.name = '仲';
      F.legit = Math.max(0, F.legit - 30);
      for (const o of Object.keys(st.facs)) {
        if (o === f || !st.facs[o].alive) continue;
        const r = rel(st, f, o);
        r.opinion -= 30;
        if (r.ally && rand(st) < 0.7) { r.ally = false; log(st, `${facName(st, o)}与袁术绝交`); }
      }
      for (const o of Object.values(st.facs)) if (o.overlord === f && rand(st) < 0.5) o.overlord = undefined;
      log(st, '袁术僭号称帝于寿春，国号仲');
      if (f !== st.player) say(st, '袁术称帝', '袁术认为预言“代汉者当涂高”说的就是自己，又得了传国玉玺，便在寿春称帝，国号仲，设置百官，祭祀天地。他越发奢侈，后宫数百人都穿绫罗绸缎，士卒却挨冻受饿，江淮一带十室九空，甚至人吃人。孙策与他断交。', '袁术', ['可以“讨伐僭逆”为由向袁术宣战']);
    },
    ai: () => 'di',
  },
  // —— 建安四年：袁术之死 ——
  {
    id: 'h_yuanshu_end',
    who: (st) => (ruledBy(st, 'yuanshu') === 'yuanshu' && st.player !== 'yuanshu' ? 'yuanshu' : null),
    when: (st) => within(st, T(198, 3), T(200, 3)) && st.facs.yuanshu.rank === 3,
    make: () => ({ title: '袁术之死', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st, f) => {
      const to = [ruledBy(st, 'caocao'), ruledBy(st, 'sunce'), ruledBy(st, 'sunquan')].find((o) => o && o !== st.player && touches(st, o, f))
        ?? [ruledBy(st, 'caocao'), ruledBy(st, 'sunce'), ruledBy(st, 'sunquan')].find((o) => o && touches(st, o, f));
      const ys = char(st, 'yuanshu')!;
      if (to) { mergeInto(st, f, to); kill(st, ys, '呕血而死', true); }
      else kill(st, ys, '呕血而死');
      log(st, '袁术众叛亲离，呕血而死');
      say(st, '袁术之死', `袁术称帝之后，越发奢侈，部众离散，想北上投奔袁谭，被刘备、朱灵拦住去路，只得退回寿春。走到江亭，坐在破床上，向厨下讨一碗蜜水，却连蜂蜜也没有。他长叹：“我袁术竟落到这般地步！”吐血一斗多而死。${to ? `其部曲地盘尽归${facName(st, to)}。` : ''}`, '袁术');
    },
  },
  // —— 建安三年：水淹下邳 ——
  {
    id: 'h_xiapi_siege',
    who: (st) => (ruledBy(st, 'lvbu') === 'lvbu' ? ruledBy(st, 'caocao') : null),
    when: (st, f) => within(st, T(197, 3), T(200, 3)) && touches(st, f, 'lvbu') && seatsOf(st, 'lvbu') <= 4 && !rel(st, f, 'lvbu').ally && rel(st, f, 'lvbu').truce <= 0,
    make: (st) => ({
      title: '下邳之围', portrait: '荀攸',
      body: `吕布${st.flags.xiapiLost ? '复攻刘备于小沛，' : ''}与袁术连和，屡为边患。你亲自东征，吕布屡战屡败，退守${county(st, st.facs.lvbu.capital).name}，城池坚固，久攻不下。士卒疲惫，你想撤兵。荀攸、郭嘉进言：“吕布有勇无谋，如今三战皆败，锐气已衰……”于是掘开泗水、沂水灌城。`,
      options: [
        { id: 'flood', label: '决泗、沂之水灌城', effects: ['与吕布开战（若未开战）', '胜算八成：侯成、宋宪、魏续缚陈宫，开城降；吕布被擒，其地尽归你', '失手则主力士气 −20'] },
        { id: 'back', label: '士卒疲敝，还师', effects: ['无事'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt !== 'flood') return;
      makeWar(st, f, 'lvbu');
      if (rand(st) >= 0.8) { const a = largest(st, f); if (a) a.morale = Math.max(0, a.morale - 20); log(st, '曹操围下邳不克'); return; }
      const lb = char(st, 'lvbu')!;
      for (const id of ['chengong', 'gaoshun']) { const c = char(st, id); if (c && c.status === 'active' && c.fac === 'lvbu') { moveChar(st, id, 'free'); c.status = 'captive'; c.fac = 'lvbu'; c.captor = f; c.capturedAt = st.turn; } }
      for (const id of ['houcheng', 'songxian', 'weixu']) if (active(st, id, 'lvbu')) moveChar(st, id, f);
      lb.status = 'captive'; lb.captor = f; lb.capturedAt = st.turn;
      for (const a of st.armies) if (a.gen === 'lvbu') a.gen = undefined;
      for (const c of countiesOf(st, 'lvbu')) transfer(st, c.id, f);
      for (const a of st.armies.filter((x) => x.fac === 'lvbu')) a.fac = f;
      const L = st.facs.lvbu;
      L.alive = false;
      for (const c of st.chars) if (c.fac === 'lvbu' && c.status === 'active') { c.fac = 'none'; c.status = 'free'; }
      for (const k of Object.keys(st.rels)) if (k.split('|').includes('lvbu')) { st.rels[k].war = false; st.rels[k].ally = false; }
      log(st, '曹操水淹下邳，吕布部将缚陈宫出降，吕布被擒');
      if (f !== st.player) say(st, '水淹下邳', '曹操掘开泗水、沂水灌下邳。一个多月后，吕布部将侯成、宋宪、魏续绑了陈宫，率众出降。吕布登上白门楼，见围困已急，只好投降。', '吕布');
    },
    ai: () => 'flood',
  },
  // —— 建安三年：白门楼 ——
  {
    id: 'h_baimen',
    who: (st) => { const c = char(st, 'lvbu'); return c && c.status === 'captive' && c.captor && alive(st, c.captor) ? c.captor : null; },
    when: (st) => early(st),
    make: (st, f) => {
      const liu = active(st, 'liubei', f) || (!!ruledBy(st, 'liubei') && allied(st, f, ruledBy(st, 'liubei')!));
      return {
        title: '白门楼', portrait: '吕布',
        body: `吕布兵败被擒，被绑到白门楼下。吕布说：“绑得太紧了，松一松吧。”又说：“您最担心的不过是我吕布，如今我已服了，天下再无可忧。您统领步兵，让我统领骑兵，平定天下不在话下。”${liu ? '刘备在旁进言：“您没看见他是怎么对待丁原和董卓的吗！”吕布瞪着他说：“这大耳贼最不可信！”' : ''}`,
        options: [
          { id: 'kill', label: '缢杀吕布', effects: ['吕布身死', '陈宫、高顺不肯降，从容赴死', '张辽可以招降'] },
          { id: 'use', label: '释其缚，令将骑兵', effects: ['吕布归降：忠诚很低，有野心', '名望 −5，大义 −5', '张辽随之归降'] },
        ],
      };
    },
    apply: (st, f, opt) => {
      const F = st.facs[f];
      const lb = char(st, 'lvbu')!;
      const bring = (id: string) => { const c = char(st, id); if (c && c.status !== 'dead' && c.fac !== st.player && (c.status === 'free' || (c.status === 'captive' && c.captor === f) || c.fac === 'lvbu')) moveChar(st, id, f); };
      if (opt === 'use') {
        if (st.facs.lvbu?.alive && st.facs.lvbu.ruler === 'lvbu') mergeInto(st, 'lvbu', f);
        moveChar(st, 'lvbu', f); lb.loyalty = 40;
        F.prestige = Math.max(0, F.prestige - 5); F.legit = Math.max(0, F.legit - 5);
        bring('zhangliao');
        log(st, `${F.name}释吕布之缚，用为骑将`);
        return;
      }
      for (const id of ['chengong', 'gaoshun']) { const c = char(st, id); if (c && c.status !== 'dead' && (c.fac === 'lvbu' || (c.status === 'captive' && c.captor === f))) kill(st, c, '不降，从容赴死', false, f); }
      bring('zhangliao');
      kill(st, lb, '缢杀于白门楼', false, f);
      log(st, '吕布、陈宫、高顺死于白门楼');
      if (f !== st.player) say(st, '白门楼', `吕布兵败被擒，缚至白门楼下，请降，愿为${F.name}统领骑兵。最终被缢杀，陈宫、高顺不降而死。张辽归降。`, '吕布');
    },
    ai: () => 'kill',
  },
  // —— 建安四年：易京之战 ——
  {
    id: 'h_yijing',
    who: (st) => {
      const g = ruledBy(st, 'gongsunzan');
      return ruledBy(st, 'yuanshao') === 'yuan' && g && g !== st.player && rel(st, 'yuan', g).war ? 'yuan' : null;
    },
    when: (st) => { const g = ruledBy(st, 'gongsunzan')!; return within(st, T(197, 2), T(200, 3)) && touches(st, 'yuan', g) && (seatsOf(st, g) <= 4 || seatsOf(st, 'yuan') >= 2 * seatsOf(st, g)); },
    make: () => ({
      title: '易京', portrait: '公孙瓒',
      body: '公孙瓒修筑易京，望楼成千，囤粮三百万斛，自以为“兵法上说百座楼不可攻”。他的儿子公孙续向黑山张燕求救，密使却落在你手里。你四面围城，挖地道直通楼下，先用木柱撑住，挖到一半便放火烧柱，楼台随即倒塌，一步步逼近中心。',
      options: [
        { id: 'dig', label: '掘地道，攻易京', effects: ['公孙瓒自焚而死，其地尽归你', '名望 +15'] },
        { id: 'wait', label: '围而不攻', effects: ['无事'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt !== 'dig') return;
      const G = ruledBy(st, 'gongsunzan')!;
      mergeInto(st, G, f);
      kill(st, char(st, 'gongsunzan')!, '于易京引火自焚', false, f);
      st.facs[f].prestige += 15;
      log(st, '袁绍破易京，公孙瓒自焚');
      if (f !== st.player) say(st, '易京之战', '袁绍围攻易京，挖地道直通楼下，望楼接连倒塌。公孙瓒自知必败，杀了姐妹妻儿，然后放火自焚。幽州尽归袁绍。', '公孙瓒');
    },
    ai: () => 'dig',
  },
  // —— 建安四年冬：张绣听贾诩之言降曹 ——
  {
    id: 'h_zhangxiu_jiang',
    who: (st) => (ruledBy(st, 'zhangxiu') === 'zhangxiu' && ruledBy(st, 'caocao') ? 'zhangxiu' : null),
    when: (st) => within(st, T(199, 2), T(201, 0)) && !!ruledBy(st, 'yuanshao') && rel(st, ruledBy(st, 'yuanshao')!, ruledBy(st, 'caocao')!).war,
    make: () => ({ title: '张绣降曹', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st) => {
      const C = ruledBy(st, 'caocao')!;
      mergeInto(st, 'zhangxiu', C);
      const zx = char(st, 'zhangxiu'); if (zx) zx.loyalty = Math.max(zx.loyalty, 70);
      log(st, '张绣用贾诩之计，举众降曹');
      say(st, '张绣降曹', '袁绍遣使招揽张绣，贾诩当众对使者说：“回去告诉袁绍，亲兄弟都容不下，还能容得下天下豪杰吗？”又劝张绣投曹：“袁强曹弱，我们兵少，投袁必不受重视；曹公兵少，得了我们必然欢喜。况且曹公志在天下，必会放下私怨，向四海昭示恩德。”张绣听从，率众降曹。', '贾诩', [`张绣的地盘兵马并入${facName(st, C)}`]);
    },
  },
  // —— 建安四年：袁绍南征（官渡之战前夜） ——
  {
    id: 'h_guandu',
    who: (st) => (ruledBy(st, 'yuanshao') === 'yuan' && ruledBy(st, 'caocao') && ruledBy(st, 'caocao') !== 'yuan' ? 'yuan' : null),
    when: (st) => { const C = ruledBy(st, 'caocao')!; return within(st, T(199, 1), T(200, 3)) && !rel(st, 'yuan', C).war && touches(st, 'yuan', C) && seatsOf(st, 'yuan') >= 8; },
    make: (st) => ({
      title: '南征许都', portrait: '陈琳',
      body: `${alive(st, 'gongsunzan') ? '' : '公孙瓒既灭，'}你据有河北，兵马数十万，挑选精兵十万、战马万匹，准备南攻许都。沮授劝谏：“刚打完公孙瓒，连年用兵，百姓疲惫……应先派人向天子报捷，让百姓休养种田；若曹操阻拦使者，就上表指责他隔绝朝廷，再进驻黎阳，慢慢经营河南，三年之内，大事可定。”郭图、审配却说：“以您的神武，统领河北强兵，讨伐曹操易如反掌。”陈琳已写好讨曹檄文。`,
      options: [
        { id: 'go', label: '尽起大军，南下决战', effects: ['与曹操开战', '名望 +5', '曹操屯兵官渡：守方 +15%（8 季）'] },
        { id: 'slow', label: '用沮授持久之策（幻想）', effects: ['暂不开战', '务农逸民：粮 +15%（12 季）', '沮授忠诚 +10'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      const C = ruledBy(st, 'caocao')!;
      if (opt === 'slow') { addBuff(st, F, 'yimin', '务农逸民', { grain: 0.15 }, 12); const j = char(st, 'jushou'); if (j) j.loyalty = Math.min(100, j.loyalty + 10); return; }
      if (rel(st, f, C).ally) rel(st, f, C).ally = false;
      makeWar(st, f, C);
      F.prestige += 5;
      addBuff(st, st.facs[C], 'guandu', '屯兵官渡', { def: 0.15 }, 8);
      log(st, '袁绍发檄讨曹，大军南下');
      say(st, '袁绍南征', '袁绍挑选精兵十万、战马万匹，准备攻打许都，陈琳写檄文历数曹操罪状。曹操进军黎阳，分兵守官渡，与袁绍相持。', '袁绍', [`${facName(st, C)}屯兵官渡：守方 +15%（8 季）`]);
    },
    ai: () => 'go',
  },
  // —— 建安四年：煮酒论英雄 ——
  {
    id: 'h_zhujiu',
    who: (st) => (ruledBy(st, 'caocao') ? ruledBy(st, 'liubei') : null),
    when: (st, f) => within(st, T(197, 2), T(199, 3)) && !rel(st, f, ruledBy(st, 'caocao')!).war && (st.facs[f].overlord === ruledBy(st, 'caocao') || allied(st, f, ruledBy(st, 'caocao')!) || rel(st, f, ruledBy(st, 'caocao')!).opinion >= 20),
    make: (st, f) => ({
      title: '煮酒论英雄', portrait: '曹操',
      body: `${st.facs[f].overlord === ruledBy(st, 'caocao') ? '你依附曹操，在后园种菜，隐藏锋芒。' : '你去许都朝见天子，曹操以厚礼相待。'}一日，曹操邀你青梅煮酒，谈论天下英雄。你说了袁术、袁绍、刘表、孙策、刘璋，都被曹操一笑置之。曹操先指你，又指自己：“当今天下英雄，只有你和我曹操罢了！袁绍之辈，不值一提。”你一听，手中筷子不觉掉在地上。恰好天降大雨，雷声大作……`,
      options: [
        { id: 'lei', label: '“圣人云迅雷风烈必变，良有以也。”', effects: ['借雷掩饰：曹操不再疑你', '名望 +5'] },
        { id: 'zhi', label: '坦然受之', effects: ['名望 +10', '曹操对你心生忌惮：好感 −20'] },
      ],
    }),
    apply: (st, f, opt) => {
      const C = ruledBy(st, 'caocao')!;
      if (opt === 'zhi') { st.facs[f].prestige += 10; rel(st, f, C).opinion -= 20; }
      else st.facs[f].prestige += 5;
      st.flags.zhujiu = opt;
      log(st, '曹操与刘备青梅煮酒论英雄');
      if (f !== st.player && C === st.player) say(st, '煮酒论英雄', '你邀刘备青梅煮酒，谈论天下英雄，说：“当今天下英雄，只有你和我罢了。”刘备一听，筷子掉在地上，恰好雷声大作，他从容俯身拾起，说：“这一声雷，竟有如此威力。”', '刘备');
    },
    ai: () => 'lei',
  },
  // —— 建安四年冬：衣带诏 ——
  {
    id: 'h_yidai',
    who: (st) => (ruledBy(st, 'caocao') && st.flags.emperor === ruledBy(st, 'caocao') ? ruledBy(st, 'liubei') : null),
    when: (st, f) => within(st, T(199, 0), T(200, 3)) && !rel(st, f, ruledBy(st, 'caocao')!).war,
    make: () => ({
      title: '衣带诏', portrait: '董承',
      body: '车骑将军董承说受了天子藏在衣带中的密诏，要诛杀曹操，与长水校尉种辑、将军吴子兰、王子服等人密谋，邀你共举大事。',
      options: [
        { id: 'join', label: '受诏讨贼', effects: ['与曹操开战：大义 +10', '若依附曹操则就此自立', '董承等多半事泄被杀'] },
        { id: 'no', label: '事不可为，婉拒', effects: ['大义 −5'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      const C = ruledBy(st, 'caocao')!;
      if (opt !== 'join') { F.legit = Math.max(0, F.legit - 5); return; }
      if (F.overlord === C) F.overlord = undefined;
      makeWar(st, f, C);
      F.legit = Math.min(100, F.legit + 10);
      const dc = char(st, 'dongcheng');
      if (dc && dc.status === 'active' && dc.fac === C && rand(st) < 0.8) kill(st, dc, '谋泄被诛，夷三族', false, C);
      log(st, '董承受衣带诏谋诛曹操，刘备起兵响应');
      say(st, '衣带诏', `车骑将军董承说受了天子藏在衣带中的密诏，与种辑、吴子兰、王子服及${F.name}密谋诛杀曹操。${dc?.status === 'dead' ? '事情泄露，董承等人被灭三族。' : ''}${F.name}起兵反曹。`, '董承');
    },
    ai: () => 'join',
  },
];

/** 吕布袭兖州里用到：吕布还能不能另立门户 */
export { lvbuLoose };
