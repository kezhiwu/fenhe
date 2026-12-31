// 右侧栏：一家势力。国势、关系、和战，谈和约的条款也在这里。
import { TRAITS } from '../../data/abroad/traits';
import { isFar, strange } from '../../data/tribes';
import { SEMI } from '../../i18n/lang';
import { armiesOf } from '../../engine/core/armies';
import { RULES } from '../../engine/core/rules';
import type { Faction, GameState, PeaceTerm } from '../../engine/core/types';
import { hz, men, q, sgn, tx } from '../../engine/core/units';
import { ageOf, atWar, char, countiesOf, county, enemiesOf, facName, rel, scoreOf, size } from '../../engine/core/util';
import { apart, borders, isTribe, power, rankTitle } from '../../engine/world/facts';
import { strainTip } from './Strain';
import { heirCandidates } from '../../engine/world/family';
import { friendly, roughBatt } from '../../engine/world/fog';
import { modsText } from '../../engine/world/mods';
import { realmy } from '../../engine/world/spheres';
import { COURT, kinAcceptance, marryHouses } from '../../engine/people/court';
import { annex, annexReqs, breakFree, makeVassal, vassalAcceptance } from '../../engine/people/life';
import { allyAcceptance, breakAlliance, callToArms, canDeclare, casusBelli, declareWar, gift, makeAlliance, peaceAcceptance, peaceWill } from '../../engine/realm/diplo';
import { campaignCost, launch, whyCampaign } from '../../engine/realm/grand';
import { jointWar } from '../../engine/world/wary';
import { STRAIN } from '../../engine/realm/strain';
import { applyTerms, demandTerms, hasTerm, TERM_NAME, termCost, termsAcceptance, termsFrom, termText } from '../../engine/realm/peace';
import { capitalOf } from '../art/cityart';
import { Face } from '../kit/Face';
import { Act, RelBar, Seal, Y } from '../kit/common';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { ActFn } from '../state/live';
import { CityHead } from '../scene/City';
import { ForeignBox, GuestActs, SummonActs, TribeBox } from './FacActs';
import { Fore, foreRows, WaryBox } from './Wary';
import { useState } from 'preact/hooks';

