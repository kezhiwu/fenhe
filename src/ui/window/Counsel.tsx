// 谋士献策：季报里一栏，季中也能从提醒里打开（立绘 + 说辞 + 采纳/驳回）
import type { GameState } from '../../engine/core/types';
import { tx } from '../../engine/core/units';
import { dateOf } from '../../engine/core/util';
import { adoptCounsel, counselText, rejectCounsel } from '../../engine/ai/counsel';
import { capitalOf, cityArt, cityUrl } from '../art/cityart';
import { Face } from '../kit/Face';
import { Banner, useFit, Win } from '../kit/Win';
import { I } from '../kit/icons';
import { monthDay } from '../state/clock';
import { Busts, Options } from './EventCard';

type Act = (fn: (s: GameState) => void) => void;

/** 季报顶上一行：谁献策、说辞开头，点开看详情 */
export function CounselInline({ st, i, onOpen }: { st: GameState; i: number; onOpen: () => void }) {
  const t = counselText(st, i);
  if (!t) return null;
  return (
    <button class="cs-inline" onClick={onOpen}>
      <Face st={st} ch={t.by} s={34} />
      <span class="cs-who"><b class="brush">{t.by.name}</b><small>{`${t.role}献策`}</small></span>
      <span class="cs-say1">{tx(t.say)}</span>
      <span class="cs-go">查看详情</span>
    </button>
  );
}

/** 点开看详情：和事件卡同一版式。断了一条，还有另一条就接着看 */
export function CounselModal({ st, i, l, r, act, onClose, onNext }: { st: GameState; i: number; l: number; r: number; act: Act; onClose: () => void; onNext: (i: number) => void }) {
  const t = counselText(st, i);
  const n = st.counsels?.length ?? 0;
  const [box, fit] = useFit();
  if (!t) return null;
  const d = dateOf(st.turn, st.flags.emperor === 'gone'), cap = capitalOf(st, st.player);
  const pick = (id: string) => { act((s) => (id === 'yes' ? adoptCounsel : rejectCounsel)(s, i)); if (n > 1) onNext(0); else onClose(); };
  return (
    <Win cls={'evw w1 fit' + fit} label={`${t.role}献策`} l={l} r={r} onClose={onClose}>
      <Banner src={cityUrl(cap ? cityArt(st, cap) : 'g_xian')} y={58} title={`${t.role}献策`} sub={`${d.era} · ${monthDay(st.turn, st.day)}`}
        tools={<button onClick={onClose} aria-label="容后再议"><I n="close" s={13} /></button>} />
      <Busts st={st} list={[t.by]} />
      <div class="evw-b" ref={box}>
        <p class="ev2-body">{tx(t.say)}</p>
      </div>
      <div class="evw-f">
        <Options onPick={pick} list={[{ id: 'yes', label: '采纳', effects: t.adopt, why: t.why ?? undefined }, { id: 'no', label: '驳回', effects: t.reject }]} />
        {n > 1 && <div class="cs-foot"><button class="mini ghost" onClick={() => onNext(1 - i)}>查看另一策</button></div>}
      </div>
    </Win>
  );
}
