// 人物的生老病死与登场、主公继承；称公称王称帝、天子；依附（附庸）关系
import { keepFaces } from './genface';
import { q } from './units';
import { neighbors as adj } from './map';
import { mod } from './mods';
import { RULES as R } from './rules';
import type { Character, County, FacId, Faction, GameState } from './types';
import { ageOf, atWar, char, countiesOf, county, facName, log, rand, rel, scoreOf, surnameOf, tale, yearOf } from './util';
import { refreshName } from './names';
import { TRIBE } from '../data/tribes';
import { APART, apart, power } from './diplo';

export const RANK_NAME = ['州牧', '公', '王', '帝'];
/** 这些主公志在天下，不会请降为附庸 */
export const PROUD = new Set(['caocao', 'yuanshao', 'liubei', 'sunce', 'sunquan', 'liubiao', 'liuzhang', 'caopi', 'yuanshang', 'yuantan']);

// —— 人物 ——
export function vacate(st: GameState, id: string) {
  for (const a of st.armies) if (a.gen === id) a.gen = undefined;
  for (const c of st.counties) if (c.governor === id) c.governor = undefined;
  for (const F of Object.values(st.facs)) {
    if (F.advisor === id) F.advisor = undefined;
    if (F.steward === id) F.steward = undefined;
    if (F.heir === id) F.heir = undefined;
  }
}

/** 人物死去（病逝、战死、被杀）。主公死了就接着办继承 */
export function kill(st: GameState, ch: Character, how = '病逝', silent = false, by?: FacId) {
  if (ch.status === 'dead' || ch.status === 'unborn') return;
  const wasRuler = (ch.status === 'active' || ch.status === 'captive') && st.facs[ch.fac]?.ruler === ch.id && st.facs[ch.fac].alive;
  const f = ch.fac;
  ch.status = 'dead';
  ch.captor = undefined;
  vacate(st, ch.id);
  const age = ageOf(st, ch);
  if (!silent && !wasRuler && (ch.lead + ch.war + ch.wit + ch.pol >= 52 || f === st.player)) log(st, `${ch.name}${how}${age > 0 ? `，年${age}` : ''}`);
  if (by) bloodFeud(st, ch, by);
  if (wasRuler) succession(st, f, ch.id, how);
}

/** 主公的骨肉、义子、结义兄弟死在谁手里，就和谁结下血仇 */
export function bloodFeud(st: GameState, victim: Character, by: FacId) {
  for (const F of Object.values(st.facs)) {
    if (!F.alive || F.id === by || !st.facs[by]?.alive) continue;
    const R0 = char(st, F.ruler);
    if (!R0 || R0.id === victim.id) continue;
    const tie = victim.sworn === R0.id ? '结义兄弟' : victim.father === R0.id ? '爱子' : R0.father === victim.id ? '先父'
      : victim.adopted === R0.id ? '义子' : victim.father && victim.father === R0.father ? '兄弟' : null;
    if (!tie) continue;
    F.revenge = by;
    log(st, `${R0.name}闻${tie}${victim.name}死于${facName(st, by)}之手，誓报此仇`);
    if (F.id === st.player) {
      st.pending.push({
        id: 'n' + st.nextId++, def: 'notice', title: '血仇', portrait: victim.name,
        body: `${tie}${victim.name}死于${facName(st, by)}之手。${R0.name}悲恸不已，誓报此仇。`,
        options: [{ id: 'ok', label: '此仇不共戴天', effects: [`对${facName(st, by)}宣战有“复仇”理由，不耗大义`, '复仇之战中全军士气不易低落'] }],
      });
    }
  }
}

/** 到了年份的人物登场：先随父亲，再投去向的势力，再看所在郡县的主人，都没有就在野 */
/** 登场时追随某人（马氏兄弟随诸葛亮出仕刘备，街亭、挥泪斩马谡才有着落） */
const FOLLOW: Record<string, string> = { masu: 'zhugeliang', maliang: 'zhugeliang' };
export function debut(st: GameState, ch: Character) {
  const fa = char(st, ch.father);
  const lead = char(st, FOLLOW[ch.id]);
  let to: FacId = 'none';
  if (fa && (fa.status === 'active') && st.facs[fa.fac]?.alive) to = fa.fac;
  else if (lead && lead.status === 'active' && st.facs[lead.fac]?.alive) to = lead.fac;
  else if (ch.hint?.startsWith('free:')) { const w = ch.hint.slice(5); if (w) ch.loc = w; }
  else if (ch.hint && st.facs[ch.hint]?.alive) to = ch.hint;
  else if (ch.hint && st.counties.some((c) => c.id === ch.hint)) {
    const o = county(st, ch.hint).owner;
    if (st.facs[o]?.alive) to = o;
    else ch.loc = ch.hint;
  }
  ch.fac = to;
  ch.status = to === 'none' ? 'free' : 'active';
  ch.loyalty = Math.max(30, Math.min(95, 60 + ch.loyMod / 2 + (fa && to === fa.fac ? 20 : 0)));
  if (to === st.player) log(st, fa && to === fa.fac ? `${ch.name}长成，随父出仕` : `${ch.name}前来投效`);
  else if (to === 'none' && ch.lead + ch.war + ch.wit + ch.pol >= 50) log(st, `名士${ch.name}在野，可以征辟`);
}

