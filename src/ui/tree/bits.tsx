// 任务树各处共用的零件：类型小印、奖励一行一行、大图、诗笺碑拓钱币。
import type { ComponentChildren } from 'preact';
import { EN } from '../../i18n/lang';
import { hasCJK, tr } from '../../i18n/tr';
import type { Gift, Item, Kind, Tree } from '../../engine/tree/model';
import { hero } from './art';

/** e：英文界面印上的字母和叫法 */
export const KIND: Record<Kind, { c: string; e: [string, string]; n: string; b: string }> = {
  志: { c: '#1E1A16', e: ['S', 'Starting point'], n: '起始任务', b: '开局时自动完成。' },
  政: { c: '#3A342D', e: ['P', 'Policy'], n: '政策任务', b: '支付花费并经过所需时间后完成，同一时间只能推行一项。' },
  功: { c: '#2F6B3A', e: ['G', 'Goal'], n: '目标任务', b: '达成条件后自动完成，不占用推行时间。' },
  事: { c: '#35566F', e: ['E', 'Event'], n: '事件任务', b: '在数个选项中选择其一，不同选项的奖励与后续各异。' },
  岔: { c: '#A8322A', e: ['X', 'Exclusive'], n: '互斥任务', b: '同组任务只能完成一项，其余任务及其后续随即关闭。' },
  劫: { c: '#5E1F1A', e: ['C', 'Crisis'], n: '危机任务', b: '限期内达成条件则获得奖励，未能达成则承受代价。' },
  暗: { c: '#5B4A63', e: ['H', 'Hidden'], n: '隐藏任务', b: '由先前的选择解锁，解锁前不显示。' },
  诗: { c: '#7A5A1C', e: ['V', 'Verse'], n: '诗作任务', b: '完成后收录诗作一首。' },
  终: { c: '#8A6420', e: ['F', 'Ending'], n: '结局任务', b: '分为路线结局与最终结局两类。' },
};
export const TYPE: Record<Exclude<Gift, ''>, { n: string; c: string; ch: string; e: string; b: string }> = {
  宣称: { n: '永久宣称', c: '#2F6B3A', ch: '宣', e: 'Claim', b: '获得指定郡国的宣称，据此宣战不损大义，取得后编户快一倍，且不会过期。' },
  永久: { n: '永久修正', c: '#8A6420', ch: '永', e: 'Permanent', b: '永久生效的国家修正。' },
  限时: { n: '限时修正', c: '#35566F', ch: '限', e: 'Timed', b: '在限定年数内生效的国家修正。' },
  解锁: { n: '解锁', c: '#5B4A63', ch: '解', e: 'Unlock', b: '开放兵种、官职、行动、方略或后续任务。' },
  人物: { n: '人物', c: '#3A342D', ch: '人', e: 'Officer', b: '指定人物前来任职。' },
};
export const Mark = ({ k, s = 22 }: { k: Kind; s?: number }) => <span class="t-seal" style={{ background: KIND[k].c, width: `${s}px`, height: `${s}px`, fontSize: `${Math.round(s * 0.7)}px` }} data-notr>{EN ? KIND[k].e[0] : k}</span>;
export const kindName = (k: Kind) => (EN ? KIND[k].e[1] : KIND[k].n);

/** 奖励类型的小印；写全了是 giftName */
export const chop = (t: keyof typeof TYPE) => (EN ? TYPE[t].e[0] : TYPE[t].ch);
export const giftName = (t: keyof typeof TYPE) => (EN ? TYPE[t].e : TYPE[t].n);

