// 事件卡：地图当中一扇小窗。上头一条横幅（场面图或那座城），下面是正文和选项；四周地图照样看得见
import { EN, SEMI } from '../../i18n/lang';
import type { Character, GameState, News } from '../../engine/core/types';
import { tx } from '../../engine/core/units';
import { dateOf, DAYS } from '../../engine/core/util';
import { dueEvent } from '../../engine/tales/pace';
import { cityUrl, sceneOf } from '../art/cityart';
import { visitor } from '../art/portrait';
import { eventScene, sceneUrl } from '../art/scenes';
import { Portrait } from '../kit/Face';
import { Banner, useFit, Win } from '../kit/Win';
import { Seal } from '../kit/common';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { monthDay } from '../state/clock';
import { TreeCard } from '../tree/Card';

interface Opt { id: string; label: string; effects: string[]; disabled?: string }
interface Card { key: string; t: number; day?: number; title: string; body: string; portrait?: string; with?: string; data?: Record<string, string | number>; options?: Opt[]; effects?: string[] }

/** 事件里提到的人：“#编号”认准那一位；写名字的先找活着的，再找故去的，都没有就看是不是过客 */
const whoIs = (st: GameState, name?: string): Character | undefined =>
  name?.startsWith('#') ? st.chars.find((c) => c.id === name.slice(1)) : name ? st.chars.find((c) => c.name === name && c.status !== 'dead' && c.status !== 'unborn') ?? st.chars.find((c) => c.name === name) ?? visitor(st, name) : undefined;

/** 甲乙丙丁的选项：左边做什么，右边有什么后果 */
export function Options({ list, onPick }: { list: { id: string; label: string; effects: string[]; why?: string }[]; onPick: (id: string) => void }) {
  return (
    <div class="ev2-opts">
      {list.map((o, i) => (
        <button key={o.id} class="ev-opt" data-sfx="choose" disabled={!!o.why} onClick={() => onPick(o.id)}>
          <i class="ev2-n">{(EN ? 'ABCDE' : '甲乙丙丁戊')[i]}</i>
          <span class="ev2-l"><b data-lit>{o.label}</b><small>{o.why && <em>{tx(o.why)}</em>}{o.effects.map(tx).join(SEMI)}</small></span>
        </button>
      ))}
    </div>
  );
}

/** 当事人的小像，半截压在横幅上，省出正文的地方 */
export const Busts = ({ st, list }: { st: GameState; list: Character[] }) => (list.length ? (
  <div class="evw-who">
    {list.map((c) => <figure key={c.id}><Portrait st={st} ch={c} />{c.fac && c.fac !== 'none' && st.facs[c.fac] ? <Seal st={st} f={c.fac} s={15} /> : null}<figcaption class={c.name.length > 4 ? "sm" : ""}>{c.name}</figcaption></figure>)}
  </div>
) : null);

function EventCard({ st, e, l, r, onPick, onClose, onFold }: { st: GameState; e: Card; l?: number; r?: number; onPick?: (id: string) => void; onClose?: () => void; onFold?: () => void }) {
  const [box, fit] = useFit();
  const d = dateOf(e.t, st.flags.emperor === 'gone'), a = whoIs(st, e.portrait), b = whoIs(st, e.with);
  const sc = eventScene(e, st), pic = sceneOf(st, e);
  // 名场面里主角已经画在图上；当事人是玩家自己时也不必再放一张
  const busts = sc && !sc.bust ? [] : [a, b].filter((c): c is Character => !!c && (!sc || c.id !== st.facs[st.player]?.ruler));
  // 题目长、又有人像占着地方时，日期只写几月几日，年号顶栏上有
  const tight = [...tx(e.title)].length * (EN ? 13 : 27) > 250 - busts.length * 70;
  const sub = e.day === undefined ? `${d.era} · ${d.season}` : tight ? monthDay(e.t, e.day) : `${d.era} · ${monthDay(e.t, e.day)}`;
  return (
    <Win cls={'evw fit' + fit + ' w' + busts.length} label={e.title} l={l} r={r} top={!!onClose} onClose={onClose}>
      <Banner src={sc ? sceneUrl(sc.id) : cityUrl(pic.back ?? pic.pic)} y={sc ? sc.y : 58} title={tx(e.title)} sub={sub} full
        tools={onFold ? <button data-sfx="page" onClick={onFold} aria-label="先看地图" {...tip({ h: '先看地图', b: '收起此事件，可点击右下角「待决事件」重新打开。处理之前时间暂停。' })}><I n="min" s={13} /></button> : onClose ? <button onClick={onClose} aria-label="关闭"><I n="close" s={13} /></button> : null} />
      <Busts st={st} list={busts} />
      <div class="evw-b" ref={box}>
        <p class="ev2-body" data-lit>{tx(e.body)}</p>
        {e.effects && e.effects.length > 0 && <p class="info">{e.effects.map(tx).join(SEMI)}</p>}
      </div>
      <div class="evw-f">
        {e.options ? <Options list={e.options.map((o) => ({ ...o, why: o.disabled }))} onPick={(id) => onPick?.(id)} /> : <button class="btn" onClick={onClose}>确认</button>}
      </div>
    </Win>
  );
}

/** 要玩家拿主意的事 */
export function PendingCard({ st, l, r, high, onPick, onFold }: { st: GameState; l: number; r: number; high?: boolean; onPick: (id: string, opt: string) => void; onFold?: () => void }) {
  const ev = dueEvent(st);
  if (ev?.def === 'tree') return <TreeCard key={ev.id} st={st} ev={ev} l={l} r={r} high={high} onPick={(o) => onPick(ev.id, o)} onFold={onFold} />;
  return ev ? <EventCard key={ev.id} st={st} e={{ ...ev, key: ev.id, t: st.turn, day: st.day }} l={l} r={r} onPick={(o) => onPick(ev.id, o)} onFold={onFold} /> : null;
}

/** 这条大事是哪天的；没记日子的旧消息，只知道是上一季 */
export const newsDate = (n: News) => (n.d === undefined ? { t: n.t - 1 } : { t: Math.floor(n.d / DAYS) + 1, day: n.d % DAYS });
/** 点开的一条天下大事：同一版式，只看不选 */
export const NewsCard = ({ st, n, onClose }: { st: GameState; n: News; onClose: () => void }) =>
  <EventCard key={n.h} st={st} e={{ key: n.h, ...newsDate(n), title: n.h, body: n.b, portrait: n.p, effects: n.e }} onClose={onClose} />;
