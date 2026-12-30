// 家室：主公一家几口、谁和谁是什么人；给谁说亲、请谁教孩子、立谁为储。议婚另开一窗，人选一排排看。
import type { Character, GameState } from '../../engine/core/types';
import { hz } from '../../engine/core/units';
import { absDay, ageOf, char, facName } from '../../engine/core/util';
import { isF, mainWife, wivesOf } from '../../engine/world/family';
import { modsText } from '../../engine/world/mods';
import { type DeedId, DEEDS } from '../../engine/people/deeds';
import { bestOf, type Cand, goHome, isKid, kidsOf, kinWord, myKin, serve, single, whyServe, wifeMods } from '../../engine/people/home';
import { liking } from '../../engine/people/ties';
import { Choose } from '../kit/Choose';
import { Face, Portrait } from '../kit/Face';
import { Bar } from '../kit/common';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { chengShort } from '../kit/words';
import { ActFn } from '../state/live';
import { Heart, Stats, Temper } from '../panel/heart';

/** 正在办的事：媒人、来往，还剩几天 */
export function Doings({ st, onChar }: { st: GameState; onChar: (id: string) => void }) {
  const F = st.facs[st.player], now = absDay(st), ds = [F.deeds?.open, F.deeds?.dark].filter((d): d is NonNullable<typeof d> => !!d);
  if (!ds.length && !F.suits?.length) return null;
  const Row = ({ icon, a, text, d0, due }: { icon: string; a: Character; text: string; d0: number; due: number }) => (
    <button class="doing" onClick={() => onChar(a.id)}><I n={icon} s={12} /><Face st={st} ch={a} s={18} /><span>{text}</span><Bar v={now - d0} max={Math.max(1, due - d0)} w={44} tone="#5A4632" /><small>还有{hz(Math.max(0, due - now))}日</small></button>
  );
  return (
    <div class="doings">
      {ds.map((d) => { const c = char(st, d.to), x = DEEDS[d.k as DeedId]; return c && x ? <Row key={d.k} icon={x.icon} a={c} text={`${x.name} · ${c.name}`} d0={d.d0} due={d.due} /> : null; })}
      {F.suits?.map((s) => { const c = char(st, s.who); return c ? <Row key={s.key} icon="gift" a={c} text={`为${c.name}求${isF(c) ? '配' : '娶'}${s.c.ch.name}（${chengShort(s.p)}）`} d0={s.d0} due={s.due} /> : null; })}
    </div>
  );
}

function Kin({ st, c, tag, sub, onChar, children, big }: { st: GameState; c: Character; tag: string; sub?: string; onChar: (id: string) => void; children?: preact.ComponentChildren; big?: boolean }) {
  const kid = isKid(st, c), dead = c.status === 'dead', R0 = char(st, st.facs[st.player].ruler)!;
  return (
    <div class={'kin' + (big ? ' big' : '') + (dead ? ' gone' : '')}>
      <button class="kin-p" onClick={() => onChar(c.id)} aria-label={c.name}><Portrait st={st} ch={c} cls="kin-img" /><i class={'kin-tag' + (isF(c) ? ' f' : '')}>{tag}</i></button>
      <div class="kin-b">
        <div class="kin-n"><b class="brush">{c.name}</b><small>{dead ? '已故' : `${ageOf(st, c)}岁`}</small></div>
        {!dead && <div class="kin-l"><Temper ch={c} />{c.id !== R0.id && !kid && <Heart v={liking(st, c, R0)} />}</div>}
        {!dead && <Stats ch={c} />}
        {sub && <small class="kin-s">{sub}</small>}
        {!dead && children && <div class="kin-a">{children}</div>}
      </div>
    </div>
  );
}

