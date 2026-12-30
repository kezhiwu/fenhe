// 大局里轮到自己头上的几件事：别国倾国来攻、邻国裂成两半、自家有人争位、边将和权臣、亡国之人来求兵、治下的旧国遗民举旗。
// 不认国名，中原和海外都会碰上；叫法由各国的国风去换。
import { armiesOf } from '../core/armies';
import type { FacId, GameState } from '../core/types';
import { cheng } from '../core/units';
import { ageOf, atWar, char, countiesOf, county, enemiesOf, facName, log, rand, rel, size, yearOf } from '../core/util';
import { alive, claim, type EventDef, hurtPct, moveChar } from '../world/evkit';
import { borders, isTribe, power } from '../world/facts';
import { neighbors } from '../world/map';
import { addBuff } from '../world/mods';
import { realmy } from '../world/spheres';
import { vacate } from '../world/staff';
import { kill } from '../people/life';
import { canDeclare, declareWar } from '../realm/diplo';
import { campaignCost, claimant, heading, overmighty, rise, risings, sunder, uneasy, usurp } from '../realm/grand';
import { clamp, poor } from './tribe_tales';

const yr = (st: GameState) => yearOf(st.turn);
const M = (st: GameState, f: FacId, k: number) => Math.max(20, Math.round((k * (st.facs[f].income?.coin ?? 60)) / 10) * 10);
const GR = (st: GameState, f: FacId, k: number) => Math.max(20, Math.round((k * (st.facs[f].income?.grain ?? 60)) / 10) * 10);
const legit = (st: GameState, f: FacId, v: number) => { const F = st.facs[f]; F.legit = Math.max(0, Math.min(100, F.legit + v)); };
const fame = (st: GameState, f: FacId, v: number) => { const F = st.facs[f]; F.prestige = Math.max(0, F.prestige + v); };
const loyal = (st: GameState, f: FacId, v: number) => { for (const c of st.chars) if (c.fac === f && c.status === 'active' && c.id !== st.facs[f].ruler) c.loyalty = Math.max(0, Math.min(100, c.loyalty + v)); };
const like = (st: GameState, a: FacId, b: FacId, v: number) => { const r = rel(st, a, b); r.opinion = Math.max(-100, Math.min(100, r.opinion + v)); };
const cd = (st: GameState, id: string, n: number) => st.turn - Number(st.flags[`${id}_t`] ?? -999) >= n;
const mark = (st: GameState, id: string) => { st.flags[`${id}_t`] = st.turn; };
const notice = (st: GameState, title: string, body: string, portrait?: string, effects: string[] = [], label = '确认') => st.pending.push({ id: 'n' + st.nextId++, def: 'notice', title, body, portrait, options: [{ id: 'ok', label, effects }] });
const sway = (st: GameState, f: FacId) => !st.facs[f].overlord && !st.facs[f].guest && !st.facs[f].rebel && !st.facs[f].court && (!isTribe(f) || realmy(f));
const n = (st: GameState, f: FacId) => countiesOf(st, f).length;
const invader = (st: GameState) => { const [f, t, off] = String(st.flags.gd_invade ?? '').split('|'); return f && !off && st.turn - Number(t) <= 2 ? f : null; };
/** 与来犯者接壤、又没有和它结盟的第三家 */
const helper = (st: GameState, foe: FacId, me: FacId) => Object.keys(st.facs).filter((o) => o !== me && o !== foe && alive(st, o) && sway(st, o) && borders(st, o, foe) && !atWar(st, o, me) && !rel(st, o, foe).ally && !canDeclare(st, o, foe)).sort((a, b) => power(st, b) + rel(st, b, me).opinion - power(st, a) - rel(st, a, me).opinion)[0];
const splitOf = (st: GameState) => { const [a, b, t] = String(st.flags.gd_split ?? '').split('|'); return a && st.turn - Number(t) <= 1 && alive(st, a) && alive(st, b) ? [a, b] as const : null; };

