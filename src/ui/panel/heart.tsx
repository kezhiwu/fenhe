// 人的性情、本事、与主公的情分：名帖、家室、议婚几处都用。
import { STAT_ABBR } from '../../i18n/tr';
import type { Character } from '../../engine/core/types';
import { bestOf } from '../../engine/people/home';
import { TEMPER, temperOf, tieName } from '../../engine/people/ties';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';

/** 性情小签 */
export const Temper = ({ ch }: { ch: Character }) => { const t = TEMPER[temperOf(ch)]; return <span class={'tmp t-' + temperOf(ch)} {...tip({ h: `性情${t.name}`, b: t.note, rows: [['喜', t.like, 'good'], ['忌', t.hate, 'bad']] })}>{t.name}</span>; };

/** 四样本事，最拿手的标红 */
export const Stats = ({ ch }: { ch: Character }) => { const b = bestOf(ch); return <span class="hm-st">{([ch.lead, ch.war, ch.wit, ch.pol]).map((v, i) => <span key={i} class={v === b ? 'hi' : ''}><i>{STAT_ABBR[i]}</i>{v}</span>)}</span>; };

/** 交情：一颗心的深浅 */
export const Heart = ({ v }: { v: number }) => <span class={'heart' + (v < -14 ? ' cold' : v >= 40 ? ' warm' : '')}><I n="order" s={11} />{tieName(v)}</span>;
