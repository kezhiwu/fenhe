// 事件卡。有场面图的：图占左边，文字和选项在右边一栏，点图可看全景；没有的：人物立绘或城市图在左，文字在右
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Character, GameState, News } from '../engine/types';
import { facName, dateOf } from '../engine/util';
import { tx } from '../engine/units';
import { EN, SEMI } from '../i18n/lang';
import { initial } from '../i18n/tr';
import { sceneOf } from './cityart';
import { CityBack, CityPic } from './City';
import { Portrait } from './Face';
import { I } from './icons';
import { visitor } from './portrait';
import { eventScene, sceneUrl } from './scenes';

interface Opt { id: string; label: string; effects: string[]; disabled?: string }
interface Card { key: string; t: number; title: string; body: string; portrait?: string; with?: string; data?: Record<string, string | number>; options?: Opt[]; effects?: string[] }

/** 事件里提到的人：先找活着的，再找故去的，都没有就看是不是过客 */
const whoIs = (st: GameState, name?: string): Character | undefined =>
  name ? st.chars.find((c) => c.name === name && c.status !== 'dead' && c.status !== 'unborn') ?? st.chars.find((c) => c.name === name) ?? visitor(st, name) : undefined;

function EventCard({ st, e, onPick, onClose }: { st: GameState; e: Card; onPick?: (id: string) => void; onClose?: () => void }) {
  const [peek, setPeek] = useState(false), [bad, setBad] = useState(false);
  const d = dateOf(e.t, st.flags.emperor === 'gone'), a = whoIs(st, e.portrait), b = whoIs(st, e.with);
  const sc = bad ? undefined : eventScene(e);
  // 字多装不下时，文字栏逐级放宽、收紧，尽量不用滚动就看得到所有选项
  const box = useRef<HTMLDivElement>(null), [fit, setFit] = useState(0), [fonts, setFonts] = useState(0);
  // 字体到齐后字宽会变，再量一次
  useEffect(() => {
    let on = true;
    const again = () => { if (on) setFonts((n) => n + 1); };
    document.fonts?.ready.then(again);
    document.fonts?.addEventListener('loadingdone', again);
    return () => { on = false; document.fonts?.removeEventListener('loadingdone', again); };
  }, []);
  useLayoutEffect(() => { const el = box.current; if (el && fit < 3 && el.scrollHeight > el.clientHeight + 1) setFit(fit + 1); }, [fit, fonts, !!sc]);
  useEffect(() => {
    if (!sc) return;
    const k = (x: KeyboardEvent) => { if (x.key === 'Escape') setPeek(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [!!sc]);

  const body = <p class="ev2-body">{tx(e.body)}</p>;
  const words = (
    <>
      {e.effects && e.effects.length > 0 && <p class="info">{e.effects.map(tx).join(SEMI)}</p>}
      <div class="ev2-opts">
        {e.options?.map((o, i) => (
          <button key={o.id} class="ev-opt" data-sfx="choose" disabled={!!o.disabled} onClick={() => onPick?.(o.id)}>
            <i class="ev2-n">{(EN ? 'ABCDE' : '甲乙丙丁戊')[i]}</i>
            <span class="ev2-l"><b>{o.label}</b><small>{o.effects.map(tx).join(SEMI)}</small></span>
          </button>
        ))}
        {!e.options && <button class="btn" onClick={onClose}>知道了</button>}
      </div>
    </>
  );
  const head = <div class="ev2-h"><small>{d.era} · {d.season}</small><h2>{tx(e.title)}</h2></div>;

  if (sc) {
    // 图里的主公只画了背影，当事人是玩家自己时就不必再放一张立绘
    const busts = sc.bust ? [a, b].filter((c): c is Character => !!c && c.id !== st.facs[st.player]?.ruler) : [];
    return (
      <div class={'ev-scn fit' + fit + (peek ? ' peek' : '')} role="dialog" aria-label={e.title} onClick={(x) => x.stopPropagation()}>
        <img class="scn-img" src={sceneUrl(sc.id)} style={{ '--x': `${-(sc.x && sc.x + fit * 0.03) * 100}%` }} alt="" draggable={false} onError={() => setBad(true)} onClick={() => setPeek(!peek)} />
        <button class="scn-eye" data-sfx="page" onClick={() => setPeek(!peek)}><I n="eye" s={13} />{peek ? '回到正文' : '看全图'}</button>
        {peek && <b class="scn-cap brush" onClick={() => setPeek(false)}>{tx(e.title)}</b>}
        <div class="scn-card" ref={box}>
          <div class="scn-top">
            {busts.length > 0 && <div class="scn-busts">{busts.map((c) => <figure key={c.id}><Portrait st={st} ch={c} /><figcaption>{c.name}{c.fac && c.fac !== 'none' && st.facs[c.fac] ? <small>{facName(st, c.fac)}</small> : null}</figcaption></figure>)}</div>}
            {head}
            {body}
          </div>
          {words}
        </div>
      </div>
    );
  }

  const pic = sceneOf(st, e);
  return (
    <div class="modal-back ev-back" onClick={onClose && ((x) => { x.stopPropagation(); if (!(x.target as Element).closest('.modal')) onClose(); })}>
      {pic.back && a && <CityBack key={pic.back} id={pic.back} />}
      <div class="modal event2">
        <div class={'ev2-pic' + (a && b ? ' duo' : '')}>
          {a && b ? [a, b].map((c) => <div key={c.id} class="ev2-half"><Portrait st={st} ch={c} /><b>{c.name}</b></div>)
            : a ? <Portrait st={st} ch={a} /> : <CityPic key={e.key} id={pic.pic} at={pic.at} glyph={initial(e.portrait ?? e.title)} />}
          {a && !b && <div class="ev2-who"><b>{a.name}</b>{a.fac && st.facs[a.fac] ? <small>{st.facs[a.fac].name}</small> : null}</div>}
        </div>
        <div class="ev2-r">{head}{body}{words}</div>
      </div>
    </div>
  );
}

/** 要玩家拿主意的事 */
export function PendingCard({ st, onPick }: { st: GameState; onPick: (id: string, opt: string) => void }) {
  const ev = st.pending[0];
  return <EventCard key={ev.id} st={st} e={{ ...ev, key: ev.id, t: st.turn }} onPick={(o) => onPick(ev.id, o)} />;
}

/** 季报里点开的一条天下大事：同一版式，只看不选 */
export const NewsCard = ({ st, n, onClose }: { st: GameState; n: News; onClose: () => void }) =>
  <EventCard st={st} e={{ key: n.h, t: n.t - 1, title: n.h, body: n.b, portrait: n.p, effects: n.e }} onClose={onClose} />;
