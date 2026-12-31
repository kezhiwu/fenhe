// 查坏数据：数字失常、指向不存在的人和城、死人当主公、钱粮为负……长局跑完应当一条也没有
import type { GameState } from '../src/engine/core/types';

export function faults(st: GameState): string[] {
  const bad: string[] = [];
  const num = (path: string, v: unknown, d = 0) => {
    if (typeof v === 'number') { if (!Number.isFinite(v)) bad.push(`${path}=${v}`); }
    else if (v && typeof v === 'object' && d < 7) for (const [k, x] of Object.entries(v)) num(`${path}.${Array.isArray(v) ? '#' : k}`, x, d + 1);
  };
  num('st', st);
  const sites = new Set(st.counties.map((c) => c.id)), who = new Map(st.chars.map((c) => [c.id, c]));
  const on = (id: string, fac: string) => { const c = who.get(id); return !!c && c.status === 'active' && c.fac === fac; };
  if (who.size !== st.chars.length) bad.push('有人重了');
  const led = new Set<string>(), ids = new Set<string>();
  for (const a of st.armies) {
    if (ids.has(a.id)) bad.push('军团重号 ' + a.id);
    ids.add(a.id);
    if (!sites.has(a.loc)) bad.push('军团在不存在的地方 ' + a.loc);
    if (!st.facs[a.fac]?.alive) bad.push('亡国之兵 ' + a.fac);
    if (a.gen) {
      if (!on(a.gen, a.fac) && !(a.aux && on(a.gen, a.aux.of))) bad.push(`主将不在本家 ${who.get(a.gen)?.name} ${a.fac}`);
      if (led.has(a.gen)) bad.push('一人带两军 ' + a.gen);
      led.add(a.gen);
    }
    if (a.inf < -1e-3 || a.cav < -1e-3 || a.arc < -1e-3) bad.push('兵数为负 ' + a.id);
  }
  for (const c of st.counties) {
    if (c.owner !== 'none' && !st.facs[c.owner]?.alive) bad.push(`${c.name}归已亡的 ${c.owner}`);
    if (c.governor && !on(c.governor, c.owner)) bad.push(`${c.name}太守不在本家`);
    if (c.pop < 0 || c.order < -0.01 || c.order > 100.01) bad.push(`${c.name}人口民心越界`);
  }
  for (const n of st.nets ?? []) {
    const all = [n.on, ...n.by];
    if (all.some((f) => !st.facs[f]?.alive) || new Set(all).size !== all.length) bad.push(`防${n.on}的包围网人头不对 ${n.by}`);
    if (!n.by.includes(n.head)) bad.push(`防${n.on}的包围网盟主不在网中 ${n.head}`);
    if ((st.nets ?? []).some((m) => m !== n && (m.on === n.on || m.by.some((o) => n.by.includes(o))))) bad.push(`一家入了两张网 ${n.on}`);
  }
  for (const F of Object.values(st.facs)) {
    if (!F.alive) continue;
    for (const [o, v] of Object.entries(F.wary ?? {})) if (!st.facs[o] || o === F.id || v <= 0 || v > 100) bad.push(`${o}对${F.name}的戒心越界 ${v}`);
    if (F.strain !== undefined && (F.strain < 0 || F.strain > 100)) bad.push(`${F.name}内忧越界 ${F.strain}`);
    const R = who.get(F.ruler); // 被俘的主公还算主公，赎得回来
    if (!R || R.fac !== F.id || (R.status !== 'active' && R.status !== 'captive')) bad.push(`${F.name}主公不对 ${R?.name} ${R?.status}`);
    if (!sites.has(F.capital)) bad.push(`${F.name}没有治所`);
    for (const k of ['grain', 'coin', 'manpower', 'iron', 'horse'] as const) if (F[k] < -0.01) bad.push(`${F.name}${k}为负 ${F[k]}`);
    for (const [o, id] of Object.entries({ ...F.offices, advisor: F.advisor, steward: F.steward })) if (id && !on(id, F.id)) bad.push(`${F.name} ${o} 不在任 ${who.get(id)?.name}`);
    if (F.overlord && (F.overlord === F.id || !st.facs[F.overlord]?.alive)) bad.push(`${F.name}宗主不对`);
  }
  return bad;
}
