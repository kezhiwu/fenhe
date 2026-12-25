// 海外各国的故事：data/abroad/tales/ 里一段一件事，在这里拼成事件。大国的大变故另写在 big.ts。
import type { CultId } from '../../data/abroad/kit';
import { CULTS } from '../../data/cultures';
import { TALES } from '../../data/abroad/tales';
import { TRAITS } from '../../data/abroad/traits';
import { TRIBE } from '../../data/tribes';
import { alive, type EventDef, tellWorld } from '../evkit';
import { nameOf, type Goal } from '../goals';
import { grant, rewardLines, type Reward } from '../missions';
import { unifyNeed } from '../closing';
import { grandOf, realmy } from '../spheres';
import type { FacId, GameState } from '../types';
import { char, county, rand, yearOf } from '../util';
import { BIG } from './big';
import { goalOf, rewardOf } from './parse';
import { borders } from '../facts';

const SHORT: [keyof Reward & ('coin' | 'grain' | 'iron' | 'horse' | 'man'), string][] = [['coin', '钱不足'], ['grain', '粮不足'], ['iron', '铁不足'], ['horse', '马不足'], ['man', '兵源不足']];
const HOLD: Record<string, 'coin' | 'grain' | 'iron' | 'horse' | 'manpower'> = { coin: 'coin', grain: 'grain', iron: 'iron', horse: 'horse', man: 'manpower' };
/** 付不付得起 */
export const lack = (st: GameState, f: FacId, r: Reward) => SHORT.find(([k]) => (r[k] ?? 0) < 0 && st.facs[f][HOLD[k]] < -r[k]!)?.[1];
const fill = (st: GameState, f: FacId, s: string) => s.replace(/\{王\}/g, char(st, st.facs[f].ruler)?.name ?? '国王').replace(/\{都\}/g, county(st, st.facs[f].capital)?.name ?? '都城');

/**
 * 一段的写法（段与段空一行）：
 * 谁:代号 [y最早年] [Y最晚年] [?条件]… [%每季几成] [*隔几季可再来] [<前事 或 <前事.选项] [!] [=画像] | 标题
 * 正文（{王} {都} 会换成主公和都城的名字）
 * > 选项 | 好处代号 | 另外的话
 * “谁”是一国，或 rome 这样的国风（玩这一类国家时都会遇上；和国名撞了就写 cult.ger），或 r*（海外各国都有）。
 * ! 是大事：电脑管着这一国时也照样发生，走第一个选项；!=某人 是大事兼画像。
 */
export function buildTales(src: string): EventDef[] {
  return src.trim().split(/\n\s*\n/).map((seg): EventDef => {
    const [head, ...rest] = seg.trim().split('\n'), [toks, title] = head.split(' | ').map((x) => x.trim()), [who, ...ts] = toks.split(/\s+/);
    const [fac0, key] = who.split(':'), fac = fac0.replace('cult.', ''), byCult = fac0 !== fac || !TRIBE[fac], id = `ab_${fac0 === 'r*' ? 'r' : fac0}_${key}`;
    const body = rest.filter((l) => !l.startsWith('>')).join(''), opts = rest.filter((l) => l.startsWith('>')).map((l) => { const [label, code = '', note = ''] = l.slice(1).split('|').map((x) => x.trim()); return { label, code, note }; });
    let min = 0, max = 999, odds = 1, gap = 0, big = false, face = '';
    const conds: string[] = [], after: string[] = [];
    for (const t of ts) {
      const x = t.slice(1);
      if (t[0] === 'y') min = Number(x); else if (t[0] === 'Y') max = Number(x); else if (t[0] === '%') odds = Number(x) / 100; else if (t[0] === '*') gap = Number(x);
      else if (t[0] === '?') conds.push(x); else if (t[0] === '<') after.push(x); else if (t === '!') big = true; else if (t.startsWith('!=')) { big = true; face = t.slice(2); } else if (t[0] === '=') face = x; else throw new Error(`${who}：不认得 ${t}`);
    }
    if (!title || !body || !opts.length) throw new Error(`${who}：写得不全`);
    const mine = (f: FacId) => (fac === 'r*' ? realmy(f) : byCult ? TRIBE[f]?.cult === fac : f === fac);
    if (byCult && fac !== 'r*' && !CULTS[fac as CultId]) throw new Error(`不认得的国家：${fac}`);
    const goals = new Map<FacId, Goal[]>(), test = (st: GameState, f: FacId) => { let g = goals.get(f); if (!g) goals.set(f, g = conds.map((c) => (c[0] === '^' ? not(goalOf(c.slice(1), f)) : goalOf(c, f)))); return g.every((x) => x.test(st, f)); };
    const R = opts.map((o) => rewardOf(o.code)), pre = `ab_${fac0 === 'r*' ? 'r' : fac0}_`;
    return {
      id, repeat: gap > 0, idle: !big && !after.length && max - min > 12, // 写明了年份的、有前因的，到时候就来；其余的匀着来
      who: (st) => {
        const y = yearOf(st.turn);
        if (y < min || y > max) return null;
        if (big && !byCult && fac !== st.player) return alive(st, fac) ? fac : null;
        if (!mine(st.player) || (!big && st.day === undefined && st.turn < Number(st.flags.ab_next ?? 0))) return null; // 日历制由 pace.ts 排日子
        return !gap || st.turn - Number(st.flags[`${id}_t`] ?? -999) >= gap ? st.player : null;
      },
      when: (st, f) => after.every((a) => { const [k, o] = a.split('.'), v = st.flags[`abt_${pre}${k}`]; return v !== undefined && (!o || v === o); }) && test(st, f) && (odds >= 1 || rand(st) < odds),
      make: (st, f) => {
        if (f === st.player) { st.flags[`${id}_t`] = st.turn; if (!big) st.flags.ab_next = st.turn + 2 + Math.floor(rand(st) * 2); }
        return {
          title, portrait: face ? nameOf(face) : char(st, st.facs[f].ruler)?.name, body: fill(st, f, body),
          options: opts.map((o, i) => ({ id: 'abcd'[i], label: fill(st, f, o.label), effects: [...rewardLines(R[i]), ...(o.note ? [o.note] : [])], disabled: lack(st, f, R[i]) })),
        };
      },
      apply: (st, f, opt) => {
        const i = 'abcd'.indexOf(opt);
        st.flags[`abt_${id}`] = opt;
        if (f !== st.player) tellWorld(st, title, fill(st, f, body), undefined, [], false);
        grant(st, f, id, R[i]);
      },
      ai: () => 'a',
    };
  });
}
const not = (g: Goal): Goal => ({ text: `不是${g.text}`, test: (st, f) => !g.test(st, f) });

