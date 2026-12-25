// 家室：主公一家几口、谁和谁是什么人；给谁说亲、请谁教孩子、立谁为储。议婚另开一窗，人选一排排看。
import { useState } from 'preact/hooks';
import { DEEDS, type DeedId } from '../engine/deeds';
import { absDay } from '../engine/clock';
import { CAND, type Cand, candidates, bestOf, GIFTS, goHome, isKid, kidsOf, kinWord, myKin, propose, serve, single, SUIT_DAYS, suitCost, suitGains, suitOdds, wifeMods, whyServe } from '../engine/home';
import { modsText } from '../engine/mods';
import { liking, TEMPER, temperOf, tieName } from '../engine/ties';
import type { Character, GameState } from '../engine/types';
import { hz, q } from '../engine/units';
import { EN } from '../i18n/lang';
import { ageOf, char, facName } from '../engine/util';
import { STAT_ABBR } from '../i18n/tr';
import { Bar } from './common';
import { Face, Portrait } from './Face';
import { I } from './icons';
import type { ActFn } from './Panels';
import { tip } from './tip';
import { isF, mainWife, wivesOf } from '../engine/family';

/** 几成：短写，用在格子里 */
export const cheng = (p: number) => { const n = Math.min(9, Math.max(1, Math.round(p * 10))); return EN ? `${n}/10` : p >= 0.995 ? '必成' : p < 0.05 ? '不足一成' : `${hz(n)}成`; };
/** 性情小签 */
export const Temper = ({ ch }: { ch: Character }) => { const t = TEMPER[temperOf(ch)]; return <span class={'tmp t-' + temperOf(ch)} {...tip({ h: `性情${t.name}`, b: t.note, rows: [['喜', t.like, 'good'], ['忌', t.hate, 'bad']] })}>{t.name}</span>; };
/** 四样本事，最拿手的标红 */
export const Stats = ({ ch }: { ch: Character }) => { const b = bestOf(ch); return <span class="hm-st">{([ch.lead, ch.war, ch.wit, ch.pol]).map((v, i) => <span key={i} class={v === b ? 'hi' : ''}><i>{STAT_ABBR[i]}</i>{v}</span>)}</span>; };
/** 交情：一颗心的深浅 */
export const Heart = ({ v }: { v: number }) => <span class={'heart' + (v < -14 ? ' cold' : v >= 40 ? ' warm' : '')}><I n="order" s={11} />{tieName(v)}</span>;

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
      {F.suits?.map((s) => { const c = char(st, s.who); return c ? <Row key={s.key} icon="gift" a={c} text={`为${c.name}求${isF(c) ? '配' : '娶'}${s.c.ch.name}（${cheng(s.p)}）`} d0={s.d0} due={s.due} /> : null; })}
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
              {kid && age >= 6 && <select value={c.tutor ?? ''} aria-label={`${c.name}的师傅`} onChange={(e) => act((s) => { const k = char(s, c.id)!, v = (e.target as HTMLSelectElement).value; k.tutor = v || undefined; })} {...tip({ h: '择师', b: '受教期间，师傅最擅长的能力增长较快，性情亦受其影响，至成年为止。' })}><option value="">择师</option>{teachers.map((x) => <option key={x.id} value={x.id}>{x.name} {['统', '武', '谋', '政'][[x.lead, x.war, x.wit, x.pol].indexOf(bestOf(x))]}{bestOf(x)}</option>)}</select>}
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

