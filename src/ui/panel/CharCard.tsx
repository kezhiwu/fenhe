// 人物详情：其人（本事、性情、家世、往事）、交情（谁和他好、谁和他有过节，每条都有缘由）、来往（明里的、暗里的、恩威赏罚）
import { TRAITS } from '../../data/people';
import { ZZ_NAME } from '../../data/people_early';
import { STAT_ABBR } from '../../i18n/tr';
import { EST, TIER_NAME, tierOf } from '../../engine/core/estdata';
import { RULES } from '../../engine/core/rules';
import type { Character, GameState } from '../../engine/core/types';
import { hz, odds, q, sgn, tx } from '../../engine/core/units';
import { absDay, ageOf, char, dateOf, facName } from '../../engine/core/util';
import { isF, mainWife, wivesOf } from '../../engine/world/family';
import { adopt, behead, COURT, execute, exile, marry, persuade, persuadeChance, release, study, swear, whyAdopt, whyExecute, whyExile, whyMarry, whyStudy, whySwear } from '../../engine/people/court';
import { busyWith, deedCost, type DeedId, deedOdds, DEEDS, deedsFor, PRESENTS, startDeed } from '../../engine/people/deeds';
import { isKid, myKin, single } from '../../engine/people/home';
import { estateOf, rivalsOf } from '../../engine/people/posts';
import { circle, debtTo, liking, SECRETS, TEMPER, temperOf, tieName, view } from '../../engine/people/ties';
import { loyaltyTarget, recruitChar, recruitCost, reward, title } from '../../engine/realm/diplo';
import { Face, Portrait } from '../kit/Face';
import { Act, Bar, Seal } from '../kit/common';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { chengShort, postText } from '../kit/words';
import { ActFn } from '../state/live';
import { Heart, Temper } from './heart';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';

type Tab = 'who' | 'ties' | 'deal';
/** 交情从 −100 到 100 的一把尺 */
function Rule({ v }: { v: number }) {
  return <span class="tierule" aria-label={`交情 ${v}`}><i style={{ left: `${v < 0 ? 50 + v / 2 : 50}%`, width: `${Math.abs(v) / 2}%`, background: v < 0 ? '#A8322A' : '#4E7A52' }} /><b style={{ left: `${50 + v / 2}%` }} /></span>;
}
const Parts = ({ list, n = 9 }: { list: { label: string; v: number; keep?: boolean }[]; n?: number }) => (
  <ul class="why">{[...list].sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, n).map((p, i) => <li key={i} class={p.v < 0 ? 'dn' : 'up'}><span>{tx(p.label)}{p.keep === false && <small> 渐淡</small>}</span><b>{sgn(p.v)}</b></li>)}</ul>
);