/** 英文界面先整段译好再上色：上了色就拆成几截，译不通了 */
export const say = (s: string) => (EN ? tr(s) : s);
const cap = (s: string) => (EN ? s.charAt(0).toUpperCase() + s.slice(1) : s);
// 数值按利弊上色：费用、消耗、叛乱这类，数值下降为利
const LESS = /费用|军费|消耗|厌战|叛乱|疫病|灾年|遇刺|阵亡|敌方|对我方|动荡/;
/** 一段文字，里头的加减数上色 */
export function Tint({ text }: { text: string }) {
  const zh = text.split('，'), whole = EN && zh.length > 1 ? tr(text) : text, en = EN ? (hasCJK(whole) ? zh.map(say) : zh.length > 1 ? whole.split(/, (?=[^,]*)/) : [say(text)]) : zh, out: ComponentChildren[] = [];
  en.forEach((part, i) => {
    if (i) out.push(EN ? ', ' : '，');
    const less = LESS.test(en.length === zh.length ? zh[i] : text);
    part.split(/([+−-]\d[\d,]*(?:%| ?(?:万|亿|million)(?:斛)?)?)/).forEach((x) => out.push(/^[+−-]\d/.test(x) ? <b class={(x[0] === '+') !== less ? 'good' : 'bad'}>{x}</b> : x));
  });
  return <>{out}</>;
}
/** tag：不属于奖励的几行（危机的期限、条件）自己带着名目 */
interface Gain { type: Gift; text: string; name?: string; years?: number; tag?: string; own?: boolean }
export const gainOf = (it: Item): Gain => ({ type: it.type, text: it.text, name: it.name, years: it.turns ? it.turns / 4 : undefined, own: it.own });
/** 写成一行字的奖励（弹窗里的）拆回来 */
export function readGain(s: string): Gain {
  const a = /^永久修正「(.+?)」：(.*)$/.exec(s), b = /^([\d.]+) 年内「(.+?)」：(.*)$/.exec(s), c = /^(宣称|解锁|人物)：(.*)$/.exec(s), d = /^(期限|须达成|须坚持)：(.*)$/.exec(s);
  return d ? { type: '', tag: d[1], text: d[2] } : a ? { type: '永久', name: a[1], text: a[2] } : b ? { type: '限时', years: Number(b[1]), name: b[2], text: b[3] } : c ? { type: c[1] as Gift, text: c[2] } : { type: '', text: s };
}
export function Gains({ list }: { list: Gain[] }) {
  return (
    <div class="gains">
      {list.map((g, i) => (
        <div key={i} class="gain">
          {g.type ? <span class="ty" style={{ background: TYPE[g.type].c }}>{g.type === '限时' && g.years ? (EN ? `${g.years} years` : `修正 ${g.years} 年`) : giftName(g.type)}</span> : <span class={'ty thin' + (g.tag ? ' key' : '')}>{g.tag ?? '效果'}</span>}
          <div>{g.name && <em data-lit>{g.name}</em>}{g.type === '' || g.name ? <span data-lens={g.own ? undefined : ''}><Tint text={g.text} /></span> : <span data-lens={g.own ? undefined : ''}>{cap(say(g.text))}</span>}</div>
        </div>
      ))}
    </div>
  );
}

/** 大图：整张的铺满；人物、兵种立在淡淡的州郡风物前头 */
export function Pic({ img, back = 'sili', cls = '' }: { img: string; back?: string; cls?: string }) {
  const h = hero(img);
  if (!h) return <div class={'t-pic ' + cls} />;
  if ('src' in h) return <div class={'t-pic ' + cls}><img src={h.src} alt="" draggable={false} /></div>;
  return <div class={'t-pic stand ' + cls}><img src={`regions/${back}.webp`} alt="" draggable={false} /><i class={h.bust ? 'bust' : 'unit'} style={h.cell} /></div>;
}

/** 诗写在八行笺上，碑文是拓片，钱币一枚一枚摆开 */
export function Keeps({ T, list }: { T: Tree; list: string[] }) {
  if (!list.length) return T.keep ? <p class="t-empty">{T.keep.text}</p> : null;
  // 整条译好再拆：诗题和诗句、币文和释义，拆开了就查不到译文
  if (T.keep?.seal === '诗') return <div class="t-poem">{list.map((k) => { const s = say(k), gap = EN ? ': ' : ' ', i = s.indexOf(gap); return <p key={k}><b>{s.slice(0, i)}</b><span>{s.slice(i + gap.length)}</span></p>; })}</div>;
  if (T.keep?.seal === '碑') return <div class="t-stone">{list.map((k) => <p key={k}>{k}</p>)}</div>;
  if (T.keep?.seal === '币') return <div class="t-coins">{list.map((k) => { const [la, ch, cn] = say(k).split('|').map((x) => x.trim()); return <Coin key={k} la={la} ch={ch} cn={cn ?? ''} />; })}</div>;
  return <ul class="t-list">{list.map((k) => <li key={k}>{k}</li>)}</ul>;
}
/** 一枚钱：币文沿边绕一圈，当中一个字 */
function Coin({ la, ch, cn }: { la: string; ch: string; cn: string }) {
  const id = 'coin' + la.replace(/\W/g, '');
  return (
    <div class="t-coin">
      <svg viewBox="0 0 100 100" role="img" aria-label={la} data-notr>
        <defs>
          <radialGradient id={id} cx="38%" cy="32%" r="78%"><stop offset="0" stop-color="#F1DDA0" /><stop offset=".55" stop-color="#C79C46" /><stop offset="1" stop-color="#8C6320" /></radialGradient>
          <path id={`${id}p`} d="M50 50m-36.5 0a36.5 36.5 0 1 1 73 0a36.5 36.5 0 1 1 -73 0" />
        </defs>
        <circle cx="50" cy="50" r="48" fill={`url(#${id})`} stroke="#6B4A14" stroke-width="2" />
        <circle cx="50" cy="50" r="43.5" fill="none" stroke="#6B4A14" stroke-width="1.6" stroke-dasharray=".1 4" stroke-linecap="round" />
        <text class="leg" font-size="9.6" fill="#4A330C" letter-spacing=".8"><textPath href={`#${id}p`} startOffset="25%" text-anchor="middle">{la}</textPath></text>
        <text x="50" y="52" text-anchor="middle" dominant-baseline="central" font-size="36" fill="#4A330C" class="brush">{EN ? la[0] : ch}</text>
      </svg>
      <span>{cn}</span>
    </div>
  );
}
