import type { ComponentChildren } from 'preact';
import type { GameState } from '../engine/types';
import { big } from '../engine/units';
import { I } from './icons';
import { initial } from '../i18n/tr';
import { tip, type TipData } from './tip';

export function Modal(p: { title: string; onClose?: () => void; children: ComponentChildren; cls?: string; icon?: string }) {
  return (
    <div class="modal-back" onClick={p.onClose}>
      <div class={'modal ' + (p.cls ?? '')} onClick={(e) => e.stopPropagation()}>
        <div class="modal-h">{p.icon && <I n={p.icon} s={16} />}<span>{p.title}</span>{p.onClose && <button class="x" onClick={p.onClose} aria-label="关闭"><I n="close" /></button>}</div>
        {p.children}
      </div>
    </div>
  );
}

// 界面上不出现小数：int、n1 都取整（资源请用 engine/units 的 q、dq 换算单位）
export const int = (x: number) => big(x);
export const n1 = (x: number) => big(x);
export const signed = (x: number, f: (x: number) => string = n1) => {
  const v = f(Math.abs(x));
  if (v === '0') return '±0';
  return (x > 0 ? '+' : '−') + v;
};
export const pct = (x: number) => `${Math.round(x * 100)}%`;

/** 势力的印章：方块里写主公名的第一个字 */
export function Seal({ st, f, s = 18 }: { st: GameState; f: string; s?: number }) {
  const F = st.facs[f];
  const c = F?.color ?? '#B9AC8F';
  const ch = F ? initial(F.name) : initial('无');
  return (
    <span class="seal" style={{ width: `${s}px`, height: `${s}px`, background: c, fontSize: `${Math.round(s * 0.68)}px`, lineHeight: `${s - 2}px` }}>{ch}</span>
  );
}

/** 图标 + 数字 */
export function Y({ n, v, c, sign, t, s = 12 }: { n: string; v: number | string; c?: string; sign?: boolean; t?: TipData | string; s?: number }) {
  const txt = typeof v === 'number' ? (sign ? signed(v) : n1(v)) : v;
  return <span class="y" {...tip(t)} style={c ? { color: c } : undefined}><I n={n} s={s} />{txt}</span>;
}

export function Bar({ v, max = 100, tone, w = 40 }: { v: number; max?: number; tone?: string; w?: number }) {
  const t = Math.max(0, Math.min(1, v / max));
  const c = tone ?? (t < 0.25 ? '#A8322A' : t < 0.5 ? '#C98A2B' : '#4F7A45');
  return <span class="bar" style={{ width: `${w}px` }}><i style={{ width: `${(t * 100).toFixed(0)}%`, background: c }} /></span>;
}
export function RelBar({ v }: { v: number }) {
  const t = Math.max(-100, Math.min(100, v));
  return (
    <span class="relbar">
      <i style={{ left: t >= 0 ? '50%' : `${50 + t / 2}%`, width: `${Math.abs(t) / 2}%`, background: t >= 0 ? '#4F7A45' : '#A8322A' }} />
      <b />
    </span>
  );
}
export function Pips({ n, max }: { n: number; max: number }) {
  return <span class="pips">{Array.from({ length: max }, (_, i) => <i key={i} class={i < n ? 'on' : ''} />)}</span>;
}

/** 花费 → 效果 的按钮。不能用时变灰，原因写在提示里（红字） */
export function Act(p: { icon?: string; label: string; cost?: ComponentChildren; why?: string | null; onClick: () => void; on?: boolean; cls?: string; tip?: TipData | string; sfx?: string; brush?: boolean }) {
  const t: TipData | undefined = p.tip || p.why ? { ...(typeof p.tip === 'string' ? { g: p.tip } : p.tip ?? {}), h: (typeof p.tip === 'object' && p.tip.h) || p.label, why: p.why ? [p.why] : undefined } : undefined;
  return (
    <button class={'act ' + (p.cls ?? '') + (p.on ? ' on' : '') + (p.brush ? ' brush' : '')} data-act={p.icon} data-sfx={p.sfx} disabled={!!p.why} onClick={p.onClick} {...tip(t)}>
      <span class="act-l">{p.icon && <I n={p.icon} s={14} />}<span class="act-n">{p.label}</span></span>
      {p.cost && <span class="act-c">{p.cost}</span>}
    </button>
  );
}

export function Ledger({ rows, total, f = signed }: { rows: { label: string; v: number }[]; total?: number; f?: (v: number) => string }) {
  const shown = rows.map((r) => ({ ...r, s: f(r.v) })).filter((r) => r.s !== '±0');
  return (
    <table class="ledger">
      <tbody>
        {shown.map((r, i) => <tr key={i}><td>{r.label}</td><td class={r.v < 0 ? 'bad' : 'good'}>{r.s}</td></tr>)}
        {total !== undefined && <tr class="strong"><td>合计</td><td class={total < 0 ? 'bad' : 'good'}>{f(total)}</td></tr>}
      </tbody>
    </table>
  );
}
/** 账簿行 → 提示明细：只留显示出来不为零的 */
export const tipRows = (rows: { label: string; v: number }[], f: (v: number) => string): [string, string, 'good' | 'bad'][] =>
  rows.map((r) => [r.label, f(r.v), r.v < 0 ? 'bad' : 'good'] as [string, string, 'good' | 'bad']).filter((r) => r[1] !== '±0');
