// 胜负：每季末看一次——这一家还在不在，天下归了谁，年限到没到。
import { TRIBE } from '../../data/tribes';
import { armiesOf } from '../core/armies';
import { RULES as R } from '../core/rules';
import type { GameState } from '../core/types';
import { char, countiesOf, dateOf, facName } from '../core/util';
import { realmy } from '../world/spheres';
import { blocSeats, totalSeats, unifyEnd, unifyNeed } from '../realm/closing';
import { view } from '../tree/run';

/** 天下到手了。任务书里最终结局还走得到的，先问一次：就此收局，还是接着经营，把任务书走完 */
function unified(st: GameState, aiAll = false) {
  const ask = st.flags.unify_ask, v = view(st, st.player);
  if (aiAll || ask === 'end' || (ask === undefined && !v.T.nodes.some((n) => n.final && v.status[n.id] !== 'out'))) { unifyEnd(st); return; }
  if (ask !== undefined) return;
  st.flags.unify_ask = 'wait';
  const far = realmy(st.player);
  st.pending.push({
    id: 'e' + st.nextId++, def: 'unify', soon: true, title: far ? '大业将成' : '天下将定', portrait: char(st, st.facs[st.player].ruler)?.name,
    body: `${st.facs[st.player].name}据有 ${blocSeats(st, st.player)} ${far ? '处' : '郡'}，已可收官。任务书的最终结局尚未完成。`,
    options: [
      { id: 'end', label: '就此收局', effects: [`游戏以「${far ? '大业告成' : '一统天下'}」告终`] },
      { id: 'go', label: '继续经营', effects: ['游戏继续，至任务书的最终结局完成，或至公元 280 年'] },
    ],
  });
}
/** 海外之国的收局：把志在必得的地方拿够（几成随难度），并且登上最高的位号，大业就成了 */
function realmOver(st: GameState, aiAll = false) {
  const me = st.player, F = st.facs[me], all = totalSeats(st, me), n = blocSeats(st, me);
  if (n >= unifyNeed(st) && F.rank >= 3 && st.turn - st.t0 >= 20) {
    unified(st, aiAll);
    if (st.over || st.turn <= R.maxTurn) return;
  }
  if (st.turn > R.maxTurn) {
    const k = n / all;
    st.over = { win: k >= 0.6, kind: 'time', title: k >= 0.6 ? '一方雄主' : k >= 0.3 ? '守成之君' : '偏安一隅', text: `公元 280 年冬，${F.name}的大业之地共 ${all} 处，据有 ${n} 处。` };
  }
}
export function checkOver(st: GameState, aiAll = false) {
  const me = st.player;
  const F = st.facs[me];
  const mine = countiesOf(st, me);
  if (!F.alive || (mine.length === 0 && armiesOf(st, me).length === 0)) {
    st.over = { win: false, title: '势力覆灭', kind: 'fall', text: mine.length ? `${F.name}的最后一座城池失守。` : `${F.name}兵马散尽，无处容身。` };
    return;
  }
  if (realmy(me)) { realmOver(st, aiAll); return; }
  const all = totalSeats(st);
  const need = Math.ceil(all * R.unifyShare); // 别家一统，三档都按八成五
  const { year } = dateOf(st.turn - 1);
  if (blocSeats(st, me) >= unifyNeed(st)) {
    unified(st, aiAll);
    if (st.over || st.turn <= R.maxTurn) return;
  }
  for (const o of Object.keys(st.facs)) {
    if (o === me || !st.facs[o].alive || st.facs[o].overlord || st.facs[o].court || TRIBE[o]) continue; // 汉室朝廷名义上领有天下，不算一统
    if (blocSeats(st, o) >= need) {
      st.over = { win: false, title: '天下归于他人', kind: 'other', text: `公元 ${year} 年，${facName(st, o)}据有天下 ${blocSeats(st, o)} 郡，大局已定。${F.name}据有 ${blocSeats(st, me)} 郡。` };
      return;
    }
  }
  if (st.turn > R.maxTurn) {
    const rank = Object.keys(st.facs).filter((o) => st.facs[o].alive && !st.facs[o].overlord && !TRIBE[o]).map((o) => ({ o, n: blocSeats(st, o) })).sort((a, b) => b.n - a.n);
    const pos = rank.findIndex((x) => x.o === me) + 1;
    const top = rank.slice(0, 3).map((x) => `${facName(st, x.o)} ${x.n} 郡`).join('、');
    st.over = {
      win: pos === 1, kind: 'time',
      title: pos === 1 ? '天下第一' : pos <= 3 ? '鼎足一方' : '偏安一隅',
      text: `公元 280 年冬，天下仍未一统。${F.name}据有 ${blocSeats(st, me)} 郡，列第 ${pos}。前三：${top}。`,
    };
  }
}