export function CharCard({ st, id, act, onClose, onChar, onMatch }: { st: GameState; id: string; act: ActFn; onClose: () => void; onChar: (id: string) => void; onMatch?: (id: string) => void }) {
  const [tab, setTab] = useState<Tab>('who'), [pick, setPick] = useState<DeedId | null>(null), [present, setPresent] = useState('jin'), [say, setSay] = useState<string | null>(null);
  const ch = char(st, id);
  if (!ch) return null;
  const me = st.player, F = st.facs[me], R0 = char(st, F.ruler);
  const kid = isKid(st, ch), dead = ch.status === 'dead', female = isF(ch);
  const inFac = ch.status === 'active' && st.facs[ch.fac]?.alive;
  const isRuler = inFac && st.facs[ch.fac].ruler === ch.id;
  const mine = ch.status === 'active' && ch.fac === me && !isRuler;
  const myCaptive = ch.status === 'captive' && ch.captor === me;
  const lt = inFac && !isRuler && ch.fac === me ? loyaltyTarget(st, ch.id) : null;
  const known = ch.known || ch.fac === me || female || !!R0 && (ch.father === R0.id);
  const man = char(st, ch.spouse);
  const status = dead ? (ch.retired ? '归老于乡' : '已故') : ch.status === 'unborn' ? (kid ? '尚未成人' : `尚未出仕（${ch.debut ?? '?'} 年）`) : ch.status === 'home' ? (man ? `${man.name}之${ch.rank === 'con' ? '侧室' : '妻'}` : ch.fac !== 'none' && st.facs[ch.fac] ? `居${facName(st, ch.fac)}` : '居于乡里') : ch.status === 'free' || ch.status === 'captive' ? postText(st, ch.id) : isRuler ? `${facName(st, ch.fac)}之主` : `${facName(st, ch.fac)} · ${postText(st, ch.id)}`;

  // 亲族
  const link = (c: Character | undefined) => c ? <a key={c.id} class="chip btnchip" onClick={() => { onChar(c.id); setTab('who'); setPick(null); }}>{(c.status !== 'unborn' || isKid(st, c)) && <Face st={st} ch={c} s={16} />}{c.name}{c.status === 'dead' ? <small>故</small> : c.status === 'unborn' ? <small>幼</small> : null}</a> : null;
  const kids = st.chars.filter((c) => c.father === ch.id || c.mother === ch.id);
  const rows: [string, (Character | undefined)[]][] = [
    [female ? '夫' : '妻', female ? [man] : wivesOf(st, ch.id)], ['父', [char(st, ch.father)]], ['母', [char(st, ch.mother)]], ['子女', kids],
    ['手足', ch.father ? st.chars.filter((c) => c.father === ch.father && c.id !== ch.id) : []],
    ['结义', ch.sworn ? [char(st, ch.sworn)] : st.chars.filter((c) => c.sworn === ch.id && c.status !== 'dead')], ['义父', [char(st, ch.adopted)]], ['义子', st.chars.filter((c) => c.adopted === ch.id)],
    ['姻亲', [char(st, ch.inlaw)]], ['师', [char(st, ch.tutor)]], ['受托辅佐', [char(st, ch.regent)]], ['不和', rivalsOf(st, ch)],
  ];
  const vw = R0 && ch.id !== R0.id && !dead && !kid ? view(st, ch, R0) : null;
  const ring = !dead && !kid ? circle(st, ch, 5) : { good: [], bad: [] };
  const list = R0 && !dead && !kid ? deedsFor(st, me, ch) : [];
  const now = absDay(st), k = recruitCost(st, me);
  const wed = onMatch && !dead && !kid && ageOf(st, ch) >= 18 && (ch.fac === me) && ch.status !== 'captive' && (female ? single(st, ch) && myKin(st, me).includes(ch) : wivesOf(st, ch.id).length < 4) && !F.suits?.some((s) => s.who === ch.id);
  const busyO = busyWith(st, me, false), busyD = busyWith(st, me, true);
  const run = (d: DeedId) => { const n0 = st.log[0]?.text; let why: string | null = null; act((s) => { why = startDeed(s, me, d, id, absDay(s), d === 'gift' ? present : undefined); setSay(DEEDS[d].days <= 1 && s.log[0]?.text !== n0 ? s.log[0].text : null); }); if (!why) setPick(null); };

  const Tile = ({ d }: { d: DeedId }) => {
    const x = DEEDS[d], o = deedOdds(st, me, d, ch, d === 'gift' ? present : undefined);
    return <button data-deed={d} class={'deed' + (x.dark ? ' dark' : '') + (pick === d ? ' on' : '') + (o.block ? ' no' : '')} onClick={() => setPick(pick === d ? null : d)}><I n={x.icon} s={15} /><b>{x.name}</b><small>{o.block ? '暂不可行' : x.days <= 1 ? '即时' : chengShort(o.p)}</small></button>;
  };
  const P = pick ? DEEDS[pick] : null, PO = pick ? deedOdds(st, me, pick, ch, pick === 'gift' ? present : undefined) : null, PC = pick ? deedCost(pick, pick === 'gift' ? present : undefined) : null;
  const tabs: [Tab, string][] = [['who', '其人'], ...(!dead && !kid ? [['ties', '交情']] as [Tab, string][] : []), ...(list.length || mine || myCaptive || ch.status === 'free' || ch.id === F.ruler ? [['deal', ch.id === F.ruler ? '修身' : '来往']] as [Tab, string][] : [])];
  const T = tabs.some(([t]) => t === tab) ? tab : 'who';

  return (
    <div class="modal-back" onClick={onClose}>
      <div class="modal charcard" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={ch.name}>
        <div class="cp">
          <Portrait st={st} ch={ch} cls="cp-img" />
          <div class="cp-n"><b class="brush">{ch.name}</b><small>{ch.status === 'unborn' && !kid ? `生于 ${ch.born} 年` : dead ? `年${ageOf(st, ch)}` : `${ageOf(st, ch)}岁`}</small></div>
          <div class="cp-s">{ch.fac !== 'none' && st.facs[ch.fac] && !dead && <Seal st={st} f={ch.fac} s={14} />}{status}</div>
          {vw && <button class="cp-h" onClick={() => setTab('ties')} {...tip({ h: `对主公的看法：${tieName(vw.v)}`, rows: vw.parts.map((p) => [p.label, sgn(p.v), p.v < 0 ? 'bad' : 'good']) })}><Heart v={vw.v} /><Rule v={vw.v} /></button>}
          {ch.fac === me && ch.status === 'active' && !isRuler && <div class="cp-l"><i>忠</i><Bar v={ch.loyalty} w={74} /><b>{Math.round(ch.loyalty)}</b></div>}
          <div class="cp-tags">{F.heir === ch.id && ch.fac === me ? <span class="tag">储</span> : null}{ch.titled ? <span class="tag">封</span> : null}{debtTo(ch, R0?.id) ? <span class="tag bond" {...tip({ h: '欠主公人情', b: debtTo(ch, R0?.id)!.why })}>欠情</span> : null}{debtTo(R0, ch.id) ? <span class="tag" {...tip({ h: '主公欠其人情', b: debtTo(R0, ch.id)!.why })}>恩人</span> : null}{ch.grip?.by === me ? <span class="tag bond" {...tip({ h: '握有把柄', b: `${SECRETS[ch.grip.k].name}：${SECRETS[ch.grip.k].note}。` })}>把柄</span> : null}</div>
        </div>
        <div class="cq">
          <div class="cq-t">{tabs.map(([t, n]) => <button key={t} class={T === t ? 'on' : ''} onClick={() => { setTab(t); setSay(null); }}>{n}</button>)}<button class="x" onClick={onClose} aria-label="关闭"><I n="close" /></button></div>
          <div class="cq-b" key={T}>
            {T === 'who' && <>
              <div class="cq-st">{([ch.lead, ch.war, ch.wit, ch.pol]).map((v, i) => <span key={i} {...tip('stats')}><i>{STAT_ABBR[i]}</i><b class={v >= 17 ? 'hi' : ''}>{v}</b><Bar v={v} max={20} w={62} tone={v >= 17 ? '#A8322A' : '#5A4632'} /></span>)}</div>
              <div class="cq-line"><i>性情</i>{known ? <><Temper ch={ch} /><span>{TEMPER[temperOf(ch)].note}</span><small>喜{TEMPER[temperOf(ch)].like}</small></> : <span class="muted">未详。可经登门、对酌或打探得知。</span>}</div>
              {ch.traits.length > 0 && <div class="cq-line"><i>特质</i>{ch.traits.map((t) => <span key={t} class="trait big" {...tip({ h: t, b: TRAITS[t]?.note ?? '', g: 'traits' })}>{t}<small>{TRAITS[t]?.note}</small></span>)}</div>}
              {ch.zz && <div class="cq-line" data-tut="prov" {...tip('rating')}><i>出处</i>{ZZ_NAME[ch.zz as keyof typeof ZZ_NAME]}<span class="stars">{'★'.repeat(ch.yy ?? 0)}{'☆'.repeat(5 - (ch.yy ?? 0))}</span></div>}
              {ch.status !== 'unborn' && !dead && !female && (() => { const g = estateOf(st, ch), E = inFac ? st.facs[ch.fac]?.estates?.[g] : undefined; return <div class="cq-line" data-est-of={g} {...tip({ h: EST[g].name, b: EST[g].note, g: 'estates' })}><i>出身</i><I n={EST[g].icon} s={11} />{EST[g].name}{E && <span class={E.app < 0 ? 'bad' : 'muted'}>集团{TIER_NAME[tierOf(E.app)]}</span>}</div>; })()}
              {ch.note && <div class="cq-line"><i>其事</i><span>{ch.note}</span></div>}
              <div class="cc-rel">{rows.filter(([, xs]) => xs.some(Boolean)).map(([n, xs]) => <span key={n}><i>{n}</i>{xs.map(link)}</span>)}</div>
              {!!ch.tales?.length && (
                <div class="cc-tales"><i>往事</i>{ch.tales.slice(-7).reverse().map((t) => { const d = dateOf(t.t, st.flags.emperor === 'gone'); return <span key={t.t + t.x}><small>{`${d.era}${d.season}`}</small>{tx(t.x)}</span>; })}</div>
              )}
            </>}
            {T === 'ties' && <div class="cq-ties">
              {vw && <section><h4>对主公的看法<b class={vw.v < 0 ? 'bad' : 'good'}>{sgn(vw.v)}</b></h4>{vw.parts.length ? <Parts list={vw.parts} /> : <p class="muted">素无往来。</p>}</section>}
              {lt && <section><h4>忠诚<b>{Math.round(ch.loyalty)} → {Math.max(0, Math.min(100, Math.round(lt.v)))}</b></h4><Parts list={lt.parts.filter((p) => Math.round(p.v))} /></section>}
              <section class="wide"><h4>亲厚</h4>{ring.good.length ? ring.good.map(({ c, v }) => <Mate key={c.id} st={st} a={ch} c={c} v={v} onChar={onChar} />) : <p class="muted">无亲近之人。</p>}</section>
              <section class="wide"><h4>嫌隙</h4>{ring.bad.length ? ring.bad.map(({ c, v }) => <Mate key={c.id} st={st} a={ch} c={c} v={v} onChar={onChar} />) : <p class="muted">无嫌隙。</p>}</section>
            </div>}
            {T === 'deal' && <>
              {say && <p class="info good">{tx(say)}</p>}
              {[busyO, busyD].map((d) => d && <p key={d.k} class="info"><I n={DEEDS[d.k as DeedId].icon} s={12} /> {d.to === id ? '正在进行：' : `与${char(st, d.to)?.name ?? ''}的来往尚未结束：`}{DEEDS[d.k as DeedId].name}，尚需{hz(Math.max(0, d.due - now))}日。</p>)}
              {list.length > 0 && <>
                <Group name="公开">{list.filter((d) => !DEEDS[d].dark).map((d) => <Tile key={d} d={d} />)}</Group>
                {list.some((d) => DEEDS[d].dark) && <Group name="暗中">{list.filter((d) => DEEDS[d].dark).map((d) => <Tile key={d} d={d} />)}</Group>}
              </>}
              {P && PO && PC && (
                <div class={'deal' + (P.dark ? ' dark' : '')}>
                  <div class="deal-l">
                    <p>{P.note}</p>
                    {pick === 'gift' && <div class="sgr">{PRESENTS.map((g) => <button key={g.id} class={present === g.id ? 'on' : ''} onClick={() => setPresent(g.id)}>{g.name}<small>{g.horse ? `马${g.horse} 钱${q('coin', g.coin)}` : `钱${q('coin', g.coin)}`}</small></button>)}</div>}
                    <span class="up">{P.good}</span>{P.bad && <span class="dn">{P.bad}</span>}
                  </div>
                  <div class="deal-r">
                    <div class="oddbox"><b>{PO.block ? '—' : chengShort(PO.p)}</b></div>
                    <div class="oddparts">{PO.block ? <span class="bad">{PO.block}</span> : PO.parts.map((p) => <span key={p.label} class={p.v < 0 ? 'dn' : 'up'}>{p.label}</span>)}</div>
                    <button class="btn" disabled={!!PO.block} data-sfx="choose" onClick={() => run(pick!)}>{P.name}<small>{[PC.coin ? `钱${q('coin', PC.coin)}` : '', PC.horse ? `马${PC.horse}` : '', P.days > 1 ? `${hz(P.days)}日` : ''].filter(Boolean).join('，') || '立即生效'}</small></button>
                  </div>
                </div>
              )}
              {mine && (
                <Group name="恩威" k="power">
                  <div class="acts2 wrap">
                    <Act brush icon="gift" label="赏" cost={<><I n="coin" s={10} />{q('coin', RULES.rewardCoin)}</>} why={F.coin < RULES.rewardCoin ? '钱不足' : null} tip={{ g: 'reward', s: `忠诚 +${RULES.rewardLoyalty}` }} onClick={() => act((s) => { reward(s, id); })} />
                    <Act brush icon="prestige" label="封" cost={<><I n="prestige" s={10} />{q('prestige', RULES.titlePrestige)}</>} why={ch.titled ? '已封过' : F.prestige < RULES.titlePrestige ? '名望不足' : null} tip={{ g: 'title', s: `忠诚 +${RULES.titleLoyalty}，长期 +15` }} onClick={() => act((s) => { title(s, id); })} />
                    {!female && <Act brush icon="ally" label="结义" cost={<><I n="prestige" s={10} />{q('prestige', COURT.swear.prestige)}</>} why={whySwear(st, id)} tip={{ g: 'sworn', s: '忠诚长期 +40，不受离间' }} onClick={() => act((s) => swear(s, id))} />}
                    {wed && !female && <Act brush icon="order" label={mainWife(st, id) ? '做媒纳室' : '做媒'} tip={{ h: '为其议婚', b: '为其选择人家并遣媒，成婚后交情上升；许以本家宗女则上升更多。' }} onClick={() => onMatch!(id)} />}
                    {!female && <Act brush icon="order" label="许以宗女" cost={<><I n="coin" s={10} />{q('coin', COURT.marry.coin)}</>} why={whyMarry(st, id)} tip={{ g: 'marry', s: '忠诚长期 +15' }} onClick={() => act((s) => marry(s, id))} />}
                    {!female && <Act brush icon="person" label="收为义子" cost={<><I n="prestige" s={10} />{q('prestige', COURT.adopt.prestige)}</>} why={whyAdopt(st, id)} tip={{ g: 'adopt', s: '忠诚长期 +20，可立为储' }} onClick={() => act((s) => adopt(s, id))} />}
                    <Act brush icon="sci" label="劝学" cost={<><I n="coin" s={10} />{q('coin', COURT.study.coin)}</>} why={whyStudy(st, id)} tip={{ g: 'study', s: '谋 +1，统或政 +1' }} onClick={() => act((s) => { study(s, id); })} />
                    <Act brush icon="arrow" label="放逐" cost={<><I n="legit" s={10} />−{q('legit', COURT.exile.legit)}</>} why={whyExile(st, id)} tip="exile" onClick={() => act((s) => { exile(s, id); })} cls="danger" />
                    <Act brush icon="swords" label="赐死" cost={<><I n="legit" s={10} />−{q('legit', COURT.execute.legit)}</>} why={whyExecute(st, id)} tip="execute" onClick={() => act((s) => { execute(s, id); })} cls="danger" />
                  </div>
                </Group>
              )}
              {isRuler && ch.fac === me && (
                <div class="acts2 wrap">
                  <Act brush icon="sci" label="劝学" cost={<><I n="coin" s={10} />{q('coin', COURT.study.coin)}</>} why={whyStudy(st, id)} tip={{ g: 'study', s: '谋 +1，统或政 +1' }} onClick={() => act((s) => { study(s, id); })} />
                  {wed && <Act brush icon="order" label={mainWife(st, id) ? '纳室' : '议婚'} onClick={() => onMatch!(id)} />}
                </div>
              )}
              {myCaptive && (
                <div class="acts2 wrap">
                  <Act brush icon="person" label="劝降" cost={<><I n="prestige" s={10} />{q('prestige', COURT.persuade.prestige)} · {odds(persuadeChance(st, me, id))}</>} why={F.prestige < COURT.persuade.prestige ? '名望不足' : null} tip="persuade" onClick={() => act((s) => { persuade(s, me, id); })} />
                  <Act brush icon="peace" label="释放" cost={<><I n="prestige" s={10} />+{q('prestige', COURT.release.prestige)}</>} tip={{ g: 'release', s: st.facs[ch.fac]?.alive ? `${facName(st, ch.fac)}好感 +${COURT.release.opinion}` : '放归乡里' }} onClick={() => act((s) => release(s, me, id))} />
                  <Act brush icon="swords" label="斩首" cost={<><I n="legit" s={10} />−{q('legit', COURT.behead.legit)}</>} tip="behead" onClick={() => act((s) => behead(s, me, id))} cls="danger" />
                </div>
              )}
              {ch.status === 'free' && (
                <div class="acts2 wrap">
                  <Act brush icon="person" label="征辟" cost={<><I n="prestige" s={10} />{q('prestige', k.prestige)} <I n="coin" s={10} />{q('coin', k.coin)}</>} why={F.prestige < k.prestige ? '名望不足' : F.coin < k.coin ? '钱不足' : null} tip="recruit" onClick={() => act((s) => { recruitChar(s, me, id); })} />
                </div>
              )}
            </>}
          </div>
        </div>
      </div>
    </div>
  );
}