/** 这几位的死由史实事件处理（事件触发前、且仍在其位时不会随机病逝） */
const SCRIPTED: Record<string, [string, 'ruler' | 'active']> = {
  yuanshao: ['yuanshao_death', 'ruler'], sunce: ['sunce_death', 'ruler'], liubiao: ['liubiao_death', 'ruler'],
  liubei: ['baidi', 'ruler'], zhugeliang: ['wuzhang', 'active'],
  hanfu: ['h_jizhou', 'ruler'], qiaomao: ['h_dongjun', 'ruler'], liudai: ['h_yanzhou', 'ruler'], baoxin: ['h_qingzhoubing', 'ruler'],
  sunjian: ['h_xianshan', 'ruler'], dongzhuo: ['h_lianhuan', 'ruler'], wangyun: ['h_lianhuan', 'active'], liuyu: ['h_liuyu', 'ruler'],
  taoqian: ['h_sanrang', 'ruler'], gongsunzan: ['h_yijing', 'ruler'], lvbu: ['h_baimen', 'active'], dianwei: ['h_wancheng', 'active'], caoang: ['h_wancheng', 'active'],
  zhangjiz: ['h_zhangji', 'active'], yuanshu: ['h_yuanshu_end', 'ruler'],
  liuyan: ['hj_mu', 'active'], // 188 年废史立牧、出为益州牧之前不死
};
function scriptedHold(st: GameState, ch: Character): boolean {
  const s = SCRIPTED[ch.id];
  if (!s || st.fired.includes(s[0])) return false;
  const year = yearOf(st.turn);
  if (year > ch.dies + 3) return false; // 事件迟迟不来，就不再等
  // 184 年开局：天下分裂之前，日后要自立一方的人先不病逝（否则桥瑁一死，东郡成了无主之地）
  if (s[1] === 'ruler' && st.scenario === '184' && !st.fired.includes('hj_liebu')) return true;
  if (ch.status !== 'active') return false;
  return s[1] === 'active' ? ch.fac !== 'none' : st.facs[ch.fac]?.ruler === ch.id;
}
/** 每年春天：老去、病逝、登场 */
export function lifeTick(st: GameState) {
  if ((st.turn - 1) % 4 !== 0) return;
  const year = yearOf(st.turn);
  for (const ch of st.chars) {
    if (ch.status === 'unborn') {
      if ((ch.debut ?? 9999) <= year) debut(st, ch);
      continue;
    }
    if (ch.status === 'dead') continue;
    if (scriptedHold(st, ch)) continue;
    const age = year - ch.born;
    // 史实卒年前后病逝；之前只有很小的意外
    let p = year >= ch.dies ? 0.55 : year === ch.dies - 1 ? 0.15 : 0.002 + (age >= 65 ? 0.01 : 0);
    if (year >= ch.dies && age >= 75) p = 0.8;
    if (p > 0 && rand(st) < p) kill(st, ch, '病逝');
  }
  generics(st);
  births(st);
  keepFaces(st);
  // 汉帝：建安三十九年（234 年）前后寿终
  if (st.flags.emperor && st.flags.emperor !== 'gone' && year >= 234 && rand(st) < 0.5) {
    st.flags.emperor = 'gone';
    log(st, '汉帝驾崩，汉祚遂绝');
  }
}

