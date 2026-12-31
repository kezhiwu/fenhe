// 几处共用的说法：职务、城的种类、两家的关系、天数和把握。同一件事在哪一页都用同一句话说。
import { FAR_SITE } from '../../data/sites';
import { EN } from '../../i18n/lang';
import { armyById } from '../../engine/core/armies';
import { TERRAIN } from '../../engine/core/content';
import { County, type GameState, type Terrain } from '../../engine/core/types';
import { hz, sgn } from '../../engine/core/units';
import { allied, atWar, char, county, facName, Post, postOf, rel } from '../../engine/core/util';
import { nextStorm } from '../../engine/world/field';
import { officeName, officesOf } from '../../engine/world/office';

/** 人物的职务：没有职务写“赋闲” */
export function postText(st: GameState, id: string, post?: Post) {
  const ch = char(st, id);
  if (ch?.status === 'captive') return `羁押于${facName(st, ch.captor ?? 'none')}`;
  if (ch?.status === 'free') return ch.loc ? `隐居${county(st, ch.loc).name}` : '居于乡里';
  const p = post ?? postOf(st, id);
  if (p.kind === 'ruler') return '主公';
  if (p.kind === 'general') { const a = armyById(st, p.ref); return a ? `主将 · ${county(st, a.loc).name}` : '主将'; }
  if (p.kind === 'governor') return `${county(st, p.ref!).name}太守`;
  if (p.kind === 'advisor') return '军师';
  if (p.kind === 'steward') return '长史';
  if (p.kind === 'office') return officeTitle(st, id);
  if (p.kind === 'envoy') return `奉使${facName(st, p.ref!)}`;
  if (p.kind === 'spy') return `主持${facName(st, p.ref!)}眼线`;
  if (p.kind === 'guard') return '专司缉捕';
  return '赋闲';
}

export const officeTitle = (st: GameState, id: string) => { const c = char(st, id), F = c && st.facs[c.fac], d = F?.offices && officesOf(F.id).find((x) => F.offices![x.id] === id); return d ? officeName(F!, d) : ''; };

const KIND_NAME: Record<County['kind'], string> = { seat: '郡治', xian: '县城', pass: '关隘', fort: '营垒', tribe: '部落' };

/** 外国的城邑不叫部族 */
export const siteKind = (c: County) => (FAR_SITE.has(c.id) ? '国邑' : KIND_NAME[c.kind]);

/** 地形的名字。平原又是青州一郡，英文里是两个词 */
export const landName = (t: Terrain) => (EN && t === 'plain' ? 'Plains' : TERRAIN[t].name);

// —— 势力 ——
/** 郡名写全：九江郡、河南尹、沛国；三辅和部族照原名 */
export const junTitle = (c: County) => (c.kind === 'tribe' || /[国尹郡]$|^(京兆|冯翊|扶风|黑山)$/.test(c.junName) ? c.junName : c.junName + '郡');

export function relText(st: GameState, f: string) {
  const me = st.player;
  if (f === me) return '本方';
  if (atWar(st, me, f)) return '交战';
  if (allied(st, me, f)) return '同盟';
  const r = rel(st, me, f);
  return r.truce > 0 ? `停战${hz(r.truce)}季` : `好感 ${sgn(r.opinion)}`;
}

/** 下一阵在几天后 */
export const stormIn = (st: GameState, id: string) => { const n = nextStorm(st, id); return n ? `${hz(n)}日后再攻` : '今日攻城'; };

/** 天数说成“二十日”“约三个月” */
export const spanOf = (d: number) => (!isFinite(d) ? '无可用之工' : d <= 30 ? `${hz(d)}日` : `约${hz(Math.round(d / 30))}个月`);

/** 百分比加成的明细行 */
export const pctRows = (parts: { label: string; v: number }[]) => parts.map((x) => [x.label, (x.v >= 0 ? '+' : '−') + Math.abs(Math.round(x.v * 100)) + '%', x.v < 0 ? 'bad' : 'good'] as [string, string, 'good' | 'bad']);

/** 几成：短写，用在格子里 */
export const chengShort = (p: number) => { const n = Math.min(9, Math.max(1, Math.round(p * 10))); return EN ? `${n}/10` : p >= 0.995 ? '必成' : p < 0.05 ? '不足一成' : `${hz(n)}成`; };