const Group = ({ name, k, children }: { name: string; k?: string; children: ComponentChildren }) => <div class="dgrp" data-dg={k}><span class="dgrp-n">{name}</span><div class="dgrp-b">{children}</div></div>;
/** 交情页里的一位：是谁、什么交情、最要紧的一条缘由 */
function Mate({ st, a, c, v, onChar }: { st: GameState; a: Character; c: Character; v: number; onChar: (id: string) => void }) {
  const ps = view(st, a, c).parts, top = ps.filter((p) => Math.sign(p.v) === Math.sign(v)).sort((x, y) => Math.abs(y.v) - Math.abs(x.v)).slice(0, 2), back = liking(st, c, a);
  return (
    <button class="mate" onClick={() => onChar(c.id)} {...tip({ h: `${a.name}对${c.name}的看法`, s: tieName(v), rows: [...ps.map((p) => [p.label, sgn(p.v), p.v < 0 ? 'bad' : 'good'] as [string, string, 'good' | 'bad']), [`${c.name}的看法`, sgn(back), back < 0 ? 'bad' : 'good']] })}>
      <Face st={st} ch={c} s={26} /><span><b>{c.name}</b><small>{top.map((p) => p.label).join('，')}</small></span><em class={v < 0 ? 'bad' : 'good'}>{sgn(v)}</em>
    </button>
  );
}