export function HomeSheet({ st, act, onChar, onMatch }: { st: GameState; act: ActFn; onChar: (id: string) => void; onMatch: (id: string) => void }) {
  const me = st.player, F = st.facs[me], R0 = char(st, F.ruler)!;
  const wives = isF(R0) ? [char(st, R0.spouse)].filter((c): c is Character => !!c && c.status !== 'dead') : wivesOf(st, R0.id);
  const kids = kidsOf(st, R0.id), sibs = myKin(st, me).filter((c) => c.id !== R0.id && c.father !== R0.id && c.mother !== R0.id), mo = char(st, R0.mother), fa = char(st, R0.father);
  const alone = st.chars.filter((c) => c.status === 'active' && c.fac === me && c.id !== R0.id && !isF(c) && !sibs.includes(c) && c.father !== R0.id && single(st, c)).sort((a, b) => b.lead + b.war + b.wit + b.pol - a.lead - a.war - a.wit - a.pol);
  const teachers = st.chars.filter((c) => c.status === 'active' && c.fac === me && c.id !== R0.id && bestOf(c) >= 12).sort((a, b) => bestOf(b) - bestOf(a)).slice(0, 24);
  const canWed = (c: Character) => c.status !== 'dead' && !isKid(st, c) && ageOf(st, c) >= 18 && (isF(c) ? single(st, c) : wivesOf(st, c.id).length < 4) && !F.suits?.some((s) => s.who === c.id);
  const Match = ({ c }: { c: Character }) => (canWed(c) ? <button class="mini on" onClick={() => onMatch(c.id)}>{mainWife(st, c.id) ? '纳室' : '议婚'}</button> : null);
  const wm = !isF(R0) && wives[0]?.rank === 'wife' ? wifeMods(wives[0]) : {};
  return (
    <div class="home">
      <Doings st={st} onChar={onChar} />
      <div class="hm-row">
        <Kin st={st} c={R0} tag="主公" big onChar={onChar} sub={[fa && fa.status !== 'dead' ? `父${fa.name}` : '', mo && mo.status !== 'dead' ? `母${mo.name}在堂` : ''].filter(Boolean).join('，') || undefined}><Match c={R0} /></Kin>
        <span class="hm-knot" aria-hidden="true"><I n="order" s={16} /></span>
        {wives.length ? wives.map((w) => <Kin key={w.id} st={st} c={w} tag={isF(w) ? (w.rank === 'wife' ? '正室' : '侧室') : '夫婿'} onChar={onChar} sub={w.id === wives[0].id && Object.keys(wm).length ? `持家：${modsText(wm)}` : w.house && w.house !== w.name ? `出自${w.house}` : undefined}>
          {isF(w) && w.status === 'home' && !whyServe(st, w.id) && <button class="mini" onClick={() => act((s) => serve(s, w.id))} {...tip({ h: '请其出仕', b: '可任主将、太守或军师。朝中老臣将有异议：大义 −3，士族好感 −5。' })}>出仕</button>}
          {isF(w) && w.status === 'active' && <button class="mini ghost" onClick={() => act((s) => goHome(s, w.id))}>归家</button>}
        </Kin>) : <div class="hm-none"><b class="brush">{isF(R0) ? '尚无夫婿' : '尚无正室'}</b><span>{isF(R0) ? '尚未成婚。夫婿主持家务，可增益府库、民心与军心。' : '尚未娶妻。正室主持家务，可增益府库、民心与军心。'}</span><button class="btn" onClick={() => onMatch(R0.id)}>议婚</button></div>}
      </div>
      <div class="sub-h">{kids.some((k) => k.status !== 'dead') ? `子女 ${hz(kids.filter((k) => k.status !== 'dead').length)} 人` : '子女'}</div>
      <div class="hm-row">
        {kids.map((c) => {
          const kid = isKid(st, c), age = ageOf(st, c), m = char(st, c.mother), t = char(st, c.tutor), son = !isF(c);
          return (
            <Kin key={c.id} st={st} c={c} tag={F.heir === c.id ? '储' : kinWord(st, me, c)} onChar={onChar} sub={[m ? `${m.name}所出` : '', c.spouse || (son && mainWife(st, c.id)) ? `配${(son ? mainWife(st, c.id) : char(st, c.spouse))?.name}` : '', !kid && c.fac !== me && c.status !== 'dead' && c.fac !== 'none' ? `在${facName(st, c.fac)}` : ''].filter(Boolean).join('，') || undefined}>
              {kid && age >= 6 && <Choose now={t} none="择师" list={() => [...teachers]} say={(x) => <>{x.name} {['统', '武', '谋', '政'][[x.lead, x.war, x.wit, x.pol].indexOf(bestOf(x))]}{bestOf(x)}</>} set={(v) => act((s) => { char(s, c.id)!.tutor = v; })} attrs={{ 'aria-label': `${c.name}的师傅`, ...tip({ h: '择师', b: '受教期间，师傅最擅长的能力增长较快，性情亦受其影响，至成年为止。' }) }} />}
              {kid && t && <small class="kin-s">从{t.name}学</small>}
              {kid && age < 6 && <small class="kin-s">尚在襁褓</small>}
              {!kid && c.fac === me && <Match c={c} />}
              {!kid && c.fac === me && isF(c) && c.status === 'home' && !whyServe(st, c.id) && <button class="mini" onClick={() => act((s) => serve(s, c.id))} {...tip({ h: '准其出仕', b: '可任主将、太守或军师。朝中老臣将有异议：大义 −3，士族好感 −5。' })}>出仕</button>}
              {!kid && c.fac === me && F.heir !== c.id && (c.status === 'active' || c.status === 'home') && <button class="mini ghost" onClick={() => act((s) => { s.facs[me].heir = c.id; })} {...tip({ h: `立${c.name}为储`, g: 'heir' })}>立储</button>}
            </Kin>
          );
        })}
        {!kids.length && <span class="muted">尚无子女</span>}
      </div>
      {sibs.length > 0 && <><div class="sub-h">手足</div><div class="hm-row">{sibs.map((c) => <Kin key={c.id} st={st} c={c} tag={kinWord(st, me, c)} onChar={onChar}><Match c={c} /></Kin>)}</div></>}
      {alone.length > 0 && <>
        <div class="sub-h" {...tip({ h: '为部下议婚', b: '为未婚部下议婚，成婚后交情上升；许以本家宗女则上升更多。' })}>未婚部下</div>
        <div class="chips">{alone.slice(0, 18).map((c) => <span key={c.id} class="chip"><a onClick={() => onChar(c.id)}><Face st={st} ch={c} s={18} />{c.name}</a><small>{ageOf(st, c)}岁</small>{F.suits?.some((s) => s.who === c.id) ? <small>媒人在途</small> : <button class="mini" data-wed={c.id} onClick={() => onMatch(c.id)}>做媒</button>}</span>)}</div>
      </>}
    </div>
  );
}

export type { Cand };
