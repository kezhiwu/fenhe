// 界面语言：中文或英文。游戏引擎永远用中文结算和记事，英文只在显示时换上去（见 tr.ts、dom.ts）。
// 存在 localStorage；没选过就按构建时的默认（VITE_LANG：zh / en / auto，auto 看浏览器语言）。
export type Lang = 'zh' | 'en';
const KEY = 'fenhe-lang';

function initial(): Lang {
  try {
    const v = globalThis.localStorage?.getItem(KEY);
    if (v === 'zh' || v === 'en') return v;
  } catch { /* 无痕模式 */ }
  const d = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_LANG ?? 'zh';
  if (d === 'en' || d === 'zh') return d;
  const nav = globalThis.navigator?.language ?? 'zh';
  return /^zh/i.test(nav) ? 'zh' : 'en';
}

export const LANG: Lang = initial();
export const EN = LANG === 'en';

/** 换语言：记下来，整页重载（存档在本地，回来点“继续”即可） */
export function setLang(l: Lang) {
  try { localStorage.setItem(KEY, l); } catch { /* ignore */ }
  location.reload();
}

/** 已经译好的几段拼在一起时用的分隔号 */
export const SEMI = EN ? ' · ' : '；';
