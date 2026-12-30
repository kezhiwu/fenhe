// 出错时记下来：最近几条留在本机，玩家可以在设置里或出错页上复制出来发给我们。什么都不往外传。
import { LANG } from '../../i18n/lang';
import type { GameState } from '../../engine/core/types';
import { VERSION } from '../../version';

interface Slip { at: number; where: string; text: string; game: string }
const KEY = 'fenhe-errors', KEEP = 6;
let list: Slip[] = (() => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } })();
let game = '';
/** 记下此刻是哪一局，出错时好对上 */
export const nowPlaying = (st: GameState | null) => { game = st ? `${st.scenario}/${st.player}/t${st.turn}d${st.day}/s${st.seed}` : ''; };

let halt: ((text: string) => void) | null = null;
export const onHalt = (f: typeof halt) => { halt = f; };

const textOf = (e: unknown) => (e instanceof Error ? e.stack || e.message : String(e)).slice(0, 1600);
/** 记一条。fatal：游戏走不下去了，换成出错页 */
export function report(where: string, e: unknown, fatal = false) {
  const text = textOf(e);
  console.error(where, e);
  if (list[0]?.text !== text) {
    list = [{ at: Date.now(), where, text, game }, ...list].slice(0, KEEP);
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* 记不下就算了 */ }
  }
  if (fatal) halt?.(text);
}
export function watchErrors() {
  window.addEventListener('error', (e) => { if (e.error) report('window', e.error); });
  window.addEventListener('unhandledrejection', (e) => report('promise', e.reason));
}
export const slips = () => list.length;
/** 给开发者看的一段文字 */
function diagnosis() {
  const head = [`Fenhe ${VERSION}`, `lang ${LANG}`, `${innerWidth}x${innerHeight}@${devicePixelRatio}`, navigator.userAgent, game].filter(Boolean).join('\n');
  return [head, ...list.map((s) => `--- ${new Date(s.at).toISOString()} ${s.where} ${s.game}\n${s.text}`)].join('\n');
}
export async function copyDiagnosis(): Promise<boolean> {
  const text = diagnosis();
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 换老办法 */ }
  const a = document.createElement('textarea');
  a.value = text; a.style.cssText = 'position:fixed;opacity:0';
  document.body.appendChild(a); a.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* */ }
  a.remove();
  return ok;
}