export function FacPanel({ st, f, act, onCounty, onLook, onChar, onClose }: { st: GameState; f: string; act: ActFn; onCounty: (id: string) => void; onLook: (id: string) => void; onChar: (id: string) => void; onClose: () => void }) {
  const [deal, setDeal] = useState<PeaceTerm[] | null>(null);
  const F = st.facs[f];
  if (!F) return null;
  const me = st.player;
  const self = f === me;
  const remote = !self && apart(st, me, f); // 远在天边，还说不上话
  const abroad = strange(me, f) && !borders(st, me, f); // 通了使，还隔着千山万水
  const cs = countiesOf(st, f);
  const batt = armiesOf(st, f).reduce((s, a) => s + size(a), 0);
  const known = self || friendly(st, me, f);
  const r = rel(st, me, f);
  const ruler = char(st, F.ruler);
  const gens = st.chars.filter((x) => x.fac === f && x.status === 'active').sort((a, b) => b.lead + b.wit - a.lead - a.wit).slice(0, 5);
  const enemies = enemiesOf(st, f);
  const pa = !self && r.war ? peaceAcceptance(st, f, me) : null;
  const aa = !self && !r.war && !r.ally ? allyAcceptance(st, f, me) : null;
  const dw = self ? null : canDeclare(st, me, f);
  const cb = self ? null : casusBelli(st, me, f), camp = campaignCost(st, me);
  const subs = Object.values(st.facs).filter((o) => o.alive && o.overlord === f);
  const heir = ruler ? heirCandidates(st, f, ruler.id)[0] : undefined;
  const va = !self && F.alive && !F.overlord ? vassalAcceptance(st, me, f) : null;
  const ar = F.overlord === me ? annexReqs(st, me, f) : null;
  const ka = !self && F.alive && !r.war && !r.kin ? kinAcceptance(st, f, me) : null;
  return (
    <div class="side">
      <CityHead key={f} st={st} c={capitalOf(st, f)}>
        <Seal st={st} f={f} s={24} />{ruler && <Face st={st} ch={ruler} s={32} onClick={() => onChar(ruler.id)} />}
        <div class="side-t"><b>{F.name}{F.rank ? <small class="rank">{rankTitle(f, F.rank)}</small> : null}</b><span>{ruler ? <>{isTribe(f) && !realmy(f) ? '首领' : isTribe(f) && f !== me ? '国主' : '主公'} <a onClick={() => onChar(ruler.id)}>{ruler.name}</a>{`（${ageOf(st, ruler)} 岁） · 治所 `}</> : '治所 '}<a onClick={() => onCounty(F.capital)}>{county(st, F.capital).name}</a>{strange(me, f) ? ' · 外国' : isTribe(f) && !realmy(f) ? ' · 部族' : F.minor ? ' · 小势力' : ''}</span></div>
        <button class="x" onClick={onClose} aria-label="关闭"><I n="close" /></button>
      </CityHead>
      <div class="side-b">
        {!F.alive && <div class="bad">此势力已覆灭</div>}
        <div class="statrow">
          <Y n="county" v={cs.length} t="county" /><Y n="pop" v={q('pop', cs.reduce((s, c) => s + c.pop, 0))} t="pop" /><Y n="shield" v={known ? men(batt) : roughBatt(batt)} t={known ? { h: '兵力', s: `${men(batt)}人` } : { h: '兵力', s: `斥候估计${roughBatt(batt)}`, g: 'fog' }} />
          <Y n="prestige" v={q('prestige', F.prestige)} t="prestige" /><Y n="legit" v={q('legit', F.legit)} t="legit" /><Y n="sci" v={F.techs.length} t={{ h: '已得方略', s: `${F.techs.length} 项`, g: 'tech' }} />
        </div>
        {!remote && <div class="statrow"><Y n="grain" v={q('grain', F.grain)} t="grain" /><Y n="coin" v={q('coin', F.coin)} t="coin" /><Y n="iron" v={q('iron', F.iron)} t="iron" /><Y n="horse" v={q('horse', F.horse)} t="horse" /><span class="y" {...tip('exhaustion')}>厌战 {Math.round(F.exhaustion)}</span>{(F.strain ?? 0) >= 1 && <span class={'y' + (F.strain! >= STRAIN.heed ? ' bad' : '')} {...tip(strainTip(st, f))}>内忧 {Math.round(F.strain!)}</span>}</div>}
        <div class="statrow">
          {st.flags.emperor === f && <span class="y good" {...tip('emperor')}><I n="legit" s={12} />天子在此</span>}
          {F.guest && <span class="y" {...tip('guest')}>客居<a onClick={() => onCounty(st.facs[F.guest!.host].capital)}>{facName(st, F.guest.host)}</a> · 宾主之谊 {Math.round(F.guest.trust)}</span>}
          {F.overlord && !F.guest && <span class="y" {...tip('vassal')}>依附<a onClick={() => onCounty(st.facs[F.overlord!].capital)}>{facName(st, F.overlord)}</a></span>}
          {subs.length > 0 && <span class="y" {...tip('vassal')}>附庸 {subs.map((o) => o.name).join('、')}</span>}
          {!remote && <span class="y" {...tip('heir')}>储 {heir ? <a onClick={() => onChar(heir.id)}>{heir.name}（{ageOf(st, heir)} 岁）</a> : <span class="bad">无</span>}</span>}
          {F.revenge && st.facs[F.revenge]?.alive && <span class="y bad" {...tip('revenge')}>誓报血仇：{facName(st, F.revenge)}</span>}
        </div>
        {!self && (
          <div class="relrow">
            <span class="y">{r.war ? <><I n="war" s={13} c="#A8322A" />交战</> : r.ally ? <><I n="ally" s={13} c="#2F6B3A" />同盟</> : r.truce > 0 ? <><I n="truce" s={13} />停战 {r.truce} 季</> : <><I n="peace" s={13} />和平</>}</span>
            {r.kin && <span class="y good" {...tip('kin')}><I n="order" s={12} />姻亲</span>}
            <span class="y" {...tip('opinion')}>好感 <RelBar v={r.opinion} /> {Math.round(r.opinion)}</span>
            {[[st.facs[me], f], [F, me]].map(([X, o]) => { const c = (X as Faction).campaign; return c && c.foe === o && <span class="y" {...tip({ h: `${(X as Faction).name}${c.name}`, b: `出征${c.camps}营，${hz(c.until - st.turn)} 季后判定成败。`, s: `已下 ${c.goals.filter((x) => county(st, x)?.owner === (X as Faction).id).length} 城` })}><I n="swords" s={12} />{(X as Faction).name}{c.name}·余{hz(c.until - st.turn)}季</span>; })}
            {r.war && <span class="y" {...tip('warscore')}>战争分 {sgn(scoreOf(st, me, f))}</span>}
            {!remote && <span class="y" {...tip({ h: '军力对比', b: '本方军力与对方之比，依营数、士气与郡数折算。' })}>军力对比 {Math.round((power(st, me) / Math.max(1, power(st, f))) * 100)}%</span>}
            {r.hostage && r.hostage.until > st.turn && <span class="y" {...tip('hostage')}><I n="person" s={12} />{char(st, r.hostage.ch)?.name}在{facName(st, r.hostage.by)}为质（{hz(r.hostage.until - st.turn)}季）</span>}
          </div>
        )}
        {!self && r.war && deal && <PeaceDeal st={st} f={f} deal={deal} setDeal={setDeal} onDone={(terms) => { act((s) => applyTerms(s, me, f, terms)); setDeal(null); }} />}
        {!self && F.alive && !remote && <WaryBox st={st} f={f} act={act} />}
        {!self && F.alive && strange(me, f) && !r.war && <ForeignBox st={st} f={f} act={act} onLook={onLook} />}
        {!self && F.alive && isTribe(f) && !isFar(f) && !r.war && <TribeBox st={st} f={f} act={act} />}
        {!self && F.alive && !remote && (
          <div class="acts2 wrap">
            {!r.war && !abroad && <Act icon="war" label="宣战" sfx="war" cost={cb ? `名正：${cb}` : <>师出无名 <I n="legit" s={10} />−{q('legit', RULES.declareLegitCost)}</>} why={dw} tip={{ g: cb ? 'war' : 'cb', s: cb ? `出师之名：${cb}` : '师出无名' }} onClick={() => act((s) => declareWar(s, me, f))} />}
            {!r.ally && !abroad && F.overlord !== me && borders(st, me, f) && countiesOf(st, me).length >= 5 && <Act icon="swords" sfx="war" label="大举出征" cost={<><I n="coin" s={10} />{q('coin', camp.coin)} <I n="grain" s={10} />{q('grain', camp.grain)}</>} why={whyCampaign(st, me, f)}
              tip={{ h: '大举出征', b: `投入储备的钱粮与兵源：立即征募${camp.camps}营，部署于边境要城，两年内进攻战力 +12%，围城 +30%。到期判定成败：攻取数城则名望与大义提高；攻取不足则名望、大义与部下忠诚下降，边将可能叛离。`, s: r.war ? '双方已在交战' : '同时向对方宣战' }} onClick={() => act((s) => { launch(s, me, f); })} />}
            {r.war && <Act icon="peace" label={deal ? '收起和约' : '议和'} why={pa && pa.why === '朝廷不与叛逆往来' ? pa.why : null} tip="peace" onClick={() => setDeal(deal ? null : [])} />}
            {!r.war && !r.ally && !abroad && <Act icon="ally" label="结盟" why={aa?.ok ? null : aa?.why} tip={{ g: 'ally', ok: aa?.ok ? [aa.why] : undefined }} onClick={() => act((s) => makeAlliance(s, me, f))} />}
            {r.ally && <Act icon="close" label="断盟" cost={<><I n="prestige" s={10} />−{q('prestige', 10)}</>} tip={{ h: '断盟', b: '名望受损，对方好感 −40。' }} onClick={() => act((s) => breakAlliance(s, me, f))} />}
            <Act icon="gift" label="赠礼" cost={<><I n="coin" s={10} />{q('coin', RULES.giftCoin)}</>} why={st.facs[me].coin < RULES.giftCoin ? '钱不足' : null} tip="gift" onClick={() => act((s) => { gift(s, me, f); })} />
            {ka && <Act brush icon="order" label="联姻" cost={<><I n="coin" s={10} />{q('coin', COURT.kin.coin)}</>} why={st.facs[me].coin < COURT.kin.coin ? '钱不足' : ka.ok ? null : ka.why} tip="kin" onClick={() => act((s) => marryHouses(s, me, f))} />}
            {va && !abroad && <Act icon="county" label="劝其归附" why={va.ok ? null : va.why} tip={{ g: 'vassal', ok: va.ok ? [va.why] : undefined, rows: foreRows(st, f, 'vassal') }} onClick={() => act((s) => makeVassal(s, me, f))} />}
            {!abroad && !isTribe(f) && !isTribe(me) && !F.court && F.overlord !== me && <SummonActs st={st} f={f} act={act} />}
            {F.overlord === me && <Act brush icon="merge" label="吞并" cost={<><I n="prestige" s={10} />{q('prestige', 30)}</>} why={ar} tip={{ g: 'annex', rows: foreRows(st, f, 'annex') }} onClick={() => act((s) => annex(s, me, f))} />}
            {!abroad && <GuestActs st={st} f={f} act={act} />}
            {st.facs[me].overlord === f && !st.facs[me].guest && <Act icon="war" label="自立" tip={{ h: '举兵自立', b: '与宗主开战，摆脱附庸身份。' }} onClick={() => act((s) => breakFree(s, me))} />}
            {r.ally && enemiesOf(st, me).filter((e) => !atWar(st, f, e)).map((e) => (
              <Act key={e} icon="swords" label={`请其攻${facName(st, e)}`} tip="calltoarms" onClick={() => act((s) => { const res = callToArms(s, me, f, e); if (!res.ok) s.log.unshift({ turn: s.turn, text: `${facName(s, f)}：${res.why}` }); })} />
            ))}
          </div>
        )}
        {TRAITS[f] && <div class="trait" {...tip({ h: `国本 · ${TRAITS[f].name}`, s: TRAITS[f].text, ok: [modsText(TRAITS[f].mods)], b: `志在：${TRAITS[f].dream}。` })}><b>{TRAITS[f].name}</b><span>{TRAITS[f].text}</span></div>}
        {enemies.length > 0 && <div class="info">其敌：{enemies.map((e) => facName(st, e)).join('、')}</div>}
        <div class="chars">
          {gens.map((x) => <a key={x.id} class="chip btnchip" onClick={() => onChar(x.id)} {...tip({ h: x.name, s: `统${x.lead} 武${x.war} 谋${x.wit} 政${x.pol}`, b: x.note ?? '' })}><I n="person" s={11} />{x.name}<small>统{x.lead} 武{x.war} 谋{x.wit} 政{x.pol}</small></a>)}
        </div>
        <div class="clist">{cs.map((c) => <a key={c.id} onClick={() => onCounty(c.id)}>{c.name}</a>)}</div>
      </div>
    </div>
  );
}

