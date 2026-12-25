// 官署：军师、长史之外，这一国自己的几把椅子。谁坐、坐着有什么好处，一眼看得见；换人当场生效
import { STAT_ABBR } from '../i18n/tr';
import { modsText } from '../engine/mods';
import { fillOffices, holderOf, OFFICE, officeMods, officeName, officeOpen, officesOf, officeSet, setOffice } from '../engine/office';
import type { GameState } from '../engine/types';
import { char, isFree } from '../engine/util';
import { hz } from '../engine/units';
import { I } from './icons';
import { Face } from './Face';
import type { ActFn } from './Panels';
import { tip } from './tip';

const STAT = { lead: 0, war: 1, wit: 2, pol: 3 } as const;
export function Offices({ st, act, onChar }: { st: GameState; act: ActFn; onChar: (id: string) => void }) {
  const me = st.player, F = st.facs[me], all = officesOf(me).filter((d) => !d.id.startsWith('t_') || officeSet(st, F, d)), open = officeOpen(F), base = all.filter((d) => !d.id.startsWith('t_')).length;
  if (!all.length) return null;
  const free = st.chars.filter((c) => c.fac === me && c.status === 'active' && c.id !== F.ruler && isFree(st, c.id));
  const gaps = all.filter((d) => officeSet(st, F, d) && !holderOf(st, F, d.id)).length;
  return (
    <div class="offices">
      <div class="sub-h" {...tip('office2')}>官署<small class="muted">{open < base ? `现可设${hz(open)}职，位号提高后增加` : ''}</small>
        <button class="mini" disabled={!gaps || !free.length} onClick={() => act((s) => { fillOffices(s, me, 1); })} {...tip({ h: '择才补缺', b: '自赋闲人物中选择最合适者填补空缺。', why: !gaps ? ['没有空缺'] : !free.length ? ['无赋闲人物'] : undefined })}>择才补缺</button>
      </div>
      <div class="of-row">
        {all.map((d) => {
          const c = holderOf(st, F, d.id), shut = !officeSet(st, F, d), k = STAT[d.by], nm = officeName(F, d);
          const pool = st.chars.filter((x) => x.fac === me && x.status === 'active' && x.id !== F.ruler).sort((a, b) => Number(isFree(st, b.id)) - Number(isFree(st, a.id)) || b[d.by] - a[d.by]);
          return (
            <div key={d.id} class={'of-c' + (shut ? ' shut' : c ? '' : ' gap')} {...tip({ h: nm, b: d.note, s: c ? `${c.name}在任：${modsText(officeMods(c, d))}` : `取决于${STAT_ABBR[k]}。能力为${hz(OFFICE.at)}时：${modsText(d.mods)}`, g: 'office2' })}>
              <div class="of-n"><b>{nm}</b><i>{STAT_ABBR[k]}</i></div>
              <div class="of-f">{c ? <a onClick={() => onChar(c.id)}><Face st={st} ch={c} s={34} /></a> : <span class="of-e"><I n="person" s={16} /></span>}
                <div class="of-t">{shut ? <span class="muted">位号不足</span> : <select value={c?.id ?? ''} onChange={(e) => { const v = (e.target as HTMLSelectElement).value || undefined; act((s) => setOffice(s, me, d.id, v)); }}>
                  <option value="">空缺</option>
                  {pool.map((x) => <option key={x.id} value={x.id}>{x.name} {STAT_ABBR[k]}{x[d.by]}{isFree(st, x.id) || x.id === c?.id ? '' : '（有职）'}</option>)}
                </select>}
                  <small>{c && !shut ? modsText(officeMods(c, d)) : modsText(d.mods)}</small></div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
export const officeTitle = (st: GameState, id: string) => { const c = char(st, id), F = c && st.facs[c.fac], d = F?.offices && officesOf(F.id).find((x) => F.offices![x.id] === id); return d ? officeName(F!, d) : ''; };
