// 图标：24×24 线刻风格，颜色跟随文字（currentColor）。只用几何形，不借任何现成游戏的图标。
import type { JSX } from 'preact';

const P: Record<string, JSX.Element> = {
  grain: <g><path d="M12 22V9" /><path d="M12 9c-3-1-4-4-4-6 3 0 4 3 4 6zM12 9c3-1 4-4 4-6-3 0-4 3-4 6z" /><path d="M12 14c-3-1-5-3-5-5 3 0 5 2 5 5zM12 14c3-1 5-3 5-5-3 0-5 2-5 5z" /><path d="M12 19c-3-1-5-3-5-5 3 0 5 2 5 5zM12 19c3-1 5-3 5-5-3 0-5 2-5 5z" /></g>,
  coin: <g><circle cx="12" cy="12" r="8.5" /><rect x="9.5" y="9.5" width="5" height="5" /><path d="M12 3.5v2M12 18.5v2" /></g>,
  man: <g><circle cx="9" cy="6" r="2.5" /><path d="M5 21v-6l-1-4 5-2 4 2-1 4v6" /><path d="M17 3l2 2-6 10" /><path d="M17.5 3.5l2-1" /></g>,
  iron: <g><path d="M4 16h16l-2-5H6z" /><path d="M6 11l1-3h10l1 3" /><path d="M9 19h6" /></g>,
  horse: <g><path d="M7 21c0-5 2-8 2-11l-3 1-1-2 5-5 3-1c4 1 7 5 7 10v8" /><path d="M10 5l-1-2M13 4l1-2" /><circle cx="10.5" cy="8" r=".8" fill="currentColor" /></g>,
  sci: <g><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h11" /><path d="M9 7h6M9 10h6" /></g>,
  prestige: <g><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3" /><path d="M12 3.5v5.5M12 15v5.5M3.5 12H9M15 12h5.5" opacity=".5" /></g>,
  legit: <g><path d="M6 21V3" /><path d="M6 4h12l-3 4 3 4H6" /><path d="M10 7v2" /></g>,
  prod: <g><path d="M14 4l6 6-3 3-6-6z" /><path d="M12 9L4 17l3 3 8-8" /></g>,
  pop: <g><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-5h4v5" /></g>,
  order: <g><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" /></g>,
  morale: <g><ellipse cx="12" cy="7" rx="7" ry="2.5" /><path d="M5 7v9c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V7" /><path d="M8 20l-2 2M16 20l2 2" /></g>,
  shield: <g><path d="M12 3l7 3v6c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6z" /></g>,
  walls: <g><path d="M3 21V9h3v2h3V9h3v2h3V9h3v2h3V9" /><path d="M3 21h18V9" /><path d="M10 21v-4a2 2 0 0 1 4 0v4" /></g>,
  barracks: <g><path d="M3 20L12 5l9 15z" /><path d="M12 5v15M9 20l3-5 3 5" /></g>,
  market: <g><path d="M3 9l2-5h14l2 5" /><path d="M3 9c0 2 4 2 4 0 0 2 5 2 5 0 0 2 5 2 5 0 0 2 4 2 4 0" /><path d="M5 11v9h14v-9" /><path d="M10 20v-5h4v5" /></g>,
  flag: <g><path d="M5 21V3" /><path d="M5 4h14l-3.5 3.5L19 11H5" /><path d="M3 21h5" /></g>,
  cart: <g><path d="M3 6h12v9H3z" /><path d="M15 9h3l3 3v3h-6" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></g>,
  granary: <g><path d="M4 10c0-4 4-6 8-6s8 2 8 6" /><path d="M5 10h14v10H5z" /><path d="M5 14h14" /></g>,
  academy: <g><path d="M2 9l10-5 10 5-10 5z" /><path d="M6 11v5c2 2 10 2 12 0v-5" /><path d="M21 9v6" /></g>,
  office: <g><rect x="5" y="9" width="14" height="11" /><path d="M8 9V6h8v3" /><path d="M9 13h6M9 16h6" /></g>,
  farm: <g><path d="M3 8l9-4 9 4-9 4z" /><path d="M3 8v8l9 4 9-4V8" /><path d="M7.5 6l9 4M7.5 10l9-4" opacity=".6" /></g>,
  pasture: <g><path d="M3 12h18M3 17h18" /><path d="M5 9v11M12 9v11M19 9v11" /></g>,
  mine: <g><path d="M4 8c4-4 12-4 16 0" /><path d="M12 6v15" /><path d="M3 21h6l3-4 3 4h6" /></g>,
  lumber: <g><path d="M12 3l-6 9h4l-4 6h12l-4-6h4z" /><path d="M12 18v3" /></g>,
  fishery: <g><path d="M3 12c4-6 11-6 15 0-4 6-11 6-15 0z" /><path d="M18 12l3-3v6z" /><circle cx="8" cy="11" r=".9" fill="currentColor" /></g>,
  town: <g><path d="M3 20V11l5-4 5 4v9" /><path d="M13 20v-7l4-3 4 3v7" /><path d="M2 20h20" /><path d="M7 20v-4h2v4" /></g>,
  colony: <g><path d="M3 14l9-4 9 4-9 4z" /><path d="M14 3v11" /><path d="M14 3l2 2-2 2" /></g>,
  inf: <g><path d="M12 3l7 3v6c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6z" /><path d="M12 7v10M8 11h8" /></g>,
  cav: <g><path d="M5 20c0-4 1-6 3-8l-2-1 3-5 4-1c3 1 6 4 6 8l-2 7" /><path d="M9 20l1-4M15 20l1-4" /></g>,
  arc: <g><path d="M7 3c7 4 7 14 0 18" /><path d="M7 3v18" /><path d="M5 12h14l-3-3M19 12l-3 3" /></g>,
  swords: <g><path d="M4 4l12 12M20 4L8 16" /><path d="M14 18l4-4M10 18l-4-4" /><path d="M17 17l3 3M7 17l-3 3" /></g>,
  arrow: <g><path d="M4 12h15" /><path d="M14 6l6 6-6 6" /></g>,
  foot: <g><path d="M8 3c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5zM6 15h4v3a2 2 0 0 1-4 0z" /><path d="M16 7c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5zM14 19h4" /></g>,
  hold: <g><path d="M12 3l7 3v6c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6z" /><path d="M9 12l2 2 4-4" /></g>,
  ally: <g><path d="M3 12l4-4 4 2 3-2 4 4" /><path d="M7 8l-4 8M17 8l4 8" /><path d="M9 14l2 2 2-2 2 2" /></g>,
  war: <g><path d="M5 5l14 14M19 5L5 19" /><path d="M4 9l5-5M15 20l5-5M20 9l-5-5M9 20l-5-5" opacity=".6" /></g>,
  peace: <g><path d="M4 18c6 0 12-5 14-13" /><path d="M8 17c-1-3 0-5 3-6M12 15c0-3 1-5 4-5M15 11c0-2 1-4 3-4" /></g>,
  truce: <g><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 3" /></g>,
  gift: <g><rect x="4" y="9" width="16" height="11" /><path d="M3 9h18M12 9v11" /><path d="M12 9c-2-4-6-4-6-1s6 1 6 1 6 2 6-1-4-3-6 1" /></g>,
  scheme: <g><path d="M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6z" /><circle cx="12" cy="12" r="2.5" /></g>,
  person: <g><circle cx="12" cy="7" r="3.5" /><path d="M5 21c0-4 3-7 7-7s7 3 7 7" /></g>,
  mission: <g><path d="M5 21V4" /><path d="M5 4c5-2 9 2 14 0v9c-5 2-9-2-14 0" /></g>,
  policy: <g><rect x="5" y="3" width="14" height="18" rx="1" /><path d="M9 8h6M9 12h6M9 16h3" /></g>,
  county: <g><path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3z" /><path d="M9 4v13M15 7v13" /></g>,
  ledger: <g><path d="M5 3h12l2 2v16H5z" /><path d="M8 8h8M8 12h8M8 16h5" /></g>,
  min: <g><path d="M5 17h14" /></g>,
  close: <g><path d="M6 6l12 12M18 6L6 18" /></g>,
  menu: <g><path d="M4 7h16M4 12h16M4 17h16" /></g>,
  home: <g><circle cx="12" cy="12" r="3" /><path d="M12 2v5M12 17v5M2 12h5M17 12h5" /></g>,
  plus: <g><path d="M12 5v14M5 12h14" /></g>,
  minus: <g><path d="M5 12h14" /></g>,
  star: <g><path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z" /></g>,
  check: <g><path d="M5 12l5 5 9-10" /></g>,
  lock: <g><rect x="5" y="11" width="14" height="10" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></g>,
  boost: <g><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></g>,
  terrain: <g><path d="M2 20l6-10 4 6 3-4 7 8z" /><circle cx="17" cy="6" r="2.5" /></g>,
  eye: <g><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></g>,
  merge: <g><path d="M6 4v5a6 6 0 0 0 6 6h0a6 6 0 0 1 6 6" /><path d="M18 4v5a6 6 0 0 1-6 6" /></g>,
  split: <g><path d="M12 21v-7l-6-6M12 14l6-6" /><path d="M4 4h4v4M20 4h-4v4" /></g>,
  disband: <g><circle cx="12" cy="12" r="8.5" /><path d="M7 7l10 10" /></g>,
  relief: <g><path d="M4 11h16l-2 9H6z" /><path d="M8 11c0-4 2-7 4-7s4 3 4 7" /></g>,
  settle: <g><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M12 12v6M9 15h6" /></g>,
  trade: <g><path d="M4 8h13l-3-3M20 16H7l3 3" /></g>,
  auto: <g><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" /></g>,
  report: <g><path d="M6 3h9l4 4v14H6z" /><path d="M15 3v4h4" /><path d="M9 12l2 2 4-4" /></g>,
  sound: <g><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M16 9c1.4 1.6 1.4 4.4 0 6" /><path d="M18.5 6.5c2.8 3.2 2.8 7.8 0 11" /></g>,
  mute: <g><path d="M4 9h4l5-4v14l-5-4H4z" /><path d="M16 9.5l5 5M21 9.5l-5 5" /></g>,
  salt: <g><path d="M4 19l4-7 4 7z" /><path d="M10 19l4-9 6 9z" /><path d="M3 19h18" /><path d="M14 13l1 2" opacity=".6" /></g>,
  silk: <g><path d="M6 5h12v4H6z" /><path d="M6 9c0 4 2 6 2 10M18 9c0 4-2 6-2 10" /><path d="M8 19h8" /><path d="M9 12c2 1 4 1 6 0M9 15c2 1 4 1 6 0" opacity=".6" /></g>,
  copper: <g><path d="M4 15l3-6h10l3 6z" /><path d="M4 15h16v3H4z" /><path d="M9 12h6" opacity=".6" /></g>,
  wonder: <g><path d="M12 2v2" /><path d="M7 7h10l-2-3H9z" /><path d="M8 7v4M16 7v4" /><path d="M5 11h14l-2 3H7z" /><path d="M7 14v6M17 14v6M10 20v-3a2 2 0 0 1 4 0v3" /><path d="M3 20h18" /></g>,
  hall: <g><path d="M2 9l10-5 10 5" /><path d="M4 9h16" /><path d="M6 9v10M10 9v10M14 9v10M18 9v10" /><path d="M3 20h18" /></g>,
  taiji: <g><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5a4.25 4.25 0 0 1 0 8.5 4.25 4.25 0 0 0 0 8.5" /><circle cx="12" cy="7.75" r="1" fill="currentColor" /><circle cx="12" cy="16.25" r="1" /></g>,
  hourglass: <g><path d="M6 3h12M6 21h12" /><path d="M7 3c0 5 10 6 10 9s-10 4-10 9M17 3c0 5-10 6-10 9s10 4 10 9" /></g>,
};

