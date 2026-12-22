// 谋士献策：季报里一栏，季中也能从提醒里打开（立绘 + 说辞 + 采纳/驳回）
import { adoptCounsel, counselText, rejectCounsel } from '../engine/counsel';
import type { GameState } from '../engine/types';
import { dateOf } from '../engine/util';
import { tx } from '../engine/units';
import { EN, SEMI } from '../i18n/lang';
import { Face, Portrait } from './Face';

type Act = (fn: (s: GameState) => void) => void;

function Opts({ st, i, act, done }: { st: GameState; i: number; act: Act; done: () => void }) {
  const t = counselText(st, i)!;
  return (
    <div class="ev2-opts">
      <button class="ev-opt" data-sfx="choose" disabled={!!t.why} onClick={() => { act((s) => adoptCounsel(s, i)); done(); }}>
        <i class="ev2-n">{EN ? 'A' : '甲'}</i>
        <span class="ev2-l"><b>{t.why ? `采纳（${t.why}）` : '采纳'}</b><small>{t.adopt.map(tx).join(SEMI)}</small></span>
      </button>
      <button class="ev-opt" data-sfx="choose" onClick={() => { act((s) => rejectCounsel(s, i)); done(); }}>
        <i class="ev2-n">{EN ? 'B' : '乙'}</i>
        <span class="ev2-l"><b>驳回</b><small>{t.reject.map(tx).join(SEMI)}</small></span>
      </button>
    </div>
  );
}

/** 季报顶上一行：谁献策、说辞开头，点开看详情 */
export function CounselInline({ st, i, onOpen }: { st: GameState; i: number; onOpen: () => void }) {
  const t = counselText(st, i);
  if (!t) return null;
  return (
    <button class="cs-inline" onClick={onOpen}>
      <Face st={st} ch={t.by} s={34} />
      <span class="cs-who"><b class="brush">{t.by.name}</b><small>{`${t.role}献策`}</small></span>
      <span class="cs-say1">{tx(t.say)}</span>
      <span class="cs-go">听其详</span>
    </button>
  );
}

/** 点开看详情：和事件卡同一版式。断了一条，还有另一条就接着看 */
export function CounselModal({ st, i, act, onClose, onNext }: { st: GameState; i: number; act: Act; onClose: () => void; onNext: (i: number) => void }) {
  const t = counselText(st, i);
  const n = st.counsels?.length ?? 0;
  if (!t) return null;
  const d = dateOf(st.turn, st.flags.emperor === 'gone');
  return (
    <div class="modal-back ev-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class="modal event2 counsel2">
        <div class="ev2-pic">
          <Portrait st={st} ch={t.by} />
          <div class="ev2-who"><b>{t.by.name}</b><small>{t.role}</small></div>
        </div>
        <div class="ev2-r">
          <div class="ev2-h"><small>{d.era} · {d.season}</small><h2>{`${t.role}献策`}</h2></div>
          <p class="ev2-body">{tx(t.say)}</p>
          <Opts st={st} i={i} act={act} done={() => (n > 1 ? onNext(0) : onClose())} />
          <div class="cs-foot">
            {n > 1 && <button class="mini ghost" onClick={() => onNext(1 - i)}>再听另一策</button>}
            <button class="mini ghost" onClick={onClose}>容后再议</button>
          </div>
        </div>
      </div>
    </div>
  );
}
