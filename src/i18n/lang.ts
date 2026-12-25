// 界面语言：中文或英文。游戏引擎永远用中文结算和记事，英文只在显示时换上去（见 tr.ts、dom.ts）。
// 存在 localStorage；没选过，先看网址里有没有 ?lang=zh 或 ?lang=en（中文说明书的链接用），
// 再按构建时的默认（VITE_LANG：zh / en / auto，auto 看浏览器语言）。index.html 的载入画面用同一套定法。
export type Lang = 'zh' | 'en';
const KEY = 'fenhe-lang';

function initial(): Lang {
  try {
    const v = globalThis.localStorage?.getItem(KEY);
    if (v === 'zh' || v === 'en') return v;
  } catch { /* 无痕模式 */ }
  const ask = new URLSearchParams(globalThis.location?.search ?? '').get('lang');
  if (ask === 'zh' || ask === 'en') return ask;
  const d = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_LANG ?? 'zh';
  if (d === 'en' || d === 'zh') return d;
  const nav = globalThis.navigator?.language ?? 'zh';
  return /^zh/i.test(nav) ? 'zh' : 'en';
}

export const LANG: Lang = initial();
export const EN = LANG === 'en';

/** 换语言：记下来，整页重载（存档在本地，回来点“继续”即可） */
export function setLang(l: Lang) {
  let kept = false;
  try { localStorage.setItem(KEY, l); kept = localStorage.getItem(KEY) === l; } catch { /* 浏览器不让存 */ }
  if (kept) { location.reload(); return; }
  const u = new URL(location.href); // 存不进去就写在网址里
  u.searchParams.set('lang', l);
  location.replace(u);
}

/** 已经译好的几段拼在一起时用的分隔号 */
export const SEMI = EN ? ' · ' : '；';