// —— 继承 ——
export function heirCandidates(st: GameState, f: FacId, rulerId: string): Character[] {
  const F = st.facs[f];
  const ok = (c: Character | undefined) => !!c && c.status === 'active' && c.fac === f && c.id !== rulerId;
  const out: Character[] = [];
  const h = char(st, F.heir);
  if (ok(h)) out.push(h!);
  const ruler = char(st, rulerId);
  const sons = st.chars.filter((c) => ok(c) && c.father === rulerId).sort((a, b) => a.born - b.born);
  // 未成年的儿子（五岁以上）也能嗣位，由重臣辅政
  const year = yearOf(st.turn);
  const kids = st.chars.filter((c) => c.status === 'unborn' && c.father === rulerId && c.born <= year - 5).sort((a, b) => a.born - b.born);
  const adopted = st.chars.filter((c) => ok(c) && c.adopted === rulerId).sort((a, b) => a.born - b.born);
  const brothers = ruler?.father ? st.chars.filter((c) => ok(c) && c.father === ruler.father).sort((a, b) => a.born - b.born) : [];
  for (const c of [...sons, ...kids, ...adopted, ...brothers]) if (!out.includes(c)) out.push(c);
  return out;
}
export function succession(st: GameState, f: FacId, oldId: string, how: string) {
  const F = st.facs[f];
  if (!F?.alive) return;
  const kin = heirCandidates(st, f, oldId);
  let next = kin[0];
  let kind: 'heir' | 'son' | 'kin' | 'minister' = 'kin';
  if (next) kind = next.id === F.heir ? 'heir' : next.father === oldId || next.adopted === oldId ? 'son' : 'kin';
  const old = char(st, oldId);
  if (!next && f !== st.player && !TRIBE[f] && (F.minor || seats(st, f) <= 2)) {
    // 小势力无嗣：部众举州归附盟友或交好的邻居
    const to = absorber(st, f);
    if (to) { absorb(st, f, to, old?.name ?? '主公', how); return; }
  }
  if (!next) {
    // 无子嗣：多半从宗族里过继一位，少数时候由重臣接掌
    const best = st.chars.filter((c) => c.status === 'active' && c.fac === f && c.id !== oldId)
      .sort((a, b) => (b.lead + b.wit + b.pol + b.loyalty / 4) - (a.lead + a.wit + a.pol + a.loyalty / 4))[0];
    if (best && (TRIBE[f] || best.lead + best.wit + best.pol >= 48 || rand(st) < 0.3)) { next = best; kind = 'minister'; }
    else { next = genChar(st, f, { surname: old ? surnameOf(old.name) : undefined, age: 28, kin: old?.father }); next.note = '宗族子弟'; kind = 'kin'; }
  }
  if (!next) {
    // 无人可继：宗族里找一个远支
    next = genChar(st, f, { surname: old ? surnameOf(old.name) : undefined, age: 30 });
    next.note = '宗族远支';
    kind = 'minister';
  }
  if (TRIBE[f] && kind === 'minister') kind = 'kin'; // 部族推举酋豪，本是常事
  if (TRIBE[f] && next.id.startsWith('g')) next.name = TRIBE[f].chief;
  const child = next.status === 'unborn';
  if (child) { next.status = 'active'; next.fac = f; next.note = '幼主'; }
  F.ruler = next.id;
  F.heir = undefined;
  F.revenge = undefined;
  vacate(st, next.id);
  refreshName(st, F);
  next.loyalty = 100;
  st.flags[`reign_${f}`] = st.turn;
  // 幼主即位而先主没有托孤：众臣推最有才望的一位辅政
  const young = ageOf(st, next) < 18;
  if (young && !st.chars.some((c) => c.status === 'active' && c.fac === f && c.regent === next!.id)) {
    const g = st.chars.filter((c) => c.status === 'active' && c.fac === f && c.id !== next!.id && c.loyalty >= 40)
      .sort((a, b) => b.wit + b.pol + b.loyalty / 10 - a.wit - a.pol - a.loyalty / 10)[0];
    if (g) { g.regent = next.id; tale(st, g, `受众臣推举，辅佐幼主${next.name}`); log(st, `${g.name}受推辅政`); }
  }
  const legitLoss = { heir: 3, son: 8, kin: 12, minister: 25 }[kind] + (child ? 5 : 0);
  F.legit = Math.max(0, F.legit - legitLoss);
  if (kind === 'minister') F.prestige = Math.max(0, F.prestige - 15);
  for (const c of st.chars) if (c.status === 'active' && c.fac === f && c.id !== next.id && c.regent !== next.id) c.loyalty = Math.max(0, c.loyalty - (kind === 'minister' ? 15 : 6));
  if (TRIBE[f] && next.name === old?.name) log(st, `${old.name}${how}，部众另立新主`);
  else log(st, `${old?.name ?? '主公'}${how}，${next.name}${kind === 'minister' ? '被众人推举' : ''}继位`);
  if (f === st.player) {
    const n = next.name, tail = child ? `年方${ageOf(st, next)}岁，由重臣辅政` : '主持大局';
    const how2 = { heir: `依遗命，${n}继位，${tail}。`, son: `${n}以长子身份继位，${tail}。`, kin: `${n}以宗亲身份继位，${tail}。`, minister: `无嗣可立，众将推举${n}继位，${tail}。` }[kind];
    st.pending.push({
      id: 'n' + st.nextId++, def: 'notice', title: `${old?.name ?? '主公'}${how}`, portrait: n,
      body: `${old?.name ?? '主公'}${how}。${how2}`,
      options: [{ id: 'ok', label: '继承大业', effects: [`大义 −${legitLoss}`, kind === 'minister' ? '名望 −15，部下忠诚 −15' : '部下忠诚 −6'] }],
    });
  }
}
/** 小势力主公死后谁来接收：宗主，或实力最强的盟友。光是交好的邻居不算 */
function absorber(st: GameState, f: FacId): FacId | null {
  const F = st.facs[f];
  if (F.overlord && st.facs[F.overlord]?.alive) return F.overlord;
  return Object.values(st.facs).filter((o) => o.alive && o.id !== f && !o.rebel && !o.court && rel(st, f, o.id).ally)
    .sort((a, b) => countiesOf(st, b.id).length - countiesOf(st, a.id).length)[0]?.id ?? null;
}
/** 小势力无嗣而散：宗主全盘接收；盟友只接得到治所一郡，其余城池各自为主 */
export function absorb(st: GameState, f: FacId, to: FacId, oldName: string, how: string) {
  const F = st.facs[f], T0 = st.facs[to];
  const whole = F.overlord === to;
  const home = county(st, F.capital)?.jun;
  const goes = (id: string) => whole || county(st, id).jun === home;
  for (const c of countiesOf(st, f)) { c.owner = goes(c.id) ? to : 'none'; c.queue = []; c.siege = undefined; c.captured = st.turn; if (c.owner === 'none') { c.core = 'none'; c.governor = undefined; } }
  st.armies = st.armies.filter((a) => a.fac !== f || goes(a.loc));
  for (const a of st.armies) if (a.fac === f) { a.fac = to; a.order = { k: 'hold' }; a.dest = undefined; }
  for (const ch of st.chars) if (ch.fac === f && ch.status === 'active') { ch.fac = to; ch.loyalty = Math.min(ch.loyalty, 65); }
  for (const ch of st.chars) if (ch.status === 'captive' && ch.captor === f) ch.captor = to;
  T0.grain += Math.max(0, F.grain) * (whole ? 1 : 0.5); T0.coin += Math.max(0, F.coin) * (whole ? 1 : 0.5);
  F.alive = false; F.overlord = undefined; F.guest = undefined;
  for (const k of Object.keys(st.rels)) if (k.split('|').includes(f)) { st.rels[k].war = false; st.rels[k].ally = false; }
  for (const o of Object.values(st.facs)) if (o.overlord === f) o.overlord = to;
  log(st, `${oldName}${how}，无嗣可立，${F.name}旧部奉印绶归附${T0.name}`);
  if (to === st.player) {
    st.pending.push({
      id: 'n' + st.nextId++, def: 'notice', title: `${F.name}来归`, portrait: oldName,
      body: `${oldName}${how}，膝下无人可继。其部将、属吏商议之后，奉印绶、图籍来投。${whole ? '' : '只是别处守将未必都听他们的，除了治所一带，其余城池各自闭门观望。'}`,
      options: [{ id: 'ok', label: '收其印绶，善待旧部', effects: whole ? [`${F.name}的地盘、兵马、人物并入本方`] : [`得${F.name}治所一郡和旧部人物`, '其余城池无主，可招抚，可攻取'] }],
    });
  }
}
/** 无人可继：势力瓦解，城池归附宗主或成无主之地 */
export function collapse(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (!F?.alive) return;
  const heir = F.overlord && st.facs[F.overlord]?.alive ? F.overlord : 'none';
  for (const c of countiesOf(st, f)) { c.owner = heir; c.governor = undefined; c.queue = []; c.captured = st.turn; c.siege = undefined; }
  for (const a of st.armies.filter((x) => x.fac === f)) { if (heir !== 'none') a.fac = heir; }
  st.armies = st.armies.filter((a) => a.fac !== f);
  F.alive = false;
  for (const ch of st.chars) if (ch.fac === f && ch.status === 'active') { ch.fac = 'none'; ch.status = 'free'; }
  for (const k of Object.keys(st.rels)) if (k.split('|').includes(f)) { st.rels[k].war = false; st.rels[k].ally = false; }
  for (const o of Object.values(st.facs)) if (o.overlord === f) o.overlord = undefined;
  log(st, `${F.name}后继无人，势力瓦解`);
}