/** 开场白里的国主是谁：小传里分号之后写的是后来的事，只取前半。瓦加尔什先在亚美尼亚为王，那时还没有继安息之位 */
export function openBio(f: FacId, ruler = '', note = ''): string {
  if (f === 'yameiniya' && ruler === 'vologases5') return '亚美尼亚王，安息王沃洛加西斯之子';
  const half = note.split('；')[0];
  return half.includes('史书不载') ? '' : half;
}

/** 开场：国情、国主、邻国与国策目标 */
const INTRO: EventDef = {
  id: 'ab_intro',
  who: (st) => (realmy(st.player) ? st.player : null),
  when: (st) => st.turn === st.t0,
  make: (st, f) => {
    const d = TRIBE[f], T = TRAITS[f], F = st.facs[f], r = char(st, F.ruler), g = grandOf(f).size;
    const near = Object.keys(st.facs).filter((o) => o !== f && st.facs[o].alive && borders(st, f, o)).slice(0, 5).map((o) => st.facs[o].name);
    const bio = openBio(f, r?.id, r?.note), who = (r?.name ?? '') + (bio ? '，' + bio : '');
    return {
      title: `${F.name} · 公元 ${yearOf(st.turn)} 年`, portrait: r?.name,
      body: `${d.note}。${T.text}。
国主：${who}。${near.length ? `邻国：${near.join('、')}。` : ''}
国策目标：${T.dream}。大业之地共有 ${g} 处，据有 ${unifyNeed(st)} 处即告完成。`,
      options: [
        { id: 'an', label: '安抚民心', effects: ['各郡民心 +6，大义 +4'] },
        { id: 'fu', label: '充实府库', effects: ['钱 +80，粮 +80'] },
        { id: 'bing', label: '整军练兵', effects: ['兵源 +3，铁 +4，全军士气 +10'] },
      ],
    };
  },
  apply: (st, f, opt) => { grant(st, f, 'ab_intro', rewardOf(opt === 'an' ? 'o6 l4' : opt === 'fu' ? 'c80 g80' : 'm3 i4 R10')); },
};

export const ABROAD_TALES: EventDef[] = [INTRO, ...BIG, ...buildTales(TALES)];
/** 玩海外之国时，汉地的事不来打扰：只留这些谁家都会遇上的 */
const COMMON = /^(ab_|cx_|gd_|locust|harvest|scholar|disloyal|peace_|ally_offer|buhe|qingfeng|tuogu|bing|qiuxue|gongshi|qiuqin|yi_|fm_|tg_|yq_|zs_|tz_|hm_|rq_|estate_crisis|kj_|tr_raid|tr_aux|fx_gui|fx_huxue)/;
export const forRealm = (id: string) => COMMON.test(id);
