// 小窗的题头：两边主将或主公的半身像分列左右，中间写题目和形势。军议、宣战、议和都用它。
import type { ComponentChildren } from 'preact';
import { EN } from '../../i18n/lang';
import { initial } from '../../i18n/tr';
import type { Character, GameState } from '../../engine/core/types';
import { facName } from '../../engine/core/util';
import { Portrait } from '../kit/Face';
import { Seal } from '../kit/common';

export interface Camp { gen?: Character; none?: string; fac: string; n: ComponentChildren; own: boolean; note: ComponentChildren }

export function Versus({ st, src, title, sub, tools, tags = ['攻', '守'], l, r, children }: { st: GameState; src: string; title: string; sub: ComponentChildren; tools?: ComponentChildren; tags?: [string, string]; l: Camp; r: Camp; children?: ComponentChildren }) {
  const camp = (c: Camp, tag: string, cls: string) => (
    <div class={'vs-c ' + cls + (c.own ? ' ours' : '')}>
      <div class="vs-p">{c.gen ? <Portrait st={st} ch={c.gen} /> : <span class="vs-no">{initial(facName(st, c.fac))}</span>}<i>{tag}</i></div>
      <div class="vs-t"><b>{c.gen?.name ?? c.none ?? facName(st, c.fac)}</b><span><Seal st={st} f={c.fac} s={11} />{c.n}</span><small>{c.note}</small></div>
    </div>
  );
  return (
    <header class="vs" data-grip>
      <img class="vs-bg" src={src} alt="" draggable={false} onError={(e) => { e.currentTarget.style.display = 'none'; }} />
      {camp(l, tags[0], 'l')}
      <div class="vs-m"><h2 style={EN ? undefined : { fontSize: `${Math.max(13, Math.min(25, Math.floor(200 / [...title].length)))}px` }}>{title}</h2><small>{sub}</small>{children}</div>
      {camp(r, tags[1], 'r')}
      {tools && <div class="bn-tools">{tools}</div>}
    </header>
  );
}