// —— 称公称王称帝 ——
/** 国号：史实上建过号的家系用史实国号（魏、汉、吴、燕、仲、晋）；其余按汉代封国惯例，用都城所在郡国的名字（魏郡→魏、渤海→渤海） */
const AVOID = new Set(['魏', '汉', '吴', '燕', '仲', '晋', '秦', '赵', '齐', '鲁', '梁', '楚', '韩', '越', '宋', '卫', '郑', '陈']);
const junState = (j: string) => { const n = j.replace(/(郡|尹|国)$/, ''); return !n || '东西南北上'.includes(n) ? j : n; };
export function stateName(st: GameState, f: FacId): string {
  const F = st.facs[f];
  if (F.title) return F.title;
  const cap = county(st, F.capital);
  const ruler = char(st, F.ruler);
  const want: string[] = [];
  if (f === 'cao') want.push('魏');
  if (f === 'liubei' || ruler?.id === 'liubei' || ruler?.father === 'liubei') want.push('汉');
  if (f === 'sunce') want.push('吴');
  if (f === 'gongsundu') want.push('燕');
  if (f === 'yuanshu') want.push('仲');
  if (f === 'chenwang') want.push('陈'); // 汉陈国
  if (TRIBE[f] && F.fixed) want.push(F.fixed); // 鲜卑王、南匈奴单于
  if (ruler?.name.startsWith('司马')) want.push('晋');
  // 史实国号留给史实家系，战国旧名也不用；别家取都城或治下大郡的郡名（袁绍据邺，称“渤海”而不称“魏”“赵”）
  const seatsOwn = countiesOf(st, f).filter((c) => c.kind === 'seat').sort((a, b) => b.pop - a.pop);
  const juns = [...(cap ? [cap] : []), ...seatsOwn].map((c) => junState(c.junName)).filter((n) => !AVOID.has(n));
  want.push(...juns);
  want.push(ruler ? surnameOf(ruler.name) : '新');
  const used = new Set(Object.values(st.facs).filter((o) => o.alive && o.id !== f && o.title).map((o) => o.title));
  return want.find((n) => !used.has(n)) ?? want[0];
}

