// 顶栏：本方、钱粮、日期、静音、菜单。
import { useMemo } from 'preact/hooks';
import type { GameState, ResId } from '../../engine/core/types';
import { dq, dqs, q, qs } from '../../engine/core/units';
import { dateOf } from '../../engine/core/util';
import { total } from '../../engine/world/facts';
import { ledger } from '../../engine/econ/ledger';
import { Seal, tipRows } from '../kit/common';
import { I, RES_ICON, RES_NAME } from '../kit/icons';
import { tip } from '../kit/tip';
import { MuteBtn } from '../sound/Sound';
import { DateText } from './ClockBar';
import { grainShort } from './alerts';
import type { DeskCtl } from './desk';

const TOP_RES: ResId[] = ['grain', 'coin', 'manpower', 'prestige'], MORE_RES: ResId[] = ['iron', 'horse', 'sci', 'legit'];

/** live：日子正在走。钱粮逢月底入账，走着的时候一个月才重算一次账 */
export function TopBar({ st, desk, live }: { st: GameState; desk: DeskCtl; live: boolean }) {
  const me = st.player, F = st.facs[me], rep = useMemo(() => ledger(st, me), [live ? st.turn * 3 + Math.floor(st.day / 30) : st]), d = dateOf(st.turn, st.flags.emperor === 'gone'), ce = d.era.startsWith('公元');
  /** 顶栏一律写一个月的数 */
  const month = (k: ResId) => total(rep[k]) / 3;
  const props = (k: ResId) => ({ 'data-tut': 'res-' + k, onClick: () => desk.set({ res: k }), ...tip({ h: RES_NAME[k], s: `${q(k, F[k], true)} · 每月 ${dq(k, month(k), true)}`, rows: tipRows(rep[k], (v) => dq(k, v / 3)), g: k }, true) });
  const short = (k: ResId) => (k === 'grain' ? grainShort(F, total(rep.grain)) : k === 'coin' && F.coin + month(k) < 0);
  return (
    <div class={'top' + (d.era.length + F.name.length > 8 ? ' tight' : '')}>
      <button class="me" onClick={() => desk.fac(me)} {...tip({ h: F.name, b: '本方势力。点击查看概况；名称由来见[[names|势力名]]。' })}><Seal st={st} f={me} s={24} /><span class="me-n">{F.name}</span></button>
      <div class="res-main">
        {TOP_RES.map((k) => {
          const n = month(k), flat = dq(k, n) === '±0';
          return (
            <button key={k} class={'res' + (short(k) ? ' warn' : '')} {...props(k)}>
              <I n={RES_ICON[k]} s={15} />
              <span class="res-v">{qs(k, F[k])}</span>
              <span class={'res-d ' + (flat ? '' : n > 0 ? 'up' : 'down')}>{dqs(k, n)}</span>
            </button>
          );
        })}
      </div>
      <div class="res-more">
        {MORE_RES.map((k) => <button key={k} class="res2" {...props(k)}><I n={RES_ICON[k]} s={12} /><span>{qs(k, F[k])}</span></button>)}
      </div>
      <button class="date" onClick={() => desk.set({ help: 'season' })} {...tip({ h: `${d.era}${d.season}`, s: ce ? '' : `公元 ${d.year} 年`, b: '时间逐日推进，可随时暂停。攻城每十天一次，钱粮于月底结算，人事于[[season|季]]末判定。点击典籍可查阅全部词条。' })}>
        <span class="date-main">{d.era} · {d.season}</span>
        {st.over ? <span class="date-sub">终局</span> : <DateText st={st} ce={!ce} />}
      </button>
      <MuteBtn />
      <button class="menu-btn" onClick={() => desk.set({ menu: true })} aria-label="菜单"><I n="menu" s={17} /></button>
    </div>
  );
}