/** 和约：勾选双方条款，看对方肯不肯 */
function PeaceDeal({ st, f, deal, setDeal, onDone }: { st: GameState; f: string; deal: PeaceTerm[]; setDeal: (d: PeaceTerm[]) => void; onDone: (d: PeaceTerm[]) => void }) {
  const me = st.player;
  const take = termsFrom(st, f, me), give = termsFrom(st, me, f);
  const acc = termsAcceptance(st, f, me, deal);
  const will = peaceWill(st, f, me);
  const toggle = (t: PeaceTerm) => {
    if (hasTerm(deal, t)) setDeal(deal.filter((x) => JSON.stringify(x) !== JSON.stringify(t)));
    else setDeal([...deal.filter((x) => !(t.k === 'pay' && x.k === 'pay' && x.by === t.by)), t]);
  };
  const chip = (t: PeaceTerm, to: string) => (
    <button key={JSON.stringify(t)} class={'mini term' + (hasTerm(deal, t) ? ' on' : '')} onClick={() => toggle(t)} {...tip({ h: TERM_NAME[t.k], s: `折战争分 ${Math.round(termCost(st, t, to))}`, g: t.k === 'hostage' ? 'hostage' : 'peace' })}>
      {t.k === 'cede' ? county(st, t.c).name : t.k === 'pay' ? `钱 ${q('coin', t.coin)}` : t.k === 'hostage' ? `${char(st, t.ch)?.name}入质` : TERM_NAME[t.k]}<small>{Math.round(termCost(st, t, to))}</small>
    </button>
  );
  const suggest = () => {
    const sc = scoreOf(st, me, f);
    if (sc >= 0 && will > 0) setDeal(demandTerms(st, me, f, will, 0) ?? []);
    else if (will < 0) setDeal(demandTerms(st, f, me, -will + 4, -will) ?? []);
    else setDeal([]);
  };
  return (
    <div class="pact">
      <div class="sub-h" {...tip({ h: '和约', b: '各条款旁的数字为折算的[[warscore|战争分]]。“罢兵之意”为正时，表示对方仍可让步的数额。', g: 'peace' })}><I n="peace" s={12} />和约 <small class="muted">罢兵之意 {sgn(will)}</small></div>
      {jointWar(st, me, f) && <span class="info">对方已与各方约定不单独议和，罢兵之意 −25</span>}
      <div class="pact-col"><span class="lbl">要{facName(st, f)}让出</span>{take.length ? take.map((t) => chip(t, me)) : <span class="muted">无</span>}</div>
      <div class="pact-col"><span class="lbl">本方让出</span>{give.length ? give.map((t) => chip(t, f)) : <span class="muted">无</span>}</div>
      <div class="pact-sum">
        {deal.length ? deal.map((t) => tx(termText(st, t, t.by === me ? f : me))).join(SEMI) : '白和：各守现有地盘'}
        <b class={acc.ok ? 'good' : 'bad'}>{acc.why}</b>
      </div>
      <Fore st={st} gains={deal.flatMap((t) => (t.k === 'cede' && t.by === f ? [{ c: county(st, t.c), from: f }] : []))} how="cede" label="割地引起戒心" />
      <div class="acts2">
        <button class="mini" onClick={suggest}>按对方底线拟定</button>
        <button class="mini" disabled={!acc.ok} data-sfx="choose" onClick={() => onDone(deal)}>{deal.length ? '提出和约' : '提出白和'}</button>
      </div>
    </div>
  );
}