// —— 无名之辈：史实人物渐渐凋零后，各家仍有人可用 ——
const SURN = '王李张刘陈杨赵黄周吴徐孙胡朱高林何郭马罗梁宋郑谢韩唐冯于董萧程曹袁邓许傅沈曾彭吕苏卢蒋蔡贾丁魏薛叶阎余潘杜戴夏钟汪田任姜范方石姚谭廖邹熊金陆郝孔白崔康毛邱秦江史顾侯邵孟龙万段雷钱汤尹黎易常武乔贺赖龚文';
const GIVEN = ['宏', '安', '平', '靖', '康', '和', '泰', '肃', '嘉', '昭', '彦', '纂', '綝', '翊', '震', '恪', '质', '谦', '隆', '奋', '规', '整', '颙', '充', '浚', '辅', '弼', '统', '基', '绪'];
export function genChar(st: GameState, f: FacId, opts: { surname?: string; kin?: string; age?: number } = {}): Character {
  const year = yearOf(st.turn);
  const r = () => rand(st);
  const sur = opts.surname ?? SURN[Math.floor(r() * SURN.length)];
  const name = sur + GIVEN[Math.floor(r() * GIVEN.length)];
  const age = opts.age ?? 22 + Math.floor(r() * 15);
  const ch: Character = {
    id: 'g' + st.nextId++, name, fac: f, status: 'active', loyalty: 65,
    lead: 5 + Math.floor(r() * 9), war: 5 + Math.floor(r() * 9), wit: 5 + Math.floor(r() * 9), pol: 5 + Math.floor(r() * 9),
    loyMod: Math.floor(r() * 15), born: year - age, dies: year - age + 55 + Math.floor(r() * 20), traits: [], father: opts.kin,
    note: opts.kin ? '宗亲' : '郡中举荐',
  };
  st.chars.push(ch);
  return ch;
}
function generics(st: GameState) {
  for (const F of Object.values(st.facs)) {
    if (!F.alive) continue;
    if (TRIBE[F.id]) { tribesman(st, F); continue; }
    const n = st.chars.filter((c) => c.status === 'active' && c.fac === F.id).length;
    const want = Math.max(3, Math.ceil(seats(st, F.id) * 0.6));
    if (n < want && rand(st) < 0.6) {
      const ruler = char(st, F.ruler);
    const ch = genChar(st, F.id, rand(st) < 0.3 && ruler ? { surname: surnameOf(ruler.name) } : {});
      if (F.id === st.player) log(st, `郡中举荐${ch.name}（统${ch.lead} 武${ch.war} 谋${ch.wit} 政${ch.pol}）`);
    }
  }
}
/** 部族不出郡中举荐之人：帐下空了，才有一位无名小帅出头 */
function tribesman(st: GameState, F: Faction) {
  if (st.chars.some((c) => c.status === 'active' && c.fac === F.id && c.id !== F.ruler) || rand(st) > 0.5) return;
  const ch = genChar(st, F.id);
  ch.name = TRIBE[F.id].minor;
  ch.note = '部中推举';
  ch.lead = Math.min(12, ch.lead + 1); ch.war = Math.min(14, ch.war + 2); ch.pol = Math.min(9, ch.pol);
}
/** 主公添丁：二十到五十岁、儿子不满三个的主公，每年约两成可能得子，十六岁出仕 */
function births(st: GameState) {
  const year = yearOf(st.turn);
  for (const F of Object.values(st.facs)) {
    if (!F.alive) continue;
    const R0 = char(st, F.ruler);
    if (!R0 || TRIBE[F.id]) continue;
    const age = year - R0.born;
    if (age < 20 || age > 50) continue;
    const sons = st.chars.filter((c) => c.father === R0.id && c.status !== 'dead').length;
    if (sons >= 3 || rand(st) > 0.18) continue;
    const ch = genChar(st, F.id, { surname: surnameOf(R0.name), kin: R0.id, age: 0 });
    ch.status = 'unborn'; ch.fac = 'none'; ch.debut = year + 16; ch.hint = F.id; ch.note = `${R0.name}之子`;
    if (F.id === st.player) log(st, `${R0.name}喜得一子，取名${ch.name}`);
  }
}
export const seats = (st: GameState, f: FacId) => countiesOf(st, f).filter((c) => c.kind === 'seat').length;
export interface RankReq { label: string; ok: boolean }
export function rankUpReqs(st: GameState, f: FacId): { to: number; reqs: RankReq[]; cost: number } | null {
  const F = st.facs[f];
  if (!F || F.rank >= 3 || F.overlord) return null;
  const to = F.rank + 1;
  // 称帝：汉帝尚在时要 32 郡；汉亡后 16 郡即可争正统
  const hanGone = st.flags.emperor === 'gone' || Object.values(st.facs).some((o) => o.alive && o.rank === 3);
  const need = [[18, 140, 50], [26, 200, 55], [hanGone ? 16 : 32, 260, 60]][F.rank];
  // 汉帝尚在而不在自己手里：自立为公为王没有诏命，大义要求更高
  const noEdict = to < 3 && st.flags.emperor && st.flags.emperor !== 'gone' && st.flags.emperor !== f;
  if (noEdict) need[2] += 10;
  const n = seats(st, f);
  const reqs: RankReq[] = [
    { label: `据有 ${need[0]} 个郡（现 ${n}）`, ok: n >= need[0] },
    { label: `名望 ${q('prestige', need[1])}（现 ${q('prestige', F.prestige)}）`, ok: F.prestige >= need[1] },
    { label: `大义 ${q('legit', need[2])}${noEdict ? `（无天子诏命，多要 ${q('legit', 10)}）` : ''}（现 ${q('legit', F.legit)}）`, ok: F.legit >= need[2] },
  ];
  if (to === 3 && st.flags.emperor && st.flags.emperor !== 'gone' && st.flags.emperor !== f) reqs.push({ label: `汉帝尚在别家：称帝必遭天下共讨（大义 −${q('legit', 20)}，各家好感 −25）`, ok: true });
  return { to, reqs, cost: [30, 40, 50][F.rank] };
}
export function canRankUp(st: GameState, f: FacId): boolean {
  const r = rankUpReqs(st, f);
  return !!r && r.reqs.every((x) => x.ok);
}
export function rankUp(st: GameState, f: FacId) {
  const r = rankUpReqs(st, f);
  if (!r || !r.reqs.every((x) => x.ok)) return;
  const F = st.facs[f];
  const ruler = char(st, F.ruler);
  const nm = stateName(st, f);
  F.prestige -= r.cost;
  F.rank = r.to;
  F.title = nm;
  F.name = nm;
  if (r.to === 3) {
    if (st.flags.emperor === f) { st.flags.emperor = 'gone'; F.legit = Math.min(100, F.legit + 10); log(st, `汉帝禅位，${ruler?.name}即皇帝位，国号${nm}`); }
    else if (st.flags.emperor && st.flags.emperor !== 'gone') {
      F.legit = Math.max(0, F.legit - 20);
      for (const o of Object.keys(st.facs)) if (o !== f && st.facs[o].alive) rel(st, f, o).opinion -= 25;
      log(st, `${ruler?.name}僭号称帝，国号${nm}，天下哗然`);
    } else log(st, `${ruler?.name}即皇帝位，国号${nm}`);
  } else {
    log(st, `${ruler?.name}进位${nm}${RANK_NAME[r.to]}`);
    F.legit = Math.min(100, F.legit + 3);
  }
  for (const c of st.chars) if (c.status === 'active' && c.fac === f) c.loyalty = Math.min(100, c.loyalty + 5);
}
/** 爵位带来的加成（每级）：钱 +5%、兵源 +5%、民心 +2、忠诚 +3 */
export const rankBonus = (F: Faction | undefined) => F?.rank ?? 0;

