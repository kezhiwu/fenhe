// 提醒：眼下该管的事。一条规则只看一件事，各写各的；地图左上那一排图标就照这张单子排。
// 添一条提醒，在 RULES 里添一个函数即可：没事返回 null，有事说清是什么、点了去哪里。
import { EN } from '../../i18n/lang';
import { learnTree } from '../../i18n/trees';
import { armiesOf } from '../../engine/core/armies';
import { EST, EST_IDS, TIER_NAME, tierOf } from '../../engine/core/estdata';
import { HOLD } from '../../engine/core/rules';
import type { Faction, GameState } from '../../engine/core/types';
import { dq, hz, men, odds, q, sgn } from '../../engine/core/units';
import { ageOf, atWar, char, countiesOf, county, facName, junSites, size } from '../../engine/core/util';
import { power, rankTitle, total } from '../../engine/world/facts';
import { heirCandidates } from '../../engine/world/family';
import { neighbors } from '../../engine/world/map';
import { glutDrag, glutOf } from '../../engine/world/hold';
import { bondOf, strayOf, strays, subsOf } from '../../engine/world/liege';
import { netOn, netWith, waryOf, warySet, whyNotJoin } from '../../engine/world/wary';
import { slotsOpen } from '../../engine/econ/ideas';
import { ledger } from '../../engine/econ/ledger';
import { idleCities } from '../../engine/econ/tend';
import { whyWork, workCost, WORKS } from '../../engine/econ/works';
import { canRankUp } from '../../engine/people/life';
import { causes } from '../../engine/realm/cause';
import { closings } from '../../engine/realm/closing';
import { merging, mergeStall } from '../../engine/realm/liege';
import { rivalPicks } from '../../engine/realm/rival';
import { brewing } from '../../engine/realm/settle';
import { forgeables, whyForge } from '../../engine/realm/spy';
import { STRAIN, strainOf } from '../../engine/realm/strain';
import { whyWoo, wooOdds } from '../../engine/realm/woo';
import { atRisk, monthsLeft, treeState, waitingNow } from '../../engine/tree/run';
import { dueEvent, dueEvents } from '../../engine/tales/pace';
import { counselText } from '../../engine/ai/counsel';
import type { Jump } from './desk';

export interface Alert {
  icon: string; tone: 'bad' | 'warn' | 'info';
  h: string; b?: string; rows?: [string, string][];
  n?: number; // 几件；一件以上才写在图标角上
  to: Jump; // 点了去哪里
}
type Rule = (st: GameState, F: Faction) => Alert | Alert[] | null;