export const GRAND_TALES: EventDef[] = [
  {
    id: 'gd_invade', repeat: true,
    who: (st) => (invader(st) ? st.player : null),
    when: (st, f) => cd(st, 'gd_invade', 6) && alive(st, invader(st)!) && !atWar(st, f, invader(st)!),
    make: (st, f) => {
      mark(st, 'gd_invade');
      const e = invader(st)!, E = st.facs[e], R = char(st, E.ruler), h = helper(st, e, f), a = M(st, f, 1.5), b = M(st, f, 0.8), g = GR(st, f, 0.6), p = clamp(0.3 + rel(st, f, e).opinion / 160 + (power(st, f) / Math.max(1, power(st, e)) - 0.8) * 0.4, 0.08, 0.75);
      const way = heading(county(st, st.facs[f].capital), county(st, E.capital));
      return {
        title: '大军压境', portrait: R?.name, data: { e, a, b, g, p, h: h ?? '' },
        body: `据${way}边商队报告，${E.name}境内粮车昼夜调运，渡口船只尽被征用。${R?.name ?? '敌国之主'}已在军前誓师，集结${campaignCost(st, e).camps}营兵力，预计一季之内前锋即可抵达。`,
        options: [
          { id: 'bi', label: '坚壁清野，据城固守', effects: [`粮 −${g}`, '两年半内守备战力 +15%，城中守备 +30%', '边境各城民心 −6'], disabled: st.facs[f].grain < g ? '粮不足' : undefined },
          { id: 'xian', label: '先发制人，主动出击', effects: ['即刻开战', '全军士气 +10，一年半内进攻战力 +8%', '大义 −3'] },
          { id: 'yuan', label: h ? `以重金说动${facName(st, h)}，袭其后方` : '以重金向邻国求援', effects: h ? [`钱 −${b}`, `${facName(st, h)}很可能愿意出兵`] : ['四邻均距离过远'], disabled: h ? poor(st, f, b) : '无人可求' },
          { id: 'he', label: '遣使厚赠，请求罢兵', effects: [`钱 −${a}，名望 −8`, `${cheng(p)}把握：对方受礼退兵`], disabled: poor(st, f, a) },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const e = String(ev.data?.e), F = st.facs[f];
      if (!alive(st, e)) return;
      if (opt === 'bi') { F.grain -= Number(ev.data?.g); addBuff(st, F, 'gd_bi', '坚壁清野', { def: 0.15, garrison: 0.3 }, 10); for (const c of countiesOf(st, f)) if (neighbors(c.id).some((x) => county(st, x).owner === e)) c.order = Math.max(0, c.order - 6); return; }
      if (opt === 'xian') { legit(st, f, -3); for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 10); addBuff(st, F, 'gd_xian', '先发制人', { att: 0.08 }, 6); claim(st, f, [...new Set(countiesOf(st, e).filter((c) => neighbors(c.id).some((x) => county(st, x).owner === f)).map((c) => c.jun))].slice(0, 4)); declareWar(st, f, e); return; }
      if (opt === 'yuan') { F.coin -= Number(ev.data?.b); const h = String(ev.data?.h); if (!alive(st, h)) return; like(st, f, h, 15); if (rand(st) < 0.75 && !canDeclare(st, h, e)) { declareWar(st, h, e); notice(st, `${st.facs[h].name}出兵了`, `${st.facs[h].name}收取财物，并认为${st.facs[e].name}若得手，其后必危及自身，已出兵越过${st.facs[e].name}后方边界。`, char(st, st.facs[h].ruler)?.name); } else notice(st, '来而不至', `${st.facs[h].name}收取财物，但以兵马粮草尚未备齐为由推延出兵。`, char(st, st.facs[h].ruler)?.name); return; }
      F.coin -= Number(ev.data?.a); fame(st, f, -8); st.facs[e].coin += Number(ev.data?.a);
      if (rand(st) < Number(ev.data?.p)) { st.flags.gd_invade = `${e}|${st.turn}|off`; st.facs[e].camped = st.turn; like(st, f, e, 15); notice(st, '敌军退兵', `${st.facs[e].name}接受馈赠，大军在边境操演三日后撤回。使者报告，沿途粮车仍未卸载。`, char(st, st.facs[e].ruler)?.name); }
      else notice(st, '受礼而不退兵', `${st.facs[e].name}收下全部馈赠，仍拒绝退兵。`, char(st, st.facs[e].ruler)?.name);
    },
  },
  {
    id: 'gd_split', repeat: true,
    who: (st) => (splitOf(st) ? st.player : null),
    when: (st, f) => { const s = splitOf(st)!; return sway(st, f) && s[0] !== f && (borders(st, f, s[0]) || borders(st, f, s[1])); },
    make: (st, f) => {
      const [a, b] = splitOf(st)!, A = st.facs[a], B = st.facs[b], ra = char(st, A.ruler)?.name ?? A.name, rb = char(st, B.ruler)?.name ?? B.name, c = M(st, f, 1);
      st.flags.gd_split = '';
      const near = borders(st, f, a) ? a : b;
      return {
        title: '争立双方遣使', portrait: rb, data: { a, b, c, near },
        body: `${A.name}境内争立，两派使者同日抵达都城，分别持${ra}与${rb}的印信，均自称正统。群臣对承认何方意见不一，亦有人主张乘机夺取其边境城邑。`,
        options: [
          { id: 'jiu', label: `承认${ra}，助以钱粮平乱`, effects: [`钱 −${c}`, `${A.name}好感 +40，得以重整兵马`, '大义 +4'], disabled: poor(st, f, c) },
          { id: 'xin', label: `承认${rb}，使双方长期相持`, effects: [`钱 −${c}`, `${B.name}好感 +40，得以重整兵马`, '大义 −3'], disabled: poor(st, f, c) },
          { id: 'qu', label: '均不承认，夺取边境城邑', effects: [`宣称${facName(st, near)}边境数郡，出兵有名`, '一年半内进攻战力 +10%', '名望 −4'], disabled: atWar(st, f, near) || !canDeclare(st, f, near) || canDeclare(st, f, near)?.includes('大义') ? undefined : canDeclare(st, f, near)! },
          { id: 'kan', label: '分别款待两方使者', effects: ['处事圆通，避免得罪他人', '名望 +3'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const a = String(ev.data?.a), b = String(ev.data?.b), c = Number(ev.data?.c), F = st.facs[f];
      const help = (x: FacId, y: FacId) => { if (!alive(st, x)) return; F.coin -= c; st.facs[x].coin += c; st.facs[x].manpower += 8; for (const m of armiesOf(st, x)) m.morale = Math.min(100, m.morale + 12); like(st, f, x, 40); if (alive(st, y)) like(st, f, y, -30); addBuff(st, st.facs[x], 'gd_help', '外援', { att: 0.08, def: 0.08 }, 10); };
      if (opt === 'jiu') { help(a, b); legit(st, f, 4); } else if (opt === 'xin') { help(b, a); legit(st, f, -3); }
      else if (opt === 'qu') { const t = String(ev.data?.near); fame(st, f, -4); if (!alive(st, t)) return; claim(st, f, [...new Set(countiesOf(st, t).filter((x) => neighbors(x.id).some((y) => county(st, y).owner === f)).map((x) => x.jun))].slice(0, 6)); addBuff(st, F, 'gd_qu', '乘虚而入', { att: 0.1 }, 6); if (!atWar(st, f, t) && !canDeclare(st, f, t)) declareWar(st, f, t); }
      else fame(st, f, 3);
    },
  },
  {
    id: 'gd_zheng', repeat: true,
    who: (st) => st.player,
    when: (st, f) => { const r = Number(st.flags[`reign_${f}`] ?? -99); return sway(st, f) && st.turn - r >= 1 && st.turn - r <= 3 && Number(st.flags.gd_zheng_r ?? -1) !== r && n(st, f) >= 9 && rand(st) < 0.5; },
    make: (st, f) => {
      st.flags.gd_zheng_r = Number(st.flags[`reign_${f}`]); mark(st, 'gd_zheng');
      const c = claimant(st, f), R = char(st, st.facs[f].ruler)!, a = M(st, f, 1.2), p = clamp(0.45 + (R.wit + R.pol - 20) * 0.03 + (st.facs[f].legit - 50) / 180, 0.2, 0.85);
      return {
        title: '拒赴国丧', portrait: c.name, data: { c: c.id, a, p },
        body: `${c.name}未参加先主葬礼，称病不至，但有人目睹其在校场骑马，并传其言，称遗命真伪仅有${R.name}一人知晓。都城近日购买兵器者明显增多。`,
        options: [
          { id: 'feng', label: '先行分封一方，以安其心', effects: [`钱 −${a}`, `${c.name}忠诚 +30`, '大义 −3'], disabled: poor(st, f, a) },
          { id: 'zhao', label: '召其入都，当面对质', effects: [`${cheng(p)}把握：其人单骑入都谢罪，大义 +6`, '若失败，其人在外自立为主'] },
          { id: 'tao', label: '立即发兵讨伐', effects: ['国内分裂为两方，随即开战', '全军士气 +12，两年内进攻战力 +10%'] },
          { id: 'ren', label: '念及亲缘，不予追究', effects: ['众人忠诚 −4', '其人若有意反叛，将等待时机'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = char(st, String(ev.data?.c));
      if (!c || c.fac !== f || c.status !== 'active') return;
      const go = (k: number) => { const x = sunder(st, f, c.id, 'zheng', k); if (!x) { moveChar(st, c.id, 'free'); return; } const X = st.facs[x], at = county(st, X.capital).name; log(st, `${c.name}据${at}自立，与本国对抗`); notice(st, '一国二主', `${c.name}在${at}接受部众朝贺，使用君主仪仗，${n(st, x)}座城归附，并颁布诏书，否认本国君主的正统地位。`, c.name, [`失${n(st, x)}城`, `${X.name}与本国开战`], '发兵'); };
      if (opt === 'feng') { st.facs[f].coin -= Number(ev.data?.a); c.loyalty = Math.min(100, c.loyalty + 30); legit(st, f, -3); return; }
      if (opt === 'zhao') { if (rand(st) < Number(ev.data?.p)) { c.loyalty = Math.min(100, c.loyalty + 12); legit(st, f, 6); vacate(st, c.id); log(st, `${c.name}单骑入都谢罪`); } else go(0.34); return; }
      if (opt === 'tao') { go(0.28); for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 12); addBuff(st, st.facs[f], 'gd_tao', '讨逆', { att: 0.1 }, 8); return; }
      loyal(st, f, -4);
      if (rand(st) < 0.5) st.flags.gd_wait = `${c.id}|${st.turn}`;
    },
  },
  {
    id: 'gd_wait', repeat: true,
    who: (st) => (st.flags.gd_wait ? st.player : null),
    when: (st, f) => { const [id, t] = String(st.flags.gd_wait).split('|'), c = char(st, id); if (!c || c.fac !== f || c.status !== 'active' || st.turn - Number(t) > 24) { st.flags.gd_wait = ''; return false; } return st.turn - Number(t) >= 4 && (enemiesOf(st, f).length > 0 || st.turn - Number(t) >= 16) && rand(st) < 0.35; },
    make: (st, f) => {
      const [id] = String(st.flags.gd_wait).split('|'), c = char(st, id)!, x = sunder(st, f, id, 'zheng', 0.34);
      st.flags.gd_wait = '';
      const got = x ? n(st, x) : 0;
      return {
        title: '乘虚自立', portrait: c.name, data: { x: x ?? '' },
        body: x ? `大军在外，${c.name}乘虚起兵，占据${county(st, st.facs[x].capital).name}，${got}座城停止缴纳赋税。其檄文重申先主遗命之疑。` : `${c.name}谋划起兵，部众先行离散，其人连夜出逃。`,
        options: x ? [{ id: 'da', label: '回师平定内乱', effects: [`失去${got}城，双方开战`, '全军士气 +8'] }, { id: 'an', label: '前线不撤，分兵固守', effects: [`失去${got}城，双方开战`, '名望 +5，部下忠诚 −3'] }] : [{ id: 'ok', label: '不予追究', effects: ['名望 +3'] }],
      };
    },
    apply: (st, f, opt) => { if (opt === 'da') for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 8); else if (opt === 'an') { fame(st, f, 5); loyal(st, f, -3); } else fame(st, f, 3); },
  },
  {
    // 中原自有“边将拥兵”“权倾朝野”两件（late_tales），这里是海外的
    id: 'gd_bian', repeat: true,
    who: (st) => (realmy(st.player) ? st.player : null),
    when: (st, f) => cd(st, 'gd_bian', 30) && sway(st, f) && n(st, f) >= 14 && !!uneasy(st, f) && uneasy(st, f)!.loyalty < 70 && rand(st) < 0.1,
    make: (st, f) => {
      mark(st, 'gd_bian');
      const c = uneasy(st, f)!, arm = st.armies.find((a) => a.gen === c.id), at = arm ? county(st, arm.loc) : st.counties.find((x) => x.governor === c.id)!, a = M(st, f, 1), p = clamp(0.75 - c.loyalty / 120, 0.15, 0.7);
      return {
        title: '边远驻军之将', portrait: c.name, data: { c: c.id, a, p },
        body: `${c.name}久镇${at.name}，当地驻军唯其命是从。近来有报告称当地铸币出现其侧面像。其来信措辞恭敬，但屡次拒绝还朝。`,
        options: [
          { id: 'zhao', label: '召其还朝，授以更高虚位', effects: [`${cheng(1 - p)}把握：交出兵权，忠诚 +5`, '若失败，其人在当地自立'] },
          { id: 'shang', label: '加倍赏赐，另授头衔', effects: [`钱 −${a}`, `${c.name}忠诚 +18`], disabled: poor(st, f, a) },
          { id: 'fen', label: '分割其辖区', effects: [`${c.name}所部减少三成，归于中枢`, `${c.name}忠诚 −12`] },
          { id: 'ci', label: '遣人行刺', effects: ['六成把握：其人死于营中，部下忠诚 −4，大义 −5', '若失败，其人必反'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = char(st, String(ev.data?.c));
      if (!c || c.fac !== f || c.status !== 'active') return;
      const go = () => { const x = sunder(st, f, c.id, 'jiang', 0.26); if (x) { log(st, `${c.name}据${county(st, st.facs[x].capital).name}自立`); notice(st, '边将自立', `${c.name}受部众拥立为主，${n(st, x)}座城随之归附，并遣使通告，不再称臣。`, c.name, [`失${n(st, x)}城`, '两家开战'], '发兵'); } else moveChar(st, c.id, 'free'); };
      if (opt === 'zhao') { if (rand(st) < Number(ev.data?.p)) go(); else { vacate(st, c.id); c.loyalty = Math.min(100, c.loyalty + 5); } return; }
      if (opt === 'shang') { st.facs[f].coin -= Number(ev.data?.a); c.loyalty = Math.min(100, c.loyalty + 18); return; }
      if (opt === 'fen') { const a = st.armies.find((x) => x.gen === c.id); if (a) { st.facs[f].manpower += size(a) * 0.3; hurtPct(a, 0.3); } c.loyalty = Math.max(0, c.loyalty - 12); return; }
      if (rand(st) < 0.6) { kill(st, c, '死于帐中', false, f); loyal(st, f, -4); legit(st, f, -5); } else go();
    },
  },
  {
    id: 'gd_quan', repeat: true,
    who: (st) => (realmy(st.player) ? st.player : null),
    when: (st, f) => { const R = char(st, st.facs[f].ruler); return cd(st, 'gd_quan', 48) && sway(st, f) && n(st, f) >= 10 && !!R && !!overmighty(st, f) && rand(st) < (ageOf(st, R) < 20 || R.wit + R.pol + R.lead < 30 ? 0.12 : 0.03); },
    make: (st, f) => {
      mark(st, 'gd_quan');
      const c = overmighty(st, f)!, R = char(st, st.facs[f].ruler)!, p = clamp(0.4 + (R.wit + R.pol - 20) * 0.03 + (st.facs[f].legit - 50) / 200 - (c.wit - 12) * 0.03, 0.2, 0.85);
      return {
        title: '权臣控制宫禁', portrait: c.name, data: { c: c.id, p },
        body: `${c.name}总揽政务，文书审批与宾客进见均由其决定。宫门钥匙亦由其保管，君主出入已受限制。`,
        options: [
          { id: 'zhu', label: '于宴席间将其收捕', effects: [`${cheng(p)}把握：${c.name}伏诛，部下忠诚 +4，大义 −3`, '若失败，君主将被废黜'] },
          { id: 'jia', label: '再加尊荣，暂维安定', effects: [`${c.name}忠诚 +20`, '大义 −6，名望 −8'] },
          { id: 'fen', label: '扶植他人，以相制衡', effects: [`${c.name}忠诚 −15，解除职事`, '部下忠诚 −3，学 +10'] },
          { id: 'rang', label: '让位于权臣', effects: [`${c.name}为主`, '大义 −20', '旧臣很可能起兵讨伐'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = char(st, String(ev.data?.c));
      if (!c || c.fac !== f || c.status !== 'active') return;
      const lose = () => { const old = char(st, st.facs[f].ruler)?.name, x = usurp(st, f, c.id), rb = x ? char(st, st.facs[x].ruler) : null; log(st, `${c.name}取代${old}，自掌国政`); notice(st, `${c.name}夺取君位`, `${old}被迫迁出宫中，受到软禁。${rb ? `${rb.name}不服，据${county(st, st.facs[x!].capital).name}起兵，声称迎还旧主。` : '都城秩序如常，次日集市照开。'}`, c.name, [`此后由${c.name}主政`, '大义 −20，部下忠诚 −8', ...(x ? [`失${n(st, x)}城`] : [])], '从头收拾'); };
      if (opt === 'zhu') { if (rand(st) < Number(ev.data?.p)) { kill(st, c, '伏诛', false, f); legit(st, f, -3); loyal(st, f, 4); } else lose(); return; }
      if (opt === 'jia') { c.loyalty = Math.min(100, c.loyalty + 20); legit(st, f, -6); fame(st, f, -8); return; }
      if (opt === 'fen') { vacate(st, c.id); c.loyalty = Math.max(0, c.loyalty - 15); loyal(st, f, -3); st.facs[f].sci += 10; return; }
      lose();
    },
  },
  {
    id: 'gd_fuguo', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cd(st, 'gd_fuguo', 24) && yr(st) >= 200 && sway(st, f) && n(st, f) >= 5 && !!plea(st, f) && rand(st) < 0.08,
    make: (st, f) => {
      mark(st, 'gd_fuguo');
      const x = plea(st, f)!, O = st.facs[x.f], name = O.name, host = facName(st, x.host), a = M(st, f, 1), who = char(st, O.ruler), alive0 = who && who.status !== 'dead' && who.fac !== f;
      return {
        title: '亡国之人', portrait: alive0 ? who.name : undefined, data: { r: x.f, home: x.home.id, host: x.host, a },
        body: `一名自称${name}后裔者求见，出示${x.home.name}城门旧钥，称${host}据其故土。其人不求官职钱财，仅请借兵三营，以图复国。`,
        options: [
          { id: 'jie', label: '借兵复国，令其称臣', effects: [`钱 −${a}，兵源 −4`, `${name}在${x.home.name}复国，成为附庸`, `与${host}开战`], disabled: poor(st, f, a) ?? (st.facs[f].manpower < 4 ? '兵源不足' : atWar(st, f, x.host) || !canDeclare(st, f, x.host) || canDeclare(st, f, x.host)!.includes('大义') ? undefined : canDeclare(st, f, x.host)!) },
          { id: 'qian', label: '资助钱财，不出兵', effects: [`钱 −${a}`, `六成把握：${name}复国，感念恩义`, `${host}好感 −15`], disabled: poor(st, f, a) },
          { id: 'liu', label: '留居本国，以待时机', effects: [`宣称${x.home.name}一郡`, '名望 +4'] },
          { id: 'song', label: `绑了，送还${host}`, effects: [`${host}好感 +25`, '大义 −8'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const r = String(ev.data?.r), host = String(ev.data?.host), home = county(st, String(ev.data?.home)), a = Number(ev.data?.a), F = st.facs[f];
      if (opt === 'jie') {
        F.coin -= a; F.manpower -= 4;
        if (home.owner !== host || !rise(st, r, home, { overlord: f })) { notice(st, '复国未成', '其人率兵抵达城下，城中虽有响应，城门终未开启。'); return; }
        if (!atWar(st, f, host)) { claim(st, f, [home.jun]); if (!canDeclare(st, f, host)) declareWar(st, f, host); }
        like(st, f, r, 40);
        notice(st, `${st.facs[r].name}复起`, `${home.name}城中旧民开门相迎，故主后裔入城复位，并遣使致谢。`, char(st, st.facs[r].ruler)?.name, [`${st.facs[r].name}奉本国为宗主`, `与${facName(st, host)}开战`]);
      } else if (opt === 'qian') {
        F.coin -= a; if (alive(st, host)) like(st, f, host, -15);
        if (home.owner === host && rand(st) < 0.6 && rise(st, r, home)) { like(st, f, r, 50); notice(st, `${st.facs[r].name}复起`, `${home.name}得资助而举事，一夜之间易主。新政权致书，感谢本国的援助。`, char(st, st.facs[r].ruler)?.name); }
        else notice(st, '没有下文', '其人携资返乡，此后未再传回消息。');
      } else if (opt === 'liu') { claim(st, f, [home.jun]); fame(st, f, 4); }
      else { legit(st, f, -8); if (alive(st, host)) like(st, f, host, 25); st.flags[`rose_${r}`] = st.turn; }
    },
  },
  {
    id: 'gd_yimin', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cd(st, 'gd_yimin', 28) && yr(st) >= 201 && n(st, f) >= 12 && !!unrest(st, f) && rand(st) < 0.1,
    make: (st, f) => {
      mark(st, 'gd_yimin');
      const x = unrest(st, f)!, name = st.facs[x.f].name, a = M(st, f, 0.8), arm = armiesOf(st, f).filter((m) => m.loc === x.home.id).reduce((s, m) => s + size(m), 0), p = clamp(0.35 + arm * 0.06 + x.home.order / 250, 0.25, 0.9);
      return {
        title: '故国之思', data: { r: x.f, home: x.home.id, a, p },
        body: `${x.home.name}守吏报告，夜间有居民聚唱${name}旧歌，参与者日众，查问无人承认。集市上亦重新流通${name}的旧币。`,
        options: [
          { id: 'jian', label: '减免一年赋税，改换守吏', effects: [`钱 −${a}`, `${x.home.name}一带民心 +18`], disabled: poor(st, f, a) },
          { id: 'zhen', label: '闭城搜捕为首者', effects: [`${cheng(p)}把握：平息事态，名望 +4，当地民心 −8`, `若失败，${name}当即复国`] },
          { id: 'feng', label: `立其旧主后裔，作为藩属`, effects: [`${name}复立，奉本国为宗主`, '大义 +8，四邻好感 +8'], disabled: st.facs[f].capital === x.home.id ? '该地为本国都城' : undefined },
          { id: 'ting', label: '不加干涉', effects: [`很可能自行平息，亦有可能导致${name}复国`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const r = String(ev.data?.r), home = county(st, String(ev.data?.home)), F = st.facs[f];
      if (home.owner !== f || alive(st, r)) return;
      const go = () => { if (!rise(st, r, home)) return; const N = st.facs[r]; log(st, `${N.name}在${home.name}复起`); notice(st, `${N.name}复起`, `城中旧民夜间开启城门，${char(st, N.ruler)?.name ?? '为首的人'}入城称主，${n(st, r)}座城随之归附。`, char(st, N.ruler)?.name, [`失${n(st, r)}城`, '两家开战'], '发兵'); };
      if (opt === 'jian') { F.coin -= Number(ev.data?.a); for (const c of [home, ...neighbors(home.id).map((x) => county(st, x))]) if (c.owner === f) c.order = Math.min(100, c.order + 18); st.flags[`rose_${r}`] = st.turn - 24; return; }
      if (opt === 'zhen') { if (rand(st) < Number(ev.data?.p)) { fame(st, f, 4); home.order = Math.max(0, home.order - 8); st.flags[`rose_${r}`] = st.turn; } else go(); return; }
      if (opt === 'feng') { if (rise(st, r, home, { overlord: f, war: false })) { legit(st, f, 8); like(st, f, r, 50); for (const o of Object.keys(st.facs)) if (o !== f && o !== r && alive(st, o) && borders(st, f, o)) like(st, f, o, 8); } return; }
      if (rand(st) < 0.4) go();
    },
  },
];
/** 能来求你的亡国：占着他故土的那家与你接壤，或正与你交战 */
function plea(st: GameState, f: FacId) { return risings(st).find((x) => x.host !== f && alive(st, x.host) && borders(st, f, x.host) && !rel(st, f, x.host).ally && st.facs[x.host].overlord !== f && realmy(x.f) === realmy(f)); }
/** 自家治下最不安稳的一处旧国 */
function unrest(st: GameState, f: FacId) { return risings(st).find((x) => x.host === f && x.home.order < 72); }
