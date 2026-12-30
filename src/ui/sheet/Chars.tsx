// 人物页：军师、长史、官职，麾下名帖，在野名士，俘虏。
import { TRAITS } from '../../data/people';
import { STAT_ABBR } from '../../i18n/tr';
import { RULES } from '../../engine/core/rules';
import { Character, type GameState } from '../../engine/core/types';
import { odds, q, sgn } from '../../engine/core/units';
import { ageOf, char, facName, NO_POST, Post, postsOf } from '../../engine/core/util';
import { outsider } from '../../engine/world/spheres';
import { behead, COURT, feast, feastCost, persuade, persuadeChance, release, whyFeast } from '../../engine/people/court';
import { setAdvisor } from '../../engine/people/posts';
import { loyaltyTarget, recruitChar, recruitCost, reward, title } from '../../engine/realm/diplo';
import { Choose } from '../kit/Choose';
import { Face, Portrait } from '../kit/Face';
import { I } from '../kit/icons';
import { useKept, useMore } from '../kit/more';
import { tip } from '../kit/tip';
import { postText } from '../kit/words';
import { ActFn } from '../state/live';
import { Offices } from './Offices';

/** 与主公的名分：小字和它在典籍里的词条 */
const BOND: Record<string, string> = { 义: 'sworn', 子: 'adopt', 姻: 'marry', 托: 'regent', 储: 'heir' };
/** 麾下一人一张名帖 */
function CharTile({ st, c, post, act, onChar }: { st: GameState; c: Character; post: Post; act: ActFn; onChar: (id: string) => void }) {
  const F = st.facs[st.player];
  const lt = loyaltyTarget(st, c.id);
  const ruler = F.ruler === c.id;
  const bonds = [c.sworn && c.sworn === F.ruler ? '义' : '', c.adopted && c.adopted === F.ruler ? '子' : '', c.inlaw && c.inlaw === F.ruler ? '姻' : '', c.regent && c.regent === F.ruler ? '托' : '', F.heir === c.id ? '储' : ''].filter(Boolean);
  const best = Math.max(c.lead, c.war, c.wit, c.pol);
  const wR = F.coin < RULES.rewardCoin ? '钱不足' : null;
  const wT = c.titled ? '已封过' : F.prestige < RULES.titlePrestige ? '名望不足' : null;
  return (
    <div class={'ccard' + (ruler ? ' ruler' : '') + (!ruler && c.loyalty < 30 ? ' shaky' : '')} data-tut={'char-' + c.id} onClick={() => onChar(c.id)}>
      <Portrait st={st} ch={c} cls="cc-img" />
      <div class="cc-body">
        <div class="cc-top"><b class={'cc-nm' + (c.name.length > 4 ? ' sm' : '')}>{c.name}</b><small>{ageOf(st, c)}</small>{bonds.map((b) => <i key={b} class="cc-bond" {...tip(BOND[b])}>{b}</i>)}</div>
        <div class="cc-post" {...tip('post')}>{postText(st, c.id, post)}</div>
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
}

export function Chars({ st, act, onChar }: { st: GameState; act: ActFn; onChar: (id: string) => void }) {
  const me = st.player;
  const F = st.facs[me];
  const mine = st.chars.filter((c) => c.fac === me && c.status === 'active').sort((a, b) => b.lead + b.wit + b.pol - a.lead - a.wit - a.pol);
  const free = st.chars.filter((c) => c.status === 'free' && !outsider(me, c));
  const caps = st.chars.filter((c) => c.status === 'captive' && c.captor === me);
  const k = recruitCost(st, me);
  const adv = char(st, F.advisor), stw = char(st, F.steward);
  const pool = () => mine.filter((c) => c.id !== F.ruler), posts = postsOf(st, me);
  const fw = whyFeast(st, me), upTo = useMore(mine.length, 9, 9), kept = useKept();
  return (
    <div>
      <div class="ch-bar">
        <button class="ch-feast" disabled={!!fw} onClick={() => act((s) => feast(s, me))} {...tip({ g: 'feast', s: `花钱 ${q('coin', feastCost(st, me), true)}，群臣忠诚 +${COURT.feast.loy}`, why: fw ? [fw] : undefined })}><I n="gift" s={14} /><b>宴饮群臣</b><small><I n="coin" s={10} />{q('coin', feastCost(st, me))}</small></button>
        <label class="ch-post" {...tip({ g: 'advisor', s: adv ? `现任 ${adv.name}：进攻 +${Math.max(0, adv.wit - 10)}%` : '空缺' })}><span>军师</span><Choose now={adv} none="空缺" list={pool} say={(c) => <>{c.name} 谋{c.wit}</>} set={(v) => act((s) => setAdvisor(s, me, 'advisor', v))} /></label>
        <label class="ch-post" {...tip({ g: 'steward', s: stw ? `现任 ${stw.name}：钱 +${stw.pol}%` : '空缺' })}><span>长史</span><Choose now={stw} none="空缺" list={pool} say={(c) => <>{c.name} 政{c.pol}</>} set={(v) => act((s) => setAdvisor(s, me, 'steward', v))} /></label>
        <span class="ch-n">麾下<b>{mine.length}</b>人</span>
      </div>
      <Offices st={st} act={act} onChar={onChar} />
      <div class="ccards">
        {mine.slice(0, upTo).map((c) => kept(c.id, [st], () => <CharTile key={c.id} st={st} c={c} post={posts.get(c.id) ?? NO_POST} act={act} onChar={onChar} />))}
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