const RULES: Rule[] = [
  /* 待决事件 */ (st) => {
    const ev = dueEvent(st);
    return ev ? { icon: 'report', tone: 'bad', h: '待决事件', b: ev.title, n: dueEvents(st).length, to: { to: 'event' } } : null;
  },
  /* 包围网：防着本方的；没有网，就看有几家将满五十 */ (st, F) => {
    const n = netOn(st, F.id), row = (o: string): [string, string] => [facName(st, o), `戒心 ${Math.round(waryOf(st, F.id, o))}`];
    if (n) return { icon: 'eye', tone: 'bad', h: n.war !== undefined ? `${hz(n.by.length)}家共讨本方` : n.warn !== undefined ? '各方将于下季同时出兵' : `${hz(n.by.length)}家结网共防本方`, b: '攻击其中一方，其余各方一同应战。可逐一遣使解释、归还故土，使其退出。见[[net|包围网]]。', rows: n.by.slice(0, 8).map(row), n: n.by.length, to: { to: 'sheet', id: 'diplo' } };
    const L = warySet(st, F.id, 35).filter((x) => !whyNotJoin(st, x.o, F.id, 35));
    return L.length >= 2 ? { icon: 'eye', tone: 'warn', h: `${hz(L.length)}家对本方戒心已深`, b: '[[wary|戒心]]满 50 者达三家，即可能结成[[net|包围网]]。暂缓取地、遣使解释、归还故土均可使其消退。', rows: L.slice(0, 8).map((x) => row(x.o)), n: L.length, to: { to: 'sheet', id: 'diplo' } } : null;
  },
  /* 身在网中 */ (st, F) => {
    const n = netWith(st, F.id);
    return n && n.war !== undefined ? { icon: 'ally', tone: 'info', h: `各方共讨${facName(st, n.on)}`, b: '本方在[[net|包围网]]中。', rows: n.by.filter((o) => o !== F.id).map((o) => [facName(st, o), n.head === o ? '盟主' : '']), to: { to: 'fac', id: n.on } } : null;
  },
  /* 内忧 */ (st, F) => {
    const v = F.strain ?? 0;
    return v >= STRAIN.heed - 5 ? { icon: 'order', tone: v >= 65 ? 'bad' : 'warn', h: `内忧 ${Math.round(v)}`, b: '[[strain|内忧]]过深，边远郡县将截留赋税，外镇将领可能据地自立。可于决议中[[feng|分封]]一方。', rows: strainOf(st, F.id).parts.map((p) => [p.label, sgn(p.v)]), to: { to: 'sheet', id: 'decide' } } : null;
  },
  /* 附庸离心，或归并停顿 */ (st, F) => {
    const L = strayers(st, F.id), brew = L.find((s) => bondOf(st, s)?.brew !== undefined), x = brew ?? L[0], stuck = merging(st, F.id).map((s) => ({ s, why: mergeStall(st, F.id, s) })).filter((y) => y.why);
    if (x) return { icon: 'county', tone: brew ? 'bad' : 'warn', h: brew ? `${facName(st, x)}已有反状` : L.length > 1 ? `${hz(L.length)}家附庸离心` : `${facName(st, x)}离心`, b: '[[stray|离心]]满 50 的附庸不随本方出兵，贡赋减半，并可能举兵自立。可减轻[[dues|贡赋]]或遣使抚慰。', rows: L.slice(0, 8).map((s) => [facName(st, s), `离心 ${Math.round(strayOf(st, s))}`]), n: L.length, to: { to: 'fac', id: x } };
    return stuck.length ? { icon: 'merge', tone: 'warn', h: `归并${facName(st, stuck[0].s)}一事停顿`, b: '见[[annex|归并]]。', rows: stuck.map((y) => [facName(st, y.s), y.why!]), n: stuck.length, to: { to: 'fac', id: stuck[0].s } } : null;
  },
  /* 民变将起 */ (st, F) => {
    const L = brewing(st, F.id).sort((a, b) => (b.riot ?? 0) - (a.riot ?? 0));
    return L.length ? { icon: 'war', tone: 'bad', h: `${L.map((c) => c.name).slice(0, 3).join('、')}将生民变`, b: '满 100 即起事。增派驻军、赈济百姓、任命太守均可平息。见[[riot|民变]]。', rows: L.slice(0, 8).map((c) => [c.name, `民变 ${Math.round(c.riot!)}`]), n: L.length, to: { to: 'city', id: L[0].id } } : null;
  },
  /* 未治之地过多 */ (st, F) => {
    const g = glutOf(st, F.id);
    return g.k > HOLD.ease ? { icon: 'county', tone: 'warn', h: '未治之地过多', b: '官吏不敷分派，各地民心下降，内忧上升。编户完成之前，宜暂缓取地。见[[glut|未治之地]]。', rows: [['未治之地', `${Math.round(g.k * 100)}%`], ['各地民心', `−${glutDrag(g.k)}`]], to: { to: 'sheet', id: 'realm' } } : null;
  },
  /* 献策 */ (st) => (st.counsels ?? []).flatMap((_, i): Alert[] => {
    const cs = counselText(st, i);
    return cs ? [{ icon: 'report', tone: 'info', h: `${cs.role}献策`, b: `${cs.by.name}提出一项建议，待裁定。`, to: { to: 'counsel', i } }] : [];
  }),
  /* 军令 */ (st) => st.decree ? { icon: 'swords', tone: 'info', h: `军令：攻取${county(st, st.decree.t).name}`, b: `${hz(Math.max(0, st.decree.until - st.turn + 1))}季之内攻下，名望 +100；逾期名望 −50。`, to: { to: 'city', id: st.decree.t } } : null,
  /* 存粮将尽 */ (st, F) => {
    const net = total(ledger(st, F.id).grain);
    return grainShort(F, net) ? { icon: 'grain', tone: 'bad', h: `存粮仅支${hz(Math.max(0, Math.floor(F.grain / -net * 3)))}个月`, b: `存粮 ${q('grain', F.grain, true)}，每月 ${dq('grain', net / 3, true)}。宜减少[[relief|赈济]]、裁减驻军或[[trade_grain|籴]]粮。`, to: { to: 'res', id: 'grain' } } : null;
  },
  /* 方略未定 */ (_, F) => F.research ? null : { icon: 'sci', tone: 'warn', h: '方略未定', b: '学正在积累，可选择一项[[tech|方略]]研究。', to: { to: 'sheet', id: 'tech' } },
  /* 闲置之城 */ (st, F) => {
    const L = st.auto ? [] : idleCities(st, F.id);
    return L.length ? { icon: 'prod', tone: 'warn', h: `${hz(L.length)}城闲置，无营建`, b: '点击安排营建，亦可在城中托付太守办理。', rows: L.slice(0, 8).map((c) => [c.name, '']), n: L.length, to: { to: 'city', id: L[0].id } } : null;
  },
  /* 理念空席 */ (_, F) => {
    const n = slotsOpen(F) - F.groups.length;
    return n > 0 ? { icon: 'policy', tone: 'info', h: `理念空缺${hz(n)}席`, b: '可选择一组[[idea|理念]]放入空槽。', n, to: { to: 'sheet', id: 'idea' } } : null;
  },
  /* 危机 */ (st, F) => {
    named(F);
    const L = atRisk(st, F.id), S = treeState(st, F.id);
    return L.length ? { icon: 'war', tone: 'bad', h: `危机：${L[0].name}`, b: '期限之内须达成所列条件，否则承受代价。点开[[mission|任务]]查看。', rows: L.map((n) => [n.name, `余 ${monthsLeft(st, S.risk[n.id].till)} 个月`]), n: L.length, to: { to: 'sheet', id: 'mission' } } : null;
  },
  /* 可推行的任务 */ (st, F) => {
    named(F);
    const L = treeState(st, F.id).run ? [] : waitingNow(st, F.id);
    return L.length ? { icon: 'mission', tone: 'info', h: '有任务可以推行', b: '前置与条件均已满足，可在[[mission|任务]]中选择一项推行。', rows: L.slice(0, 6).map((n) => [n.name, '']), n: L.length, to: { to: 'sheet', id: 'mission' } } : null;
  },
  /* 无主将之军 */ (st, F) => {
    const L = armiesOf(st, F.id).filter((a) => !a.gen && size(a) >= 3);
    return L.length ? { icon: 'person', tone: 'info', h: `${hz(L.length)}军无主将`, rows: L.slice(0, 6).map((a) => [county(st, a.loc).name, men(size(a)) + '人']), n: L.length, to: { to: 'army', id: L[0].id } } : null;
  },
  /* 有离去之意 */ (st, F) => {
    const L = st.chars.filter((c) => c.fac === F.id && c.status === 'active' && c.loyalty < 30 && F.ruler !== c.id);
    return L.length ? { icon: 'order', tone: 'bad', h: `${L.length > 1 ? L[0].name + '等' + hz(L.length) + '人' : L[0].name}有离去之意`, b: '[[loyalty|忠诚]]低于 20 时可能出走或投敌。可赏赐、加官或宴饮群臣。', rows: L.slice(0, 6).map((c) => [c.name, '忠诚 ' + Math.round(c.loyalty)]), n: L.length, to: { to: 'sheet', id: 'chars' } } : null;
  },
  /* 被围之城 */ (st, F) => {
    const L = countiesOf(st, F.id).filter((c) => c.siege && c.siege.p > 0);
    return L.length ? { icon: 'swords', tone: 'bad', h: `${L.map((c) => c.name).slice(0, 3).join('、')}被围`, rows: L.slice(0, 6).map((c) => [c.name, `围城 ${Math.round(c.siege!.p * 100)}%`]), n: L.length, to: { to: 'city', id: L[0].id } } : null;
  },
  /* 可招抚之处 */ (st, F) => {
    if (F.woo || F.court) return null;
    const near = new Set(countiesOf(st, F.id).flatMap((c) => neighbors(c.id)));
    const L = [...near].filter((id) => county(st, id).owner === 'none' && !whyWoo(st, F.id, id)).map((id) => ({ id, p: wooOdds(st, F.id, id).p })).filter((x) => x.p >= 0.45).sort((a, b) => b.p - a.p);
    return L.length ? { icon: 'gift', tone: 'info', h: `可招抚${county(st, L[0].id).name}${L.length > 1 ? `等${hz(L.length)}处` : ''}`, rows: L.slice(0, 6).map((x) => [county(st, x.id).name, odds(x.p)]), n: L.length, to: { to: 'city', id: L[0].id } } : null;
  },
  /* 客居 */ (st, F) => F.guest ? { icon: 'hall', tone: 'info', h: `客居${facName(st, F.guest.host)}`, b: `宾主之谊 ${Math.round(F.guest.trust)}。点击查看可否辞行、自立或反客为主。`, to: { to: 'fac', id: F.guest.host } } : null,
  /* 可进位 */ (st, F) => canRankUp(st, F.id) ? { icon: 'prestige', tone: 'info', h: `可进位为${rankTitle(F.id, F.rank + 1)}`, b: '见[[rank|爵位]]。', to: { to: 'sheet', id: 'decide' } } : null,
  /* 眼线够深，可以造作名目：对方手里还没有本方能宣称的地方时才提醒 */ (st, F) => {
    const L = Object.keys(F.ring ?? {}).filter((o) => !atWar(st, F.id, o) && !whyForge(st, F.id, o) && !causes(st, F.id, o).some((x) => x.k === 'jun')).map((o) => ({ o, x: forgeables(st, F.id, o)[0] }));
    return L.length ? { icon: 'ledger', tone: 'info', h: `可宣称${L[0].x.name}`, b: '眼线已足，可[[forge|造作名目]]，以为[[cb|出师之名]]。', rows: L.map(({ o, x }) => [facName(st, o), x.name]), n: L.length, to: { to: 'fac', id: L[0].o } } : null;
  },
  /* 名目将满 */ (st, F) => {
    const L = Object.entries(F.forged ?? {}).map(([j, till]) => ({ c: junSites(st, j).find((c) => c.owner !== F.id), n: till - st.turn })).filter((x) => x.c && x.n > 0 && x.n <= 6).sort((a, b) => a.n - b.n);
    return L.length ? { icon: 'hourglass', tone: 'warn', h: `宣称${L[0].c!.junName}的名目将满`, b: '[[forge|造作]]的名目十年有效，逾期须重新造作。', rows: L.map((x) => [x.c!.junName, `余${hz(x.n)}季`]), n: L.length, to: { to: 'city', id: L[0].c!.id } } : null;
  },
  /* 尚无宿敌 */ (st, F) => {
    if (F.rivals?.length || F.overlord || F.court) return null;
    const L = rivalPicks(st, F.id).slice(0, 6), mine = power(st, F.id);
    return L.length ? { icon: 'star', tone: 'info', h: '尚未认定宿敌', b: '可认定至多三家[[rival|宿敌]]。压过宿敌可得[[vigor|声势]]，但双方好感难以恢复。', rows: L.map((o) => [facName(st, o), `军力为本方 ${Math.round((power(st, o) / Math.max(1, mine)) * 100)}%`]), to: { to: 'sheet', id: 'diplo' } } : null;
  },
  /* 可兴大役 */ (st, F) => {
    const L = F.work ? [] : WORKS.filter((W) => !whyWork(st, F.id, W) && F.coin > workCost(st, F.id, W).coin * 0.7);
    return L.length ? { icon: 'wonder', tone: 'info', h: '府库充盈，可兴大役', rows: L.slice(0, 6).map((W) => [W.name, q('coin', workCost(st, F.id, W).coin)]), b: '见[[works|国之大役]]。', to: { to: 'sheet', id: 'works' } } : null;
  },
  /* 可以收官；归降不作提醒，要归降自去决议页 */ (st) => {
    const L = st.over ? [] : closings(st).filter((c) => c.ok && c.id !== 'submit');
    return L.length ? { icon: 'flag', tone: 'info', h: `可以收官：${L[0].name}`, b: '见[[closing|收官]]。亦可继续游戏。', to: { to: 'sheet', id: 'decide' } } : null;
  },
  /* 尚未立嗣 */ (st, F) => {
    const r = char(st, F.ruler), age = r ? ageOf(st, r) : 0;
    return r && age >= 50 && !heirCandidates(st, F.id, r.id).length ? { icon: 'person', tone: 'warn', h: `主公年${hz(age)}，尚未立嗣`, b: '主公去世后若无人可继，由众将推举，大义大幅下降。见[[heir|储君]]。', to: { to: 'sheet', id: 'decide' } } : null;
  },
  /* 集团不满 */ (_, F) => {
    const tier = (g: (typeof EST_IDS)[number]) => tierOf(F.estates![g]!.app);
    const L = F.estates ? EST_IDS.filter((g) => tier(g) === 'angry' || tier(g) === 'rebel') : [];
    return L.length ? { icon: 'hall', tone: L.some((g) => tier(g) === 'rebel') ? 'bad' : 'warn', h: L.map((g) => `${EST[g].name}${TIER_NAME[tier(g)]}`).join('、'), rows: L.map((g) => [EST[g].name, '好感 ' + sgn(F.estates![g]!.app)]), b: '见[[estates|世家豪族]]。', n: L.length, to: { to: 'sheet', id: 'court' } } : null;
  },
  /* 民心不稳 */ (st, F) => {
    const L = countiesOf(st, F.id).filter((c) => c.order < 30);
    return L.length ? { icon: 'relief', tone: 'warn', h: `${hz(L.length)}郡民心不稳`, rows: L.slice(0, 8).map((c) => [c.name, '民心 ' + Math.round(c.order)]), b: '[[order|民心]]低于 30 时产出大减，敌国可施招降。', n: L.length, to: { to: 'city', id: L[0].id } } : null;
  },
];

/** 离心已深的附庸，最深的在前 */
const strayers = (st: GameState, f: string) => subsOf(st, f).filter((s) => strays(st, s)).sort((a, b) => strayOf(st, b) - strayOf(st, a));
/** 照眼下的进出，存粮支不过五季 */
export const grainShort = (F: Faction, net: number) => net < 0 && F.grain + net * 5 < 0;
/** 英文界面：任务的名字先译好 */
const named = (F: Faction) => { if (EN) learnTree(F.id); };

const list = (x: Alert | Alert[] | null) => (x ? (Array.isArray(x) ? x : [x]) : []);
export const RULE_COUNT = RULES.length;
/** 单看第几条规则 */
export const ruleAt = (st: GameState, i: number): Alert[] => list(RULES[i](st, st.facs[st.player]));
/** 从头看一遍 */
export const alertsOf = (st: GameState): Alert[] => RULES.flatMap((_, i) => ruleAt(st, i));
