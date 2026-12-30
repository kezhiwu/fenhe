// 文中人名、势力名、郡县名自动变成可点的链接（季报、近事用）。
// 先按当前语言把整句译好，再在译文里找名字，所以英文界面也能点。
import type { ComponentChildren } from 'preact';
import { useMemo } from 'preact/hooks';
import { EN } from '../../i18n/lang';
import { tr } from '../../i18n/tr';
import { EST, EST_IDS } from '../../engine/core/estdata';
import type { GameState } from '../../engine/core/types';
import { tx } from '../../engine/core/units';

export interface Go { char: (id: string) => void; county: (id: string) => void; fac: (id: string) => void }
type Ent = { kind: keyof Go; id: string };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const label = (zh: string) => (EN ? tr(zh) : zh);

/** 名字表：两字以上的人名（未出生的不算）、势力名、郡县名；长的先配 */
export function useLinker(st: GameState) {
  return useMemo(() => {
    const map = new Map<string, Ent>();
    const add = (zh: string, e: Ent) => { if (zh.length < 2) return; const k = label(zh); if (k && !map.has(k)) map.set(k, e); };
    for (const f of Object.keys(st.facs)) add(st.facs[f].name, { kind: 'fac', id: f });
    for (const c of st.chars) if (c.status !== 'unborn') add(c.name, { kind: 'char', id: c.id });
    for (const c of st.counties) add(c.name, { kind: 'county', id: c.id });
    const keys = [...map.keys()].sort((a, b) => b.length - a.length);
    const re = keys.length ? new RegExp(keys.map(esc).join('|'), 'g') : null;
    return { map, re };
  }, [st.turn, st.chars.length]);
}

/** 一句话：译好后把名字换成链接 */
export function Linked({ text, lk, go, only }: { text: string; lk: ReturnType<typeof useLinker>; go: Go; only?: (e: Ent) => boolean }) {
  const s = tx(text);
  const out: ComponentChildren[] = [];
  let last = 0;
  if (lk.re) {
    lk.re.lastIndex = 0;
    for (let m = lk.re.exec(s); m; m = lk.re.exec(s)) {
      const e = lk.map.get(m[0])!;
      if (only && !only(e)) continue;
      if (m.index > last) out.push(s.slice(last, m.index));
      out.push(<a key={m.index} class={'lk lk-' + e.kind} onClick={(ev) => { ev.stopPropagation(); go[e.kind](e.id); }}>{m[0]}</a>);
      last = m.index + m[0].length;
    }
  }
  if (last < s.length) out.push(s.slice(last));
  return <span data-notr={EN ? '' : undefined}>{out}</span>;
}

/** 这句话说的是不是本方：提到本方势力名、本方人物或本方郡县 */
export function aboutMe(st: GameState, text: string) {
  const me = st.player;
  if (text.includes(st.facs[me].name)) return true;
  // 提到别家势力而没提本方：天下事
  for (const f of Object.keys(st.facs)) if (f !== me && st.facs[f].name.length >= 2 && text.includes(st.facs[f].name)) return false;
  // 只记本方的几类：方略、鼓舞、粮尽欠饷、政令、世家豪族
  if (/^(方略完成|鼓舞|粮尽|府库空虚|推行政令|抑制)/.test(text)) return true;
  if (EST_IDS.some((g) => text.includes(EST[g].name))) return true;
  for (const c of st.chars) if (c.fac === me && c.status === 'active' && c.name.length >= 2 && text.includes(c.name)) return true;
  for (const c of st.counties) if (c.owner === me && c.name.length >= 2 && text.includes(c.name)) return true;
  return false;
}
