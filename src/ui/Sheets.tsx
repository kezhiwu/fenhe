// 底部页签：郡县、人物、军务、方略、理念、外交、计策、决议
import { Offices, officeTitle } from './Offices';
import { countyOut, ledger, qName, trade } from '../engine/econ';
import { CourtSheet } from './Court';
import { HomeSheet } from './Home';
import { TradeSheet } from './Trade';
import { Closings, WorksSheet } from './Late';
import { friendly, roughBatt } from '../engine/fog';
import { IdeaSheet, MusterSheet, TechSheet } from './Systems';
import { loyaltyTarget, recruitChar, recruitCost, reward, schemeChance, schemeValid, SCHEMES, title } from '../engine/diplo';
import { RULES } from '../engine/rules';
import type { GameState, SchemeId } from '../engine/types';
import { ageOf, allied, armiesOf, atWar, char, countiesOf, county, facName, postOf, rel, scoreOf, size } from '../engine/util';
import { annex, annexReqs, breakFree, makeVassal, rankUp, rankUpReqs, stateName, vassalAcceptance } from '../engine/life';
import { isFar, strange } from '../data/tribes';
import { TRAITS as NATION } from '../data/abroad/traits';
import { unifyNeed } from '../engine/closing';
import { grandHave, grandOf, outsider, realmy } from '../engine/spheres';
import { tripTo } from '../engine/foreign';
import { TRAITS } from '../data/people';
import { behead, COURT, feast, feastCost, persuade, persuadeChance, release, whyFeast } from '../engine/court';
import { Act, Bar, RelBar, Seal, Y } from './common';
import { dqm, qm, hz, men, odds, q, sgn } from '../engine/units';
import { tip } from './tip';
import { Face, Portrait } from './Face';
import { I, RES_COLOR, RES_ICON, RES_NAME } from './icons';
import type { ActFn } from './Panels';
import { STAT_ABBR } from '../i18n/tr';
import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import { CODEX } from './codex';
import { Rich } from './tip';
import { markGuide, seenGuides } from './Prefs';
import { total, RANK_NAME, rankTitle, seats, apart, borders, isTribe } from '../engine/facts';
import { setAdvisor } from '../engine/posts';
import { heirCandidates } from '../engine/family';

export type SheetId = 'home' | 'realm' | 'trade' | 'court' | 'chars' | 'army' | 'tech' | 'idea' | 'mission' | 'diplo' | 'scheme' | 'decide' | 'works';
export const SHEETS: { id: SheetId; icon: string; name: string; g: string }[] = [
  { id: 'realm', icon: 'county', name: '郡县', g: 'county' },
  { id: 'trade', icon: 'trade', name: '工商', g: 'goods' },
  { id: 'court', icon: 'hall', name: '朝堂', g: 'estates' },
  { id: 'chars', icon: 'person', name: '人物', g: 'char' },
  { id: 'home', icon: 'order', name: '家室', g: 'home' },
  { id: 'army', icon: 'barracks', name: '军务', g: 'template' },
  { id: 'tech', icon: 'sci', name: '方略', g: 'tech' },
  { id: 'idea', icon: 'policy', name: '理念', g: 'idea' },
  { id: 'mission', icon: 'mission', name: '任务', g: 'mission' },
  { id: 'diplo', icon: 'ally', name: '外交', g: 'opinion' },
  { id: 'scheme', icon: 'scheme', name: '计策', g: 'scheme' },
  { id: 'decide', icon: 'prestige', name: '决议', g: 'rank' },
  { id: 'works', icon: 'wonder', name: '大役', g: 'works' },
];

export const SHEET_NAME = Object.fromEntries(SHEETS.map((x) => [x.id, x.name])) as Record<SheetId, string>;

