// 季报：一季里本方的进出、战事、落成，和天下的大事。
import { useState } from 'preact/hooks';
import type { GameState, News } from '../../engine/core/types';
import { dq, hz, men, tx } from '../../engine/core/units';
import { char, county, dateOf } from '../../engine/core/util';
import { total } from '../../engine/world/facts';
import { aboutMe, type Go, Linked, useLinker } from '../kit/Linked';
import { Modal, Seal, tipRows } from '../kit/common';
import { I, RES_COLOR, RES_ICON, RES_NAME } from '../kit/icons';
import { tip } from '../kit/tip';
import { CounselInline } from './Counsel';
import { NewsCard, newsDate } from './EventCard';

/** 倍率写成百分比：1.25 → +25%，0.85 → −15% */
const pctUp = (v: number) => { const p = Math.round((v - 1) * 100); return p === 0 ? '±0' : (p > 0 ? '+' : '−') + Math.abs(p) + '%'; };

export function Report({ st, onClose, go, onBack, onCounsel, onBattle }: { st: GameState; onBattle: (i: number) => void; onClose: () => void; go: Go; onBack?: () => void; onCounsel: (i: number) => void }) {
  const r = st.report!;
  const me = st.player;
  const lk = useLinker(st);
  const mine = r.battles.filter((b) => b.att.fac === me || b.def.fac === me || county(st, b.county).owner === me);
  const others = r.battles.length - mine.length;
  const d = dateOf(r.turn, st.flags.emperor === 'gone');
  const fr = r.facs[me];
  // 本方攻克/失守已在战事里列出，近事里同一句不再重复
  const taken = mine.filter((b) => b.captured).map((b) => county(st, b.county).name);
  // 天下大事：另立一条，点开看原委；流水里的同一句不再重复
  const news = (st.news ?? []).filter((n) => newsDate(n).t === r.turn);
  const [openNews, setOpenNews] = useState<News | null>(null);
  const told = new Set((st.news ?? []).flatMap((n) => n.l ?? []));
  const myNotes = r.notes.filter((n) => aboutMe(st, n) && !(n.includes('攻下') && taken.some((c) => n.includes(c))));
  const world = r.notes.filter((n) => !aboutMe(st, n) && !told.has(n));
  const built = r.built ?? [];
  const quiet = !built.length && !myNotes.length && !mine.length;
  return (
    <Modal title={`${d.era}${d.season} · 季报`} icon="report" onClose={onClose} cls="report season">
      {fr && (
        <div class="rep-res">
          {(['grain', 'coin', 'manpower', 'sci', 'prestige'] as const).map((k) => <span key={k} class="y" style={{ color: RES_COLOR[k] }} {...tip({ h: RES_NAME[k], s: `本季 ${dq(k, total(fr[k]), true)}`, rows: tipRows(fr[k], (v) => dq(k, v)) })}><I n={RES_ICON[k]} s={13} />{dq(k, total(fr[k]))}</span>)}
        </div>
      )}
      {(st.counsels ?? []).map((c, i) => <CounselInline key={c.k} st={st} i={i} onOpen={() => onCounsel(i)} />)}
      <div class="rp-cols">
        <section class="rp-col">
          <h4><I n="legit" s={12} />本方</h4>
          {mine.map((b, i) => {
            const c = county(st, b.county);
            const iAtt = b.att.fac === me;
            const good = iAtt ? b.d > 0 : b.d <= 0;
            return (
              <div key={'b' + i} class={'rp-bt ' + (good ? 'good' : 'bad')} onClick={() => (b.tac ? onBattle(r.battles.indexOf(b)) : go.county(b.county))} {...tip({ h: `${c.name}之战`, rows: [['攻方', `${char(st, b.att.general)?.name ?? '无主将'} ${men(b.att.n)}人`, ''], ['守方', `${b.garrison ? '守备' : char(st, b.def.general)?.name ?? '无主将'} ${men(b.def.n)}人`, ''], ['战力', `${Math.round(b.att.E * 10)} 对 ${Math.round(b.def.E * 10)}`, ''], ['折损', `${men(b.att.loss)} 对 ${men(b.def.loss)}`, ''], ...b.mods.map((m) => [m.label, pctUp(m.v), m.v >= 1 ? 'good' : 'bad'] as [string, string, 'good' | 'bad'])], g: 'power' })}>
                <I n="swords" s={12} /><b>{c.name}</b>
                <span class="tag">{b.captured ? (iAtt ? '攻克' : '失守') : b.p > 0 ? `围城 ${Math.round(b.p * 100)}%` : good ? '小胜' : '失利'}</span>
                <span class="rp-bt-s"><Seal st={st} f={b.att.fac} s={11} />{men(b.att.n)} 对 <Seal st={st} f={b.def.fac} s={11} />{men(b.def.n)}</span>
                {b.tac && <span class="rp-zk">查看经过</span>}
              </div>
            );
          })}
          {built.length > 0 && (
            <div class="rp-li"><I n="prod" s={12} /><span>落成：{built.map((x, i) => <span key={i}>{i > 0 ? '、' : ''}<a class="lk lk-county" onClick={() => go.county(x.county)}>{county(st, x.county).name}</a>{x.name}</span>)}</span></div>
          )}
          {myNotes.map((n, i) => <div key={'m' + i} class="rp-li"><i class="rp-dot" /><Linked text={n} lk={lk} go={go} /></div>)}
          {quiet && <p class="info">本季无事。</p>}
        </section>
        <section class="rp-col">
          <h4><I n="ally" s={12} />天下</h4>
          {news.map((n, i) => <button key={'n' + i} class="rp-news" onClick={() => setOpenNews(n)}><b>{tx(n.h)}</b><span>{tx(n.b)}</span></button>)}
          {world.slice(0, Math.max(4, 12 - news.length * 2)).map((n, i) => <div key={'w' + i} class="rp-li"><i class="rp-dot" /><Linked text={n} lk={lk} go={go} /></div>)}
          {others > 0 && <p class="info">天下另有{hz(others)}处交兵。</p>}
          {!world.length && !news.length && !others && <p class="info">天下无事。</p>}
        </section>
      </div>
      <div class="acts2 rp-acts">
        {onBack && <button class="mini ghost" onClick={onBack} {...tip({ h: '回到上季', b: '读入上一季首日的自动存档。' })}><span class="flip"><I n="arrow" s={11} /></span>回到上季</button>}
        <button class="btn" onClick={onClose}>确认</button>
      </div>
      {openNews && <NewsCard st={st} n={openNews} onClose={() => setOpenNews(null)} />}
    </Modal>
  );
}
