// 右上角：换一种看地图的法子；左下角：这一种图上各色是什么意思。
import { GOOD_IDS, GOODS } from '../../engine/core/tradedata';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import type { MapMode } from '../map/parts';
import type { DeskCtl } from './desk';

/** 图式：图标、名字、图例（空着就不出图例） */
const MODES: Record<MapMode, { icon: string; name: string; key: [color: string, what: string][] }> = {
  owner: { icon: 'legit', name: '势力', key: [] },
  dev: { icon: 'farm', name: '开发', key: [['#F1E8D2', '未开发'], ['#5E7A3A', '改良和建筑多']] },
  pop: { icon: 'pop', name: '人口', key: [['#F1E8D2', '人少'], ['#7E5A3A', '人多']] },
  order: { icon: 'order', name: '民心', key: [['#B8483A', '民心低'], ['#6F9A5A', '民心高']] },
  diplo: { icon: 'ally', name: '外交', key: [['#D88B7C', '交战'], ['#9DBB86', '同盟'], ['#C9C2B0', '停战']] },
  wary: { icon: 'eye', name: '戒心', key: [['#E6DCC4', '无戒心'], ['#D08A4A', '戒心渐深'], ['#BC4C3C', '已满五十'], ['#7A241C', '已结网共防本方']] },
  supply: { icon: 'cart', name: '补给', key: [['#4F7A3E', '粮足（可养营数多）'], ['#B8483A', '驻军缺粮'], ['#9A7A52', '粮道被劫']] },
  trade: { icon: 'trade', name: '商路', key: [...GOOD_IDS.map((g): [string, string] => [GOODS[g].color, GOODS[g].name]), ['#C9A13B', '本方商路'], ['#A8322A', '奇观']] },
};

export function MapModes({ desk, right }: { desk: DeskCtl; right: number }) {
  const { mode, modeOpen: open, set } = desk, now = MODES[mode];
  return <>
    <div class={'modes2' + (open ? ' open' : '')} style={{ right: `${right}px` }}>
      <button class="mode-cur" onClick={() => set({ modeOpen: !open })} {...tip('modes')}><I n={now.icon} s={14} /><span>{now.name}</span><i class="caret" /></button>
      {open && (Object.keys(MODES) as MapMode[]).filter((m) => m !== mode).map((m) => <button key={m} data-mode={m} onClick={() => set({ mode: m, modeOpen: false })}><I n={MODES[m].icon} s={14} /><span>{MODES[m].name}</span></button>)}
    </div>
    {now.key.length > 0 && <div class="legend">{now.key.map(([c, t]) => <span key={t}><i style={{ background: c }} />{t}</span>)}</div>}
  </>;
}