/** 每页第一次打开：说明这页管什么（取典籍词条）、先做什么；点“确认”就不再出现 */
const GUIDE: Record<SheetId, { g: string[]; todo: string }> = {
  realm: { g: ['county'], todo: '标为“闲置”的郡可点击郡名安排营建，亦可开启“自动营建”。' },
  trade: { g: ['goods', 'route'], todo: '商路有空额时可开设新路；古迹可修缮，奇观可营造。' },
  court: { g: ['estates', 'policy'], todo: '先查看不满的集团并予以赏赐，再依需要推行政令。' },
  works: { g: ['works'], todo: '据有十五郡后可兴办大役。府库充裕时可择一项办理，效果永久。' },
  decide: { g: ['rank'], todo: '条件满足时可进位；主公年高时宜早立储君。' },
  army: { g: ['template', 'march'], todo: '可按编制一次征募成军；选中军团后点击地图远处城池，军团逐程行进。' },
  scheme: { g: ['scheme'], todo: '每季可施行一项计策，宜选胜算较高者。' },
  chars: { g: ['char'], todo: '忠诚偏低者可赏赐或加官；太守、军师空缺时宜委任。' },
  home: { g: ['home', 'match'], todo: '无正室时宜先议婚；子女满六岁后可择师。' },
  diplo: { g: ['opinion'], todo: '点击势力名打开详情，可宣战、结盟或议和。' },
  tech: { g: ['tech'], todo: '可选择一项方略研究，以免学闲置。' },
  idea: { g: ['idea'], todo: '有空槽时可放入一组理念。' },
  mission: { g: ['mission'], todo: '绿框为可推行的任务；未解锁的任务以红字标明尚缺的前置。' },
};
function Guide({ id, onHelp, onDone }: { id: SheetId; onHelp: (g: string) => void; onDone: () => void }) {
  const gd = GUIDE[id];
  return (
    <div class="guide">
      <div class="guide-l"><span class="guide-tag">初见</span></div>
      <div class="guide-r">
        {gd.g.map((g) => CODEX[g] && <p key={g}><b>{CODEX[g].t}</b><Rich text={CODEX[g].b} onGo={onHelp} /></p>)}
        <p class="guide-do"><I n="arrow" s={11} />{gd.todo}</p>
      </div>
      <div class="guide-acts">
        <button class="mini on" onClick={onDone}>确认</button>
        <button class="mini ghost" onClick={() => onHelp(gd.g[0])}>典籍</button>
      </div>
    </div>
  );
}

/** 五个分组：志 政 军 人 略。志是整屏的任务书（ui/tree/Page.tsx），其余点开是带页签的面板 */
export const GROUPS: { id: string; ch: string; name: string; tabs: SheetId[] }[] = [
  { id: 'zhi', ch: '志', name: '任务', tabs: ['mission'] },
  { id: 'zheng', ch: '政', name: '内政', tabs: ['realm', 'trade', 'court', 'works', 'decide'] },
  { id: 'jun', ch: '军', name: '军事', tabs: ['army', 'scheme'] },
  { id: 'ren', ch: '人', name: '人物', tabs: ['chars', 'home', 'diplo'] },
  { id: 'lue', ch: '略', name: '方略', tabs: ['tech', 'idea'] },
];
export const groupOf = (id: SheetId) => GROUPS.find((g) => g.tabs.includes(id))!;

export function Sheet({ id, st, act, onClose, onCounty, onFac, onSheet, onChar, onArmy, onHelp, onMatch }: { onMatch: (id: string) => void; id: SheetId; st: GameState; act: ActFn; onClose: () => void; onCounty: (id: string) => void; onFac: (f: string) => void; onSheet: (s: SheetId) => void; onChar: (id: string) => void; onArmy: (id: string) => void; onHelp: (g: string) => void }) {
  const [, bump] = useState(0);
  const fresh = !st.tutorial && !seenGuides().has(id);
  return (
    <div class="sheet-back" onClick={onClose}>
      <div class="sheet" onClick={(e) => e.stopPropagation()}>
        <div class="sheet-tabs">
          <span class="sheet-grp">{groupOf(id).ch}</span>
          {groupOf(id).tabs.map((sid) => { const s = SHEETS.find((x) => x.id === sid)!; return <button key={s.id} data-tut={'sheet-' + s.id} class={s.id === id ? 'on' : ''} onClick={() => onSheet(s.id)} {...tip(s.g)}>{s.name}</button>; })}
          <span class="sheet-sub" />
          <button class="x" onClick={onClose} aria-label="关闭"><I n="close" /></button>
        </div>
        <div class="sheet-body" key={id}>
          {fresh && <Guide id={id} onHelp={onHelp} onDone={() => { markGuide(id); bump((n) => n + 1); }} />}
          {id === 'realm' && <Realm st={st} act={act} onCounty={onCounty} />}
          {id === 'trade' && <TradeSheet st={st} act={act} onCounty={onCounty} />}
          {id === 'court' && <CourtSheet st={st} act={act} onChar={onChar} />}
          {id === 'chars' && <Chars st={st} act={act} onChar={onChar} />}
          {id === 'home' && <HomeSheet st={st} act={act} onChar={onChar} onMatch={onMatch} />}
          {id === 'army' && <MusterSheet st={st} act={act} onArmy={onArmy} />}
          {id === 'tech' && <TechSheet st={st} act={act} />}
          {id === 'idea' && <IdeaSheet st={st} act={act} />}
          {id === 'diplo' && <Diplo st={st} onFac={onFac} />}
          {id === 'scheme' && <Scheme st={st} act={act} />}
          {id === 'works' && <WorksSheet st={st} act={act} />}
          {id === 'decide' && <Decide st={st} act={act} onFac={onFac} onCounty={onCounty} onChar={onChar} />}
        </div>
      </div>
    </div>
  );
}