/** 议婚：左边一排人选，右边把账算清楚 */
export function MatchWin({ st, id, act, onClose, onChar }: { st: GameState; id: string; act: ActFn; onClose: () => void; onChar: (id: string) => void }) {
  const me = st.player, who = char(st, id), F = st.facs[me];
  const L = who ? candidates(st, me, id) : [];
  const [key, setKey] = useState(L[0]?.key ?? ''), [rank, setRank] = useState<'wife' | 'con'>(who && !isF(who) && mainWife(st, id) ? 'con' : 'wife'), [gift, setGift] = useState<0 | 1 | 2>(1), [kind, setKind] = useState('');
  if (!who) return null;
  const woman = isF(who), shown = kind ? L.filter((c) => c.kind === kind) : L, c = shown.find((x) => x.key === key) ?? shown[0];
  const kinds = [...new Set(L.map((x) => x.kind))];
  const o = c && suitOdds(st, me, id, c, rank, gift), g = c && suitGains(st, me, id, c, rank);
  const go = () => { let ok = false; act((s) => { ok = propose(s, me, id, c!.key, rank, gift, absDay(s)); }); if (ok) onClose(); };
  return (
    <div class="modal-back" onClick={onClose}>
      <div class="modal match" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="议婚">
        <div class="modal-h"><I n="order" s={16} /><span>{woman ? `为${who.name}择婿` : mainWife(st, id) ? `为${who.name}纳室` : `为${who.name}议婚`}</span>
          <div class="mt-tabs"><button class={kind ? '' : 'on'} onClick={() => setKind('')}>全部</button>{kinds.map((k) => <button key={k} class={kind === k ? 'on' : ''} onClick={() => setKind(k)} {...tip({ h: CAND[k].name, rows: [['收益', CAND[k].good, 'good'], ['代价', CAND[k].bad, 'bad']] })}>{CAND[k].name}</button>)}</div>
          <button class="x" onClick={onClose} aria-label="关闭"><I n="close" /></button></div>
        {!c ? <p class="info">暂无年貌相当的人家。一两年后可再查看，疆域与名望提高后人选增多。</p> : (
          <div class="mt">
            <div class="mt-l">
              {shown.map((x) => { const p = suitOdds(st, me, id, x, rank, gift); return (
                <button key={x.key} class={'cand' + (x.key === c.key ? ' on' : '')} onClick={() => setKey(x.key)}>
                  <Portrait st={st} ch={x.ch} cls="cand-img" />
                  <span class="cand-b">
                    <span class="cand-n"><b class="brush">{x.ch.name}</b><small>{ageOf(st, x.ch)}岁</small></span>
                    <span class="cand-w"><i class={'ck k-' + x.kind}>{CAND[x.kind].name}</i>{x.who}</span>
                    <span class="cand-t"><Temper ch={x.ch} /><Stats ch={x.ch} /></span>
                  </span>
                  <em class={p.block ? 'no' : p.p >= 0.6 ? 'hi' : p.p < 0.3 ? 'lo' : ''}>{p.block ? '不可' : cheng(p.p)}</em>
                </button>
              ); })}
            </div>
            <div class="mt-r">
              <div class="pair">
                <figure onClick={() => onChar(who.id)}><Portrait st={st} ch={who} cls="pair-img" /><figcaption>{who.name}<small>{ageOf(st, who)}</small></figcaption></figure>
                <span class="pair-x"><I n="order" s={22} /></span>
                <figure><Portrait st={st} ch={c.ch} cls="pair-img" /><figcaption>{c.ch.name}<small>{ageOf(st, c.ch)}</small></figcaption></figure>
                <div class="pair-t">
                  <span><i class={'ck k-' + c.kind}>{CAND[c.kind].name}</i>{c.who}</span>
                  {c.ch.note && <span class="muted">{c.ch.note}</span>}
                  <span>性情{TEMPER[temperOf(c.ch)].name}：{TEMPER[temperOf(c.ch)].note}</span>
                  {c.ch.traits.length > 0 && <span>{c.ch.traits.map((t) => <i key={t} class="trait">{t}</i>)}</span>}
                </div>
              </div>
              <div class="mt-o">
                <div class="sgr"><span>名分</span>{(['wife', 'con'] as const).map((r) => <button key={r} class={rank === r ? 'on' : ''} onClick={() => setRank(r)}>{r === 'wife' ? '正室' : '侧室'}</button>)}</div>
                <div class="sgr"><span>{woman ? '嫁妆' : '聘礼'}</span>{GIFTS.map((x, i) => <button key={i} class={gift === i ? 'on' : ''} onClick={() => setGift(i as 0 | 1 | 2)} {...tip({ h: x.name, b: x.note })}>{x.name}<small>{q('coin', suitCost(c, i as 0 | 1 | 2))}</small></button>)}</div>
              </div>
              <div class="mt-g">
                {g!.good.map((x) => <span key={x} class="up">{x}</span>)}
                {g!.bad.map((x) => <span key={x} class="dn">{x}</span>)}
              </div>
              <div class="mt-f">
                <div class="oddbox"><b>{o!.block ? '—' : cheng(o!.p)}</b><small>把握</small></div>
                <div class="oddparts">{o!.block ? <span class="bad">{o!.block}</span> : o!.parts.map((p) => <span key={p.label} class={p.v < 0 ? 'dn' : 'up'}>{p.label}</span>)}</div>
                <button class="btn" disabled={!!o!.block} data-sfx="choose" onClick={go}>遣媒<small>{hz(SUIT_DAYS[c.kind])}日有回音</small></button>
              </div>
            </div>
          </div>
        )}
        {F.coin < 20 && <p class="info bad">府库不足以支付聘礼。</p>}
      </div>
    </div>
  );
}
export type { Cand };
