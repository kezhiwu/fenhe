// 人物详情：属性、特质、忠诚明细、亲族与恩怨，以及可以对他做的事
import { TRAITS } from '../data/people';
import { estateOf } from '../engine/estates';
import { EST, TIER_NAME, tierOf } from '../engine/estdata';
import { ZZ_NAME } from '../data/people_early';
import { adopt, behead, COURT, exile, execute, feastCost, marry, persuade, persuadeChance, release, rivalsOf, study, swear, whyAdopt, whyExecute, whyExile, whyMarry, whyStudy, whySwear } from '../engine/court';
import { loyaltyTarget, recruitChar, recruitCost, reward, title } from '../engine/diplo';
import { RULES } from '../engine/rules';
import type { Character, GameState } from '../engine/types';
import { ageOf, char, county, dateOf, facName, postOf } from '../engine/util';
import { Act, Bar, Modal, Seal } from './common';
import { postName } from './Sheets';
import { odds, q, sgn, tx } from '../engine/units';
import { tip } from './tip';
import { I } from './icons';
import { Face, Portrait } from './Face';
import type { ActFn } from './Panels';
import { STAT_ABBR } from '../i18n/tr';

export function CharCard({ st, id, act, onClose, onChar }: { st: GameState; id: string; act: ActFn; onClose: () => void; onChar: (id: string) => void }) {
  const ch = char(st, id);
  if (!ch) return null;
  const me = st.player;
  const F = st.facs[me];
  const inFac = ch.status === 'active' && st.facs[ch.fac]?.alive;
  const isRuler = inFac && st.facs[ch.fac].ruler === ch.id;
  const mine = ch.status === 'active' && ch.fac === me && !isRuler;
  const myCaptive = ch.status === 'captive' && ch.captor === me;
  const lt = inFac && !isRuler ? loyaltyTarget(st, ch.id) : null;
  const status = ch.status === 'dead' ? (ch.retired ? '归老于乡' : '已故') : ch.status === 'unborn' ? `尚未出仕（${ch.debut ?? '?'} 年）` : ch.status === 'free' || ch.status === 'captive' ? postName(st, ch.id) : isRuler ? `${facName(st, ch.fac)}之主` : `${facName(st, ch.fac)} · ${postName(st, ch.id)}`;

  // 亲族与恩怨
  const link = (c: Character | undefined) => c ? <a key={c.id} class="chip btnchip" onClick={() => onChar(c.id)}>{c.status !== 'unborn' && <Face st={st} ch={c} s={14} />}{c.name}{c.status === 'dead' ? <small>故</small> : c.status === 'unborn' ? <small>幼</small> : null}</a> : null;
  const sons = st.chars.filter((c) => c.father === ch.id);
  const bros = ch.father ? st.chars.filter((c) => c.father === ch.father && c.id !== ch.id) : [];
  const sworn = ch.sworn ? [char(st, ch.sworn)] : st.chars.filter((c) => c.sworn === ch.id && c.status !== 'dead');
  const adoptedBy = char(st, ch.adopted);
  const adoptees = st.chars.filter((c) => c.adopted === ch.id);
  const inlaw = char(st, ch.inlaw);
  const regentOf = char(st, ch.regent);
  const rivals = rivalsOf(st, ch);
  const rows: [string, (Character | undefined)[]][] = [
    ['父', [char(st, ch.father)]], ['子', sons], ['兄弟', bros], ['结义', sworn], ['义父', [adoptedBy]], ['义子', adoptees], ['姻亲', [inlaw]], ['受托辅佐', [regentOf]], ['不和', rivals],
  ];

  const k = recruitCost(st, me);
  return (
    <Modal title={ch.name} icon="person" onClose={onClose} cls="charcard">
      <div class="cc">
        <div class="cc-l">
          <Portrait st={st} ch={ch} />
          {inFac && <div class="cc-fac"><Seal st={st} f={ch.fac} s={14} />{facName(st, ch.fac)}</div>}
        </div>
        <div class="cc-r">
          <div class="cc-h"><b>{ch.name}</b><span>{ch.status !== 'unborn' ? `${ageOf(st, ch)} 岁` : `生于 ${ch.born} 年`}</span>{F.heir === ch.id && ch.fac === me ? <span class="tag">储</span> : null}<span class="muted">{status}</span></div>
          <div class="cc-stats">
            {([[STAT_ABBR[0], ch.lead], [STAT_ABBR[1], ch.war], [STAT_ABBR[2], ch.wit], [STAT_ABBR[3], ch.pol]] as const).map(([n, v]) => <span key={n}>{n}<b>{v}</b><Bar v={v} max={20} w={46} tone="#5A4632" /></span>)}
          </div>
          {ch.zz && <div class="cc-prov" data-tut="prov" {...tip('rating')}>出处：{ZZ_NAME[ch.zz as keyof typeof ZZ_NAME]} · 演义 <span class="stars">{'★'.repeat(ch.yy ?? 0)}{'☆'.repeat(5 - (ch.yy ?? 0))}</span></div>}
          {ch.status !== 'unborn' && ch.status !== 'dead' && (() => { const g = estateOf(st, ch); const E = inFac ? st.facs[ch.fac]?.estates?.[g] : undefined; return <div class="cc-prov" data-est-of={g} {...tip({ h: EST[g].name, b: EST[g].note, g: 'estates' })}>出身：<I n={EST[g].icon} s={11} /><b>{EST[g].name}</b>{E && !isRuler ? <span class="muted"> · 本集团{TIER_NAME[tierOf(E.app)]}（好感 {Math.round(E.app)}）</span> : null}</div>; })()}
          {ch.traits.length > 0 && <div class="cc-traits">{ch.traits.map((t) => <span key={t} class="trait big" {...tip({ h: t, b: TRAITS[t]?.note ?? '', g: 'traits' })}>{t}<small>{TRAITS[t]?.note}</small></span>)}</div>}
          {ch.note && <div class="muted">{ch.note}</div>}
          <div class="cc-rel">{rows.filter(([, xs]) => xs.some(Boolean)).map(([n, xs]) => <span key={n}><i>{n}</i>{xs.map(link)}</span>)}</div>
          {!!ch.tales?.length && (
            <div class="cc-tales">
              <i>往事</i>
              {ch.tales.slice(-5).reverse().map((t) => { const d = dateOf(t.t, st.flags.emperor === 'gone'); return <span key={t.t + t.x}><small>{`${d.era}${d.season}`}</small>{tx(t.x)}</span>; })}
            </div>
          )}
          {lt && (
            <div class="cc-loy" {...tip({ h: '忠诚', s: `${Math.round(ch.loyalty)}，趋向 ${Math.min(100, Math.round(lt.v))}`, rows: lt.parts.filter((p) => p.v).map((p) => [p.label, sgn(p.v), p.v < 0 ? 'bad' : 'good']), g: 'loyalty' })}>
              <span class="cc-loy-v">忠诚 <b>{Math.round(ch.loyalty)}</b> <Bar v={ch.loyalty} w={50} /> → {Math.min(100, Math.round(lt.v))}</span>
              {lt.parts.filter((p) => p.v).map((p) => <span key={p.label} class={p.v < 0 ? 'bad' : ''}>{p.label} {sgn(p.v)}</span>)}
            </div>
          )}
          {mine && (
            <div class="acts2 wrap">
              <Act brush icon="gift" label="赏" cost={<><I n="coin" s={10} />{q('coin', RULES.rewardCoin)}</>} why={F.coin < RULES.rewardCoin ? '钱不足' : null} tip={{ g: 'reward', s: `忠诚 +${RULES.rewardLoyalty}` }} onClick={() => act((s) => { reward(s, id); })} />
              <Act brush icon="prestige" label="封" cost={<><I n="prestige" s={10} />{q('prestige', RULES.titlePrestige)}</>} why={ch.titled ? '已封过' : F.prestige < RULES.titlePrestige ? '名望不足' : null} tip={{ g: 'title', s: `忠诚 +${RULES.titleLoyalty}，长期 +15` }} onClick={() => act((s) => { title(s, id); })} />
              <Act brush icon="ally" label="结义" cost={<><I n="prestige" s={10} />{q('prestige', COURT.swear.prestige)}</>} why={whySwear(st, id)} tip={{ g: 'sworn', s: '忠诚长期 +40，不受离间' }} onClick={() => act((s) => swear(s, id))} />
              <Act brush icon="order" label="联姻" cost={<><I n="coin" s={10} />{q('coin', COURT.marry.coin)}</>} why={whyMarry(st, id)} tip={{ g: 'marry', s: '忠诚长期 +15' }} onClick={() => act((s) => marry(s, id))} />
              <Act brush icon="person" label="收为义子" cost={<><I n="prestige" s={10} />{q('prestige', COURT.adopt.prestige)}</>} why={whyAdopt(st, id)} tip={{ g: 'adopt', s: '忠诚长期 +20，可立为储' }} onClick={() => act((s) => adopt(s, id))} />
              <Act brush icon="sci" label="劝学" cost={<><I n="coin" s={10} />{q('coin', COURT.study.coin)}</>} why={whyStudy(st, id)} tip={{ g: 'study', s: '谋 +1，统或政 +1' }} onClick={() => act((s) => { study(s, id); })} />
              <Act brush icon="arrow" label="放逐" cost={<><I n="legit" s={10} />−{q('legit', COURT.exile.legit)}</>} why={whyExile(st, id)} tip="exile" onClick={() => act((s) => { exile(s, id); })} cls="danger" />
              <Act brush icon="swords" label="赐死" cost={<><I n="legit" s={10} />−{q('legit', COURT.execute.legit)}</>} why={whyExecute(st, id)} tip="execute" onClick={() => act((s) => { execute(s, id); })} cls="danger" />
            </div>
          )}
          {isRuler && ch.fac === me && (
            <div class="acts2 wrap">
              <Act brush icon="sci" label="劝学" cost={<><I n="coin" s={10} />{q('coin', COURT.study.coin)}</>} why={whyStudy(st, id)} tip={{ g: 'study', s: '谋 +1，统或政 +1' }} onClick={() => act((s) => { study(s, id); })} />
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
        </div>
      </div>
    </Modal>
  );
}