const YQ = { grain: 'grain', coin: 'coin', manpower: 'manpower', sci: 'sci' } as const;
function Realm({ st, act, onCounty }: { st: GameState; act: ActFn; onCounty: (id: string) => void }) {
  const me = st.player;
  const F = st.facs[me];
  const { rep } = ledger(st, me);
  const cs = countiesOf(st, me).sort((a, b) => b.pop - a.pop);
  return (
    <div>
      <div class="ledgers">
        {(['grain', 'coin', 'manpower', 'sci'] as const).map((k) => {
          const rows = rep[k].map((l) => ({ ...l, s: dqm(YQ[k], l.v) })).filter((l) => l.s !== '±0');
          return (
            <div key={k} class="lg">
              <div class="lg-h" style={{ color: RES_COLOR[k] }} {...tip(k)}><I n={RES_ICON[k]} s={14} />{RES_NAME[k]} <b>{q(YQ[k], F[k])}</b><span class={total(rep[k]) < 0 ? 'bad' : 'good'}>{dqm(YQ[k], total(rep[k]))}<i class="per">/月</i></span></div>
              {rows.map((l, i) => <div key={i} class="lg-r"><span>{l.label}</span><span class={l.v < 0 ? 'bad' : ''}>{l.s}</span></div>)}
            </div>
          );
        })}
      </div>
      <div class="acts2">
        <Act icon="trade" label="粜" cost={<><I n="grain" s={10} />{q('grain', RULES.sellGrain)} → <I n="coin" s={10} />{q('coin', RULES.sellCoin)}</>} why={F.grain < RULES.sellGrain ? '存粮不足' : null} tip="trade_grain" onClick={() => act((s) => { trade(s, me, 'sell'); })} />
        <Act icon="trade" label="籴" cost={<><I n="coin" s={10} />{q('coin', RULES.buyCoin)} → <I n="grain" s={10} />{q('grain', RULES.sellGrain)}</>} why={F.coin < RULES.buyCoin ? '钱不足' : null} tip="trade_grain" onClick={() => act((s) => { trade(s, me, 'buy'); })} />
        <Act icon="auto" label={st.auto ? '自动营建：开' : '自动营建：关'} on={!!st.auto} tip="auto" onClick={() => act((s) => { s.auto = !s.auto; })} />
      </div>
      <table class="tbl tbl2">
        <thead><tr><td>郡县</td><td {...tip('pop')}><I n="pop" s={11} />人口</td><td {...tip('order')}><I n="order" s={11} />民心</td><td {...tip({ h: '余粮', b: '扣除人口食用后每月所余之粮，见[[grain|粮]]。' })}><I n="grain" s={11} />余粮</td><td {...tip('prod')}><I n="prod" s={11} />工</td><td {...tip('coin')}><I n="coin" s={11} />钱</td><td {...tip('sci')}><I n="sci" s={11} />学</td><td {...tip('governor')}>太守</td><td {...tip('build')}>营建</td></tr></thead>
        <tbody>
          {cs.map((c) => {
            const o = countyOut(st, c);
            return (
              <tr key={c.id} class="clickrow" onClick={() => onCounty(c.id)}>
                <td class="cname">{c.name}</td>
                <td>{q('pop', c.pop)}</td>
                <td><span class={c.order < 35 ? 'bad' : ''}>{Math.round(c.order)}</span></td>
                <td class={o.surplus < 0 ? 'bad' : ''}>{dqm('grain', o.surplus)}</td>
                <td>{qm('prod', o.P)}</td><td>{qm('coin', o.C)}</td><td>{qm('sci', o.S)}</td>
                <td>{char(st, c.governor)?.name ?? <span class="muted">空缺</span>}</td>
                <td>{c.queue.length ? `${qName(c.queue[0].target, c)} ${Math.round((c.queue[0].done / c.queue[0].cost) * 100)}%` : <span class="idle">闲置 · 安排营建</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** 人物的职务：没有职务写“赋闲” */
export function postName(st: GameState, id: string) {
  const ch = char(st, id);
  if (ch?.status === 'captive') return `羁押于${facName(st, ch.captor ?? 'none')}`;
  if (ch?.status === 'free') return ch.loc ? `隐居${county(st, ch.loc).name}` : '居于乡里';
  const p = postOf(st, id);
  if (p.kind === 'ruler') return '主公';
  if (p.kind === 'general') { const a = st.armies.find((x) => x.id === p.ref); return a ? `主将 · ${county(st, a.loc).name}` : '主将'; }
  if (p.kind === 'governor') return `${county(st, p.ref!).name}太守`;
  if (p.kind === 'advisor') return '军师';
  if (p.kind === 'steward') return '长史';
  if (p.kind === 'office') return officeTitle(st, id);
  if (p.kind === 'envoy') return `奉使${facName(st, p.ref!)}`;
  return '赋闲';
}

function Chars({ st, act, onChar }: { st: GameState; act: ActFn; onChar: (id: string) => void }) {
  const me = st.player;
  const F = st.facs[me];
  const mine = st.chars.filter((c) => c.fac === me && c.status === 'active').sort((a, b) => b.lead + b.wit + b.pol - a.lead - a.wit - a.pol);
  const free = st.chars.filter((c) => c.status === 'free' && !outsider(me, c));
  const caps = st.chars.filter((c) => c.status === 'captive' && c.captor === me);
  const k = recruitCost(st, me);
  const adv = char(st, F.advisor), stw = char(st, F.steward);
  const pool = mine.filter((c) => c.id !== F.ruler);
  const fw = whyFeast(st, me);
  return (
    <div>
      <div class="ch-bar">
        <button class="ch-feast" disabled={!!fw} onClick={() => act((s) => feast(s, me))} {...tip({ g: 'feast', s: `花钱 ${q('coin', feastCost(st, me), true)}，群臣忠诚 +${COURT.feast.loy}`, why: fw ? [fw] : undefined })}><I n="gift" s={14} /><b>宴饮群臣</b><small><I n="coin" s={10} />{q('coin', feastCost(st, me))}</small></button>
        <label class="ch-post" {...tip({ g: 'advisor', s: adv ? `现任 ${adv.name}：进攻 +${Math.max(0, adv.wit - 10)}%` : '空缺' })}><span>军师</span><select value={F.advisor ?? ''} onChange={(e) => act((s) => setAdvisor(s, me, 'advisor', (e.target as HTMLSelectElement).value || undefined))}><option value="">空缺</option>{pool.map((c) => <option key={c.id} value={c.id}>{c.name} 谋{c.wit}</option>)}</select></label>
        <label class="ch-post" {...tip({ g: 'steward', s: stw ? `现任 ${stw.name}：钱 +${stw.pol}%` : '空缺' })}><span>长史</span><select value={F.steward ?? ''} onChange={(e) => act((s) => setAdvisor(s, me, 'steward', (e.target as HTMLSelectElement).value || undefined))}><option value="">空缺</option>{pool.map((c) => <option key={c.id} value={c.id}>{c.name} 政{c.pol}</option>)}</select></label>
        <span class="ch-n">麾下<b>{mine.length}</b>人</span>
      </div>
      <Offices st={st} act={act} onChar={onChar} />
      <div class="ccards">
        {mine.map((c) => {
          const lt = loyaltyTarget(st, c.id);
          const ruler = F.ruler === c.id;
          const bonds = [c.sworn && c.sworn === F.ruler ? '义' : '', c.adopted && c.adopted === F.ruler ? '子' : '', c.inlaw && c.inlaw === F.ruler ? '姻' : '', c.regent && c.regent === F.ruler ? '托' : '', F.heir === c.id ? '储' : ''].filter(Boolean);
          const BOND: Record<string, string> = { 义: 'sworn', 子: 'adopt', 姻: 'marry', 托: 'regent', 储: 'heir' };
          const best = Math.max(c.lead, c.war, c.wit, c.pol);
          const wR = F.coin < RULES.rewardCoin ? '钱不足' : null;
          const wT = c.titled ? '已封过' : F.prestige < RULES.titlePrestige ? '名望不足' : null;
          return (
            <div key={c.id} class={'ccard' + (ruler ? ' ruler' : '') + (!ruler && c.loyalty < 30 ? ' shaky' : '')} data-tut={'char-' + c.id} onClick={() => onChar(c.id)}>
              <Portrait st={st} ch={c} cls="cc-img" />
              <div class="cc-body">
                <div class="cc-top"><b class={'cc-nm' + (c.name.length > 4 ? ' sm' : '')}>{c.name}</b><small>{ageOf(st, c)}</small>{bonds.map((b) => <i key={b} class="cc-bond" {...tip(BOND[b])}>{b}</i>)}</div>
                <div class="cc-post" {...tip('post')}>{postName(st, c.id)}</div>
                <div class="cc-st" {...tip('stats')}>{([[STAT_ABBR[0], c.lead], [STAT_ABBR[1], c.war], [STAT_ABBR[2], c.wit], [STAT_ABBR[3], c.pol]] as const).map(([k, v]) => <span key={k} class={v === best && v >= 15 ? 'hi' : ''}><i>{k}</i>{v}</span>)}</div>
                {ruler ? <div class="cc-loy" {...tip('heir')}>{F.heir && char(st, F.heir) ? <><i>储</i>{char(st, F.heir)!.name}</> : <span class="muted">尚未立储</span>}</div>
                  : <div class="cc-loy" {...tip({ h: '忠诚', s: `${Math.round(c.loyalty)}，趋向 ${Math.min(100, Math.round(lt.v))}`, rows: lt.parts.filter((p) => p.v).map((p) => [p.label, sgn(p.v), p.v < 0 ? 'bad' : 'good']), g: 'loyalty' })}><i>忠</i><span class="cc-bar"><b style={{ width: `${Math.max(0, Math.min(100, c.loyalty))}%` }} /><em style={{ left: `${Math.max(0, Math.min(100, lt.v))}%` }} /></span>{Math.round(c.loyalty)}</div>}
                <div class="cc-tr">{c.traits.slice(0, 2).map((t) => <span key={t} class="trait" {...tip({ h: t, b: TRAITS[t]?.note ?? '', g: 'traits' })}>{t}</span>)}</div>
              </div>
              {!ruler && <div class="cc-acts" onClick={(e) => e.stopPropagation()}>
                <button disabled={!!wR} onClick={() => act((s) => { reward(s, c.id); })} {...tip({ g: 'reward', s: `钱 ${q('coin', RULES.rewardCoin, true)}，忠诚 +${RULES.rewardLoyalty}`, why: wR ? [wR] : undefined })}>赏</button>
                <button disabled={!!wT} class={c.titled ? 'done' : ''} onClick={() => act((s) => { title(s, c.id); })} {...tip({ g: 'title', s: `名望 ${q('prestige', RULES.titlePrestige)}，忠诚 +${RULES.titleLoyalty}，长期 +15`, why: wT ? [wT] : undefined })}>封</button>
              </div>}
            </div>
          );
        })}
      </div>
      {free.length > 0 && <>
        <div class="sub-h" {...tip({ g: 'recruit', s: `每人名望 ${q('prestige', k.prestige)}、钱 ${q('coin', k.coin, true)}` })}>在野名士</div>
        <div class="chips">
          {free.map((c) => { const w = F.prestige < k.prestige ? '名望不足' : F.coin < k.coin ? '钱不足' : null; return <span key={c.id} class="chip" data-ch={c.id}><a onClick={() => onChar(c.id)}><Face st={st} ch={c} s={16} />{c.name}</a><small>统{c.lead} 武{c.war} 谋{c.wit} 政{c.pol}</small><button class="mini brush" disabled={!!w} onClick={() => act((s) => { recruitChar(s, me, c.id); })} {...tip({ g: 'recruit', s: `名望 ${q('prestige', k.prestige)}、钱 ${q('coin', k.coin, true)}`, why: w ? [w] : undefined })}>征辟</button></span>; })}
        </div>
      </>}
      {caps.length > 0 && <>
        <div class="sub-h" {...tip('captive')}>俘虏</div>
        <div class="chips">{caps.map((c) => { const p = persuadeChance(st, me, c.id); const w = F.prestige < COURT.persuade.prestige ? '名望不足' : null; return <span key={c.id} class="chip" data-ch={c.id}><a onClick={() => onChar(c.id)}><Face st={st} ch={c} s={16} />{c.name}</a><small>{facName(st, c.fac)} · 劝降{odds(p)}</small>
          <button class="mini brush" disabled={!!w} onClick={() => act((s) => { persuade(s, me, c.id); })} {...tip({ g: 'persuade', s: `名望 ${q('prestige', COURT.persuade.prestige)}，${odds(p)}`, why: w ? [w] : undefined })}>劝降</button>
          <button class="mini brush" onClick={() => act((s) => release(s, me, c.id))} {...tip('release')}>放</button>
          <button class="mini brush" onClick={() => act((s) => behead(s, me, c.id))} {...tip('behead')}>斩</button></span>; })}</div>
      </>}
    </div>
  );
}

function Diplo({ st, onFac }: { st: GameState; onFac: (f: string) => void }) {
  const me = st.player;
  const fs = Object.values(st.facs).filter((f) => f.id !== me && f.alive).sort((a, b) => countiesOf(st, b.id).length - countiesOf(st, a.id).length);
  return (
    <table class="tbl tbl2">
      <thead><tr><td>势力</td><td {...tip('county')}><I n="county" s={11} />郡县</td><td {...tip({ h: '兵力', b: '盟友与附庸的兵力为实数；他方兵力为[[fog|斥候]]估计值。' })}><I n="shield" s={11} />兵力</td><td>关系</td><td {...tip('opinion')}>好感</td><td {...tip('warscore')}>战争分</td><td>其战事</td></tr></thead>
      <tbody>
        {((isFar(me) ? [['诸侯', (f) => !strange(me, f)], ['外国', (f) => strange(me, f)]] : [['诸侯', (f) => !isTribe(f)], ['部族', (f) => isTribe(f) && !isFar(f)], ['外国', isFar]]) as [string, (f: string) => boolean][]).map(([label, of]) => {
          const rows = fs.filter((f) => of(f.id));
          return rows.length ? <Fragment key={label}>
        <tr class="tgrp"><td colSpan={7} {...tip(label === '外国' ? 'foreign' : label === '部族' ? 'tribe' : 'opinion')}>{label} {rows.length}</td></tr>
        {rows.map((f) => {
          const r = rel(st, me, f.id);
          if (strange(me, f.id) && apart(st, me, f.id)) return (
            <tr key={f.id} data-fac={f.id} onClick={() => onFac(f.id)} class="clickrow">
              <td class="nowrap cname"><Seal st={st} f={f.id} s={16} /> {f.name}</td>
              <td>{countiesOf(st, f.id).length}</td>
              <td colSpan={5} class="muted">{tripTo(st, me, f.id) ? `使者在途，${Math.max(1, tripTo(st, me, f.id)!.until - st.turn)} 季后归` : '未曾通使'}</td>
            </tr>
          );
          const wars = Object.keys(st.facs).filter((o) => o !== f.id && atWar(st, f.id, o));
          const n = armiesOf(st, f.id).reduce((s, a) => s + size(a), 0);
          return (
            <tr key={f.id} data-fac={f.id} onClick={() => onFac(f.id)} class="clickrow">
              <td class="nowrap cname"><Seal st={st} f={f.id} s={16} /> {f.name}</td>
              <td>{countiesOf(st, f.id).length}</td>
              <td class="nowrap">{friendly(st, me, f.id) ? men(n) : <span class="muted">{roughBatt(n)}</span>}</td>
              <td class="nowrap">{r.war ? <span class="bad"><I n="war" s={12} />交战</span> : allied(st, me, f.id) ? <span class="good"><I n="ally" s={12} />同盟</span> : r.truce > 0 ? <span {...tip('truce')}><I n="truce" s={12} />停战{hz(r.truce)}季</span> : <span class="muted">和平</span>}</td>
              <td class="nowrap"><RelBar v={r.opinion} /> {Math.round(r.opinion)}</td>
              <td>{r.war ? sgn(scoreOf(st, me, f.id)) : ''}</td>
              <td>{wars.map((w) => facName(st, w)).join('、')}</td>
            </tr>
          );
        })}
          </Fragment> : null;
        })}
      </tbody>
    </table>
  );
}

function Scheme({ st, act }: { st: GameState; act: ActFn }) {
  const me = st.player;
  const F = st.facs[me];
  const enemies = Object.keys(st.facs).filter((f) => atWar(st, me, f) && st.facs[f].alive);
  const targets = (id: SchemeId): { id: string; label: string }[] => {
    if (id === 'jieliang') return enemies.map((f) => ({ id: f, label: `${facName(st, f)}（存粮 ${q('grain', st.facs[f].grain)}）` }));
    if (id === 'lijian') return st.chars.filter((c) => c.status === 'active' && enemies.includes(c.fac) && st.facs[c.fac].ruler !== c.id).sort((a, b) => a.loyalty - b.loyalty).slice(0, 12).map((c) => ({ id: c.id, label: `${c.name}（${facName(st, c.fac)}，忠诚 ${Math.round(c.loyalty)}）` }));
    return st.counties.filter((c) => c.owner !== me && c.owner !== 'none' && enemies.includes(c.owner)).sort((a, b) => a.order - b.order).slice(0, 14).map((c) => ({ id: c.id, label: `${c.name}（民心 ${Math.round(c.order)}）` }));
  };
  const adv = char(st, F.advisor) ?? char(st, F.ruler);
  return (
    <div>
      <div class="cur"><I n="scheme" s={15} />{F.scheme ? <>本季施计：<b class="brush">{SCHEMES[F.scheme.id].name}</b> → {st.facs[F.scheme.target]?.name ?? char(st, F.scheme.target)?.name ?? county(st, F.scheme.target)?.name}，{odds(schemeChance(st, me, F.scheme.id, F.scheme.target))} <button class="mini ghost" onClick={() => act((s) => { s.facs[me].scheme = null; })}>作罢</button></> : '本季尚未施计'}<span class="info" {...tip('advisor')}>主谋 {adv?.name}（谋 {adv?.wit}）</span></div>
      {!enemies.length && <div class="info">当前无可施计的对象。</div>}
      <div class="schemes">
        {(Object.keys(SCHEMES) as SchemeId[]).map((id) => {
          const d = SCHEMES[id];
          const ts = targets(id);
          return (
            <div key={id} class="scard" data-scheme={id}>
              <b {...tip({ h: d.name, b: d.desc, g: 'scheme' })}>{d.name}</b><span>{d.desc}</span>
              <span class="muted">{d.cost.coin ? <><I n="coin" s={10} />{q('coin', d.cost.coin)}</> : null}{d.cost.prestige ? <><I n="prestige" s={10} />{q('prestige', d.cost.prestige)}</> : null}</span>
              <div class="stgts">
                {ts.length ? ts.map((t) => {
                  const why = schemeValid(st, me, id, t.id);
                  const p = schemeChance(st, me, id, t.id);
                  return <button key={t.id} data-to={t.id} class="mini" disabled={!!why} onClick={() => act((s) => { s.facs[me].scheme = { id, target: t.id }; })} {...tip({ h: d.name, s: odds(p), why: why ? [why] : undefined, g: 'odds' })}>{t.label} · {odds(p)}</button>;
                }) : <span class="muted">无可选目标</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// —— 决议：爵位、储君、天子、附庸、迁都 ——
function Decide({ st, act, onFac, onCounty, onChar }: { st: GameState; act: ActFn; onFac: (f: string) => void; onCounty: (id: string) => void; onChar: (id: string) => void }) {
  const me = st.player;
  const F = st.facs[me];
  const ruler = char(st, F.ruler);
  const rq = rankUpReqs(st, me);
  const kin = ruler ? heirCandidates(st, me, ruler.id) : [];
  const sons = st.chars.filter((c) => c.status === 'active' && c.fac === me && ruler && (c.father === ruler.id || c.adopted === ruler.id || (ruler.father && c.father === ruler.father)) && c.id !== ruler.id);
  const kids = ruler ? st.chars.filter((c) => c.status === 'unborn' && c.father === ruler.id && ageOf(st, c) >= 0) : []; // 还没出世的不算
  const subs = Object.values(st.facs).filter((o) => o.alive && o.overlord === me);
  const cands = Object.values(st.facs).filter((o) => o.alive && o.id !== me && !o.overlord && borders(st, me, o.id)).map((o) => ({ o, a: vassalAcceptance(st, me, o.id) }));
  const emp = st.flags.emperor;
  const mySeats = countiesOf(st, me).filter((c) => c.kind === 'seat' && c.id !== F.capital).sort((a, b) => b.pop - a.pop);
  const RANK_FX = ['', '钱、兵源 +5%，民心 +2，部下忠诚 +3', '钱、兵源再 +5%，民心 +2，忠诚 +3', '再进一级，并改元'];
  return (
    <div class="decide">
      {realmy(me) && NATION[me] && <div class="dcard dream">
        <b><I n="flag" s={14} />大业 · {grandHave(st, me)}/{unifyNeed(st)}</b>
        <span>{NATION[me].dream}。</span>
        <Bar v={grandHave(st, me)} max={unifyNeed(st)} tone="#A8322A" w={150} />
        <span class="muted">志在必得之地共 {grandOf(me).size} 处，据有 {unifyNeed(st)} 处、位至{rankTitle(me, 3)}，大业即成。</span>
        <span class="muted">还缺：{[...grandOf(me)].filter((x) => county(st, x).owner !== me && st.facs[county(st, x).owner]?.overlord !== me).slice(0, 9).map((x, i) => <Fragment key={x}>{i ? '、' : ''}{county(st, x).name}</Fragment>)}</span>
      </div>}
      <Closings st={st} act={act} />
      <div class="dcard" data-dc="rank">
        <b {...tip('rank')}><I n="prestige" s={14} />{realmy(me) ? <>位号 · {rankTitle(me, F.rank)}</> : <>爵位 · {F.rank ? `${F.title ?? stateName(st, me)}${RANK_NAME[F.rank]}` : RANK_NAME[0]}</>}</b>
        {rq ? <>
          <span>{realmy(me) ? `进称${rankTitle(me, rq.to)}` : `进位为${stateName(st, me)}${RANK_NAME[rq.to]}`}</span><span>{RANK_FX[rq.to]}</span>
          {rq.reqs.map((r, i) => <span key={i} class={r.ok ? 'good' : 'bad'}>{r.ok ? '✓' : '✗'} {r.label}</span>)}
          <button class="btn brush" data-sfx="triumph" disabled={!rq.reqs.every((r) => r.ok)} onClick={() => act((s) => rankUp(s, me))} {...tip({ g: 'rank', s: `名望 −${q('prestige', rq.cost)}` })}>进位</button>
        </> : <span class="muted">{F.overlord ? `依附于${facName(st, F.overlord)}，不得进位` : '已登大位'}</span>}
      </div>
      <div class="dcard" data-dc="heir">
        <b {...tip('heir')}><I n="person" s={14} />储君</b>
        <span>主公{ruler?.name}，年{ruler ? hz(ageOf(st, ruler)) : '?'}{ruler && ageOf(st, ruler) >= 55 ? '，春秋已高' : ''}</span>
        <span>嗣位者：{kin[0] ? `${kin[0].name}（${ageOf(st, kin[0])} 岁${F.heir === kin[0].id ? '，已册立' : '，按长幼'}）` : <span class="bad">无人；主公去世后由众将推举</span>}</span>
        <div class="chips">{sons.map((c) => <button key={c.id} class={'chip btnchip' + (F.heir === c.id ? ' on' : '')} onClick={() => act((s) => { s.facs[me].heir = c.id; })} {...tip({ h: `立${c.name}为储`, g: 'heir' })}><I n="person" s={11} />立{c.name}<small>{ageOf(st, c)}岁 统{c.lead} 政{c.pol}</small></button>)}</div>
        {!sons.length && <span class="muted" {...tip('heir')}>尚无出仕的子弟兄弟</span>}
        {kids.length > 0 && <span>膝下：{kids.map((c, i) => <Fragment key={c.id}>{i ? '、' : ''}<a onClick={() => onChar(c.id)}>{c.name}（{Math.max(0, ageOf(st, c))} 岁）</a></Fragment>)}</span>}
      </div>
      {F.revenge && st.facs[F.revenge]?.alive && (
        <div class="dcard">
          <b {...tip('revenge')}><I n="war" s={14} />血仇</b>
          <span>主公誓报<a onClick={() => onFac(F.revenge!)}>{facName(st, F.revenge)}</a>之仇。</span>
        </div>
      )}
      <div class="dcard" data-dc="emperor">
        <b {...tip('emperor')}><I n="legit" s={14} />天子</b>
        <span>{emp === 'gone' ? '汉祚已绝。' : emp === me ? `汉帝在本方控制下（${county(st, String(st.flags.emperorAt ?? 'yingchuan')).name}）。` : emp ? `汉帝在${facName(st, emp)}控制下（${county(st, String(st.flags.emperorAt ?? 'yingchuan')).name}）。` : '汉帝下落不明。'}</span>
        {emp && emp !== 'gone' && emp !== me && <button class="mini" onClick={() => onCounty(String(st.flags.emperorAt ?? 'yingchuan'))}>查看{county(st, String(st.flags.emperorAt ?? 'yingchuan')).name}</button>}
      </div>
      <div class="dcard" data-dc="vassal">
        <b {...tip('vassal')}><I n="county" s={14} />附庸</b>
        {F.overlord && <><span>依附于{facName(st, F.overlord)}。</span><button class="mini" onClick={() => act((s) => breakFree(s, me))} {...tip({ h: '举兵自立', b: '与宗主开战，摆脱附庸身份。' })}>举兵自立</button></>}
        {subs.map((o) => { const why = annexReqs(st, me, o.id); return <span key={o.id}><a onClick={() => onFac(o.id)}>{o.name}</a>（{seats(st, o.id)} 郡）<button class="mini brush" disabled={!!why} onClick={() => act((s) => annex(s, me, o.id))} {...tip({ g: 'annex', why: why ? [why] : undefined })}>吞并</button></span>; })}
        {!F.overlord && <div class="chips">{cands.map(({ o, a }) => <button key={o.id} class="chip btnchip" disabled={!a.ok} onClick={() => act((s) => makeVassal(s, me, o.id))} {...tip({ h: `劝${o.name}归附`, why: a.ok ? undefined : [a.why], ok: a.ok ? [a.why] : undefined, g: 'vassal' })}><Seal st={st} f={o.id} s={11} />{`劝${o.name}归附`}<small>{a.ok ? '愿意' : '拒绝'}</small></button>)}</div>}
        {!F.overlord && !cands.length && <span class="muted">相邻地区无独立小势力。</span>}
      </div>
      <div class="dcard" data-dc="capital">
        <b {...tip('move_capital')}><I n="home" s={14} />迁都</b>
        <span>治所：{county(st, F.capital).name}</span>
        <div class="chips">{mySeats.slice(0, 10).map((c) => <button key={c.id} class="chip btnchip" disabled={F.prestige < 20} onClick={() => act((s) => { const G = s.facs[me]; G.prestige -= 20; G.capital = c.id; const cc = county(s, c.id); cc.blds.walls = Math.min(3, (cc.blds.walls ?? 0) + 1); s.log.unshift({ turn: s.turn, text: `${G.name}迁治所于${cc.name}` }); })} {...tip({ h: `迁都${c.name}`, s: `名望 −${q('prestige', 20)}`, why: F.prestige < 20 ? ['名望不足'] : undefined, g: 'move_capital' })}>{c.name}<small>{q('pop', c.pop)}口</small></button>)}</div>
      </div>
    </div>
  );
}

export { Y };