// —— 天子 ——
/** 天子所在：许县（颍川）。谁占了天子所在的郡，天子就落到谁手里 */
export function emperorTick(st: GameState) {
  const e = st.flags.emperor;
  if (!e || e === 'gone') return;
  const at = String(st.flags.emperorAt ?? 'yingchuan');
  const o = county(st, at)?.owner;
  if (o && o !== e && st.facs[o]?.alive) {
    st.flags.emperor = o;
    log(st, `天子落入${facName(st, o)}之手`);
  }
}

// —— 依附 ——
export const subjectsOf = (st: GameState, f: FacId) => Object.values(st.facs).filter((o) => o.alive && o.overlord === f).map((o) => o.id);
/** 每季：附庸随宗主参战；心怀不满又够强的附庸自立 */
export function vassalTick(st: GameState) {
  for (const S of Object.values(st.facs)) {
    if (!S.alive || !S.overlord) continue;
    const O = st.facs[S.overlord];
    if (!O?.alive) { S.overlord = undefined; continue; }
    const r = rel(st, S.id, O.id);
    r.war = false; r.ally = false;
    // 随宗主参战
    for (const e of Object.keys(st.facs)) {
      if (e === S.id || e === O.id || !st.facs[e].alive) continue;
      if (atWar(st, O.id, e) && !atWar(st, S.id, e)) { const re = rel(st, S.id, e); re.war = true; re.since = st.turn; re.score = 0; }
    }
    // 自立
    if (S.id !== st.player) {
      const mine = countiesOf(st, S.id).length, theirs = countiesOf(st, O.id).length;
      if (r.opinion < -20 && mine > theirs * 0.5 && rand(st) < 0.2) breakFree(st, S.id);
    }
  }
}
export function breakFree(st: GameState, f: FacId) {
  const S = st.facs[f];
  if (!S?.overlord) return;
  const o = S.overlord;
  S.overlord = undefined;
  const r = rel(st, f, o);
  r.war = true; r.since = st.turn; r.score = 0; r.opinion = -60;
  log(st, `${S.name}背弃${facName(st, o)}，举兵自立`);
}
/** 小势力愿不愿意归附 */
export function vassalAcceptance(st: GameState, over: FacId, sub: FacId): { ok: boolean; why: string } {
  const A = st.facs[over], B = st.facs[sub];
  if (!A?.alive || !B?.alive) return { ok: false, why: '无效' };
  if (B.overlord) return { ok: false, why: '已有宗主' };
  if (A.overlord) return { ok: false, why: '你自己也是附庸' };
  if (sub === st.player) return { ok: false, why: '玩家' };
  if (apart(st, over, sub)) return { ok: false, why: APART };
  const ratio = countiesOf(st, over).length / Math.max(1, countiesOf(st, sub).length);
  const op = rel(st, over, sub).opinion + mod(st, A, 'opinion');
  const war = atWar(st, over, sub);
  const need = war ? 3 : 5;
  if (A.minor) return { ok: false, why: '你自己也是小势力' };
  if (B.rank >= 1) return { ok: false, why: '已称公称王，不肯屈居人下' };
  if (PROUD.has(B.ruler)) return { ok: false, why: `${char(st, B.ruler)?.name ?? ''}志在天下，不肯屈居人下` };
  if (TRIBE[sub]) {
    // 部族看的是威望、交情和兵威，不看地盘
    const k = power(st, over) / Math.max(1, power(st, sub));
    if (war) {
      const sc = scoreOf(st, over, sub);
      if (sc < 20 && k < 6) return { ok: false, why: `战争分要到 20（现 ${Math.round(sc)}），或兵势是对方的 6 倍` };
      return { ok: true, why: '兵临寨前，愿意请降归附' };
    }
    if (k < 2) return { ok: false, why: '兵势须是对方的 2 倍' };
    if (A.prestige < 40) return { ok: false, why: `名望要到 ${q('prestige', 40)}（现 ${q('prestige', A.prestige)}）` };
    if (op < 30) return { ok: false, why: `好感要到 30（现 ${Math.round(op)}）` };
    return { ok: true, why: '愿奉正朔，受印绶' };
  }
  if (ratio < need) return { ok: false, why: `地盘须是对方的 ${need} 倍（现不足 ${Math.max(1, Math.ceil(ratio))} 倍）` };
  if (war && scoreOf(st, over, sub) < 20 && ratio < 6) return { ok: false, why: `战争分要到 20（现 ${Math.round(scoreOf(st, over, sub))}）` };
  if (!war && op < 30) return { ok: false, why: `好感要到 30（现 ${Math.round(op)}）` };
  return { ok: true, why: war ? '兵临城下，愿意请降归附' : '愿意归附' };
}
export function makeVassal(st: GameState, over: FacId, sub: FacId) {
  const B = st.facs[sub];
  B.overlord = over;
  B.guest = undefined;
  B.vassalSince = st.turn;
  const r = rel(st, over, sub);
  if (r.war) { r.war = false; r.score = 0; for (const a of st.armies) if ((a.fac === over || a.fac === sub) && a.order.k === 'attack') a.order = { k: 'hold' }; }
  r.ally = false; r.opinion = Math.max(r.opinion, 20);
  for (const c of st.counties) if (c.siege && ((c.siege.by === over && c.owner === sub) || (c.siege.by === sub && c.owner === over))) c.siege = undefined;
  // 附庸退出与宗主盟友之间的战争
  for (const e of Object.keys(st.facs)) if (atWar(st, sub, e) && (e === over || st.facs[e].overlord === over)) rel(st, sub, e).war = false;
  log(st, `${B.name}归附${facName(st, over)}`);
}
/** 吞并附庸：好感够、归附满 10 季 */
export function annexReqs(st: GameState, over: FacId, sub: FacId): string | null {
  const B = st.facs[sub];
  if (B?.overlord !== over) return '不是你的附庸';
  // 部族要改设郡县，得更久、更亲
  const [term, op] = TRIBE[sub] ? [20, 55] : [12, 40];
  const left = term - (st.turn - (B.vassalSince ?? 0));
  if (left > 0) return `归附满 ${term} 季才能吞并（还差 ${left} 季）`;
  if (rel(st, over, sub).opinion < op) return `好感要到 ${op}（现 ${Math.round(rel(st, over, sub).opinion)}）`;
  if (st.facs[over].prestige < 30) return `名望不足 ${q('prestige', 30)}`;
  return null;
}
export function annex(st: GameState, over: FacId, sub: FacId) {
  if (annexReqs(st, over, sub)) return;
  st.facs[over].prestige -= 30;
  const B = st.facs[sub];
  for (const c of countiesOf(st, sub)) { c.owner = over; c.queue = []; }
  for (const a of st.armies) if (a.fac === sub) a.fac = over;
  for (const ch of st.chars) if (ch.fac === sub && ch.status === 'active') { ch.fac = over; ch.loyalty = Math.min(ch.loyalty, 60); }
  B.alive = false; B.overlord = undefined;
  for (const k of Object.keys(st.rels)) if (k.split('|').includes(sub)) { st.rels[k].war = false; st.rels[k].ally = false; }
  log(st, `${facName(st, over)}吞并了${B.name}`);
}
/** 附庸每季向宗主纳的贡（钱） */
export function tributeOf(st: GameState, sub: FacId, taxIncome: number) { return st.facs[sub]?.overlord ? Math.max(0, taxIncome * R.tributeRate) : 0; }

export const isSeat = (c: County) => c.kind === 'seat';
