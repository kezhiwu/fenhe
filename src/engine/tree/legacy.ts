// 还没有专属任务树的势力：汉地小诸侯用「天下之志」，海外小国用本国旧有的几项加「异域之志」，合成一套。
// 旧任务书（missions.ts）照原样读过来，换成 model.ts 的结构，推行、界面、存档都走同一条路。
import { SITE_BY_ID } from '../../data/sites';
import { TRIBE } from '../../data/tribes';
import { grant, rewardLines, treesOf, missionsIn, turnsOf, type MissionDef, type Reward } from '../missions';
import type { Mods, ModKey } from '../mods';
import { modWord } from '../mods';
import type { FacId } from '../types';
import { tx } from '../units';
import type { Item, Need, Node, Tree } from './model';

const text = (m: Mods) => (Object.entries(m) as [ModKey, number][]).map(([k, v]) => modWord(k, v)).join('，');
function items(m: MissionDef): Item[] {
  const r = m.reward, out: Item[] = [], base = (key: string, x: Partial<Item>): Item => ({ key, type: '', text: '', acts: [], flags: [], ...x });
  if (r.perm) out.push(base('g0', { type: '永久', name: r.perm.label, text: text(r.perm.mods), mods: r.perm.mods }));
  if (r.buff) out.push(base('g1', { type: '限时', name: r.buff.label, text: text(r.buff.mods), mods: r.buff.mods, turns: r.buff.turns }));
  const names = (L: string[]) => L.map((j) => SITE_BY_ID.get(j)?.name ?? j).join('、');
  if (r.claims?.length) out.push(base('g2', { type: '宣称', text: names(r.claims), acts: [(st, f) => { grant(st, f, m.id, { claims: r.claims }); }] }));
  if (r.land?.length) out.push(base('g3', { type: '宣称', text: names(r.land), acts: [(st, f) => { grant(st, f, m.id, { land: r.land }); }] }));
  const rest: Reward = { ...r, perm: undefined, buff: undefined, claims: undefined, land: undefined };
  if (r.text) Object.defineProperty(rest, 'text', { get: () => r.text, enumerable: true });
  const L = rewardLines(rest).map(tx);
  if (L.length) out.push(base('g4', { get text() { return rewardLines(rest).map(tx).join('，'); }, bold: !!r.fn, acts: [(st, f, _n, note) => { const came = grant(st, f, m.id, rest); if (came.length) note.push(`${came.join('、')}前来任职。`); }] } as Partial<Item>));
  return out;
}
export function legacyTree(f: FacId): Tree {
  const own = treesOf(f), far = !!TRIBE[f], lists = own.map((t) => missionsIn(t)).filter((L) => L.length);
  const T: Tree = {
    id: f, name: TRIBE[f]?.name ?? '', seal: '志', title: far ? '异域之志' : '天下之志', color: '', cols: 5, plain: true,
    about: far ? '本国的开拓、治理与邦交。' : '割据一方，整军经武，以求安定天下。',
    vols: [], nodes: [], by: {}, meters: [], deeds: [], posts: [], routes: [], notes: [], from: {}, starts: {}, takes: [], olds: {},
  };
  const NO = '一二三';
  lists.forEach((L, vol) => {
    T.vols.push({ no: NO[vol], name: lists.length > 1 ? (vol ? '远图' : '立国') : far ? '远图' : '经略', years: '', line: '' });
    for (const m of L) {
      const need = [m.avail, m.goal].filter((g) => !!g).map((g): Need => ({ get text() { return tx(g!.text); }, goal: g }) as Need);
      const n: Node = {
        id: m.id, name: m.name, kind: m.excl?.length ? '岔' : '政', x: m.x, y: vol * 100 + m.y, vol, desc: m.desc, src: m.fantasy ? '想' : undefined,
        req: [...(m.req ?? []).map((x) => [x]), ...(m.reqAny?.length ? [m.reqAny] : [])], flags: [], excl: m.excl ?? [],
        conds: need, opts: [], gains: items(m), costs: [], keeps: [], crisis: false, hidden: false, final: false,
        time: turnsOf(m) * 3, coin: 0, grain: 0, from: m.minYear, onset: [], skipFlags: [],
      };
      T.nodes.push(n); T.by[n.id] = n; T.olds[m.id] = m.id;
    }
  });
  // 前置在别的树里的（换树以前的老写法），不作数
  for (const n of T.nodes) { n.req = n.req.map((g) => g.filter((x) => T.by[x])).filter((g) => g.length); n.excl = n.excl.filter((x) => T.by[x]); }
  return T;
}