export type IconName = keyof typeof P;
/** 只要图标的线条（嵌进地图的 SVG 用） */
export const IconPath = ({ n }: { n: string }) => P[n] ?? P.star;
export function I({ n, s = 14, c, t, sw = 1.7 }: { n: string; s?: number; c?: string; t?: string; sw?: number }) {
  return (
    <svg class="ic" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c ?? 'currentColor'} stroke-width={sw} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" data-tip={t ? JSON.stringify({ h: t }) : undefined}>
      {P[n] ?? P.star}
    </svg>
  );
}

export const RES_ICON: Record<string, string> = { grain: 'grain', coin: 'coin', manpower: 'man', iron: 'iron', horse: 'horse', sci: 'sci', prestige: 'prestige', legit: 'legit' };
export const RES_NAME: Record<string, string> = { grain: '粮', coin: '钱', manpower: '兵源', iron: '铁', horse: '马', sci: '学', prestige: '名望', legit: '大义' };
export const RES_COLOR: Record<string, string> = { grain: '#B88A2B', coin: '#8C6B2E', manpower: '#7B3A2E', iron: '#4E5A63', horse: '#7A5A3A', sci: '#3E5F7A', prestige: '#6B4E8A', legit: '#A8322A', F: '#7E8F2E', P: '#7A5230', C: '#9A7A2A', S: '#3E5F7A' };
export const YIELD_ICON: Record<string, string> = { F: 'grain', P: 'prod', C: 'coin', S: 'sci', iron: 'iron', horse: 'horse', man: 'man' };
export const YIELD_NAME: Record<string, string> = { F: '粮', P: '工', C: '钱', S: '学', iron: '铁', horse: '马', man: '兵源' };
