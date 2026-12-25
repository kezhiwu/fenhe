// 换装：玩海外之国时，朝中各派、政令、方略、兵种、纪年、地名都换成当地的叫法；回到汉地再换回来。
// 名目直接改在共用的表上；散在各处的“太守”“郡”这些字眼，由 lens 盯着页面就地替换（做法同英文界面的 i18n/dom.ts）。
import type { CultId } from '../data/abroad/kit';
import { CULTS, type Cult } from '../data/cultures';
import { ABROAD, SITES } from '../data/sites';
import { isFar, TRIBE } from '../data/tribes';
import { TECHS, UNITS } from '../engine/content';
import { EST, EST_IDS, POLICIES } from '../engine/estdata';
import { setNativeNames } from '../engine/goals';
import { setEra } from '../engine/util';
import { CODEX, CODEX_FAR } from './codex';
import { isLit, setDomLens } from '../i18n/dom';
import { EN } from '../i18n/lang';
import { tr } from '../i18n/tr';

type Bare = { tech: string[]; unit: [string, string][]; est: { name: string; note: string; ask: { name: string; text: string }; crisis: { title: string; text: string; refuse: string }; giftName: string }[]; pol: [string, string][]; site: Map<string, string>; book: Record<string, string> };
let bare: Bare | null = null;
let now = '';

/** 各派闹起来是什么样子、可以求他们什么：海外通用的说法 */
const STIR = {
  shizu: { ask: ['请其举荐', '学 +4 季产出；境内在野名士随之出仕'], title: '当众指斥', text: '其成员公开聚会，逐条指斥主政之失，城中传播甚广。', refuse: '两名有声望的人物离去，学 −30%，大义 −5', gift: '厚礼相待' },
  haoqiang: { ask: ['请其出钱粮', '钱、粮各得 3 季收入'], title: '闭门抗税', text: '各家闭门藏粮，拒绝税吏入内。', refuse: '民心最低的一城闭门自立，脱离治下', gift: '减免租税' },
  jiangmen: { ask: ['请其献出私兵', '诸将献出私兵，于都城编成一支步军（不耗兵源）'], title: '兵士鼓噪', text: '将士不满赏赐，聚集于大帐之外，拒绝解散。', refuse: '忠诚最低的一名将领率部离去；全军士气 −15', gift: '发放赏钱' },
  waiqi: { ask: ['请王族出面', '大义 +8，名望 +10'], title: '宫中生变', text: '王族分为两派，私下往来频繁。', refuse: '大义 −10，名望 −15，宗亲忠诚 −20', gift: '封赏王族' },
  daomen: { ask: ['请其祈福', '各地民心 +8'], title: '神谕不祥', text: '祭司宣称神意不再眷顾本国。', refuse: '民心最低的一城起事自立，邻近各城民心 −15，兵源 −20%', gift: '献祭施食' },
} as const;

function remember(): Bare {
  return bare ??= {
    tech: TECHS.map((t) => t.name), unit: (['inf', 'cav', 'arc'] as const).map((u) => [UNITS[u].name, UNITS[u].note]),
    est: EST_IDS.map((g) => { const e = EST[g]; return { name: e.name, note: e.note, ask: { ...e.ask }, crisis: { ...e.crisis }, giftName: e.giftName }; }),
    pol: POLICIES.map((p) => [p.name, p.note]), site: new Map(SITES.filter((s) => s.local).map((s) => [s.id, s.name])),
    book: Object.fromEntries(Object.keys(CODEX_FAR).map((k) => [k, CODEX[k].b])),
  };
}

export const cultOf = (f: string | undefined): Cult | null => (f && TRIBE[f]?.cult ? CULTS[TRIBE[f].cult!] : null);
/** 按玩家是哪一国换装。每次画面更新都可以调，国没换就什么也不做 */
export function dress(f: string | undefined, t0 = 1) {
  const key = !f || !cultOf(f) ? '' : `${f}@${t0}`;
  if (key === now) return;
  now = key;
  const B = remember(), C = key ? cultOf(f)! : null;
  const tech = C?.tech.split(' ') ?? B.tech;
  TECHS.forEach((t, i) => { t.name = tech[i]; });
  (['inf', 'cav', 'arc'] as const).forEach((u, i) => { UNITS[u].name = C ? C.units[i] : B.unit[i][0]; UNITS[u].note = C ? B.unit[i][1].replace(/^步卒|^弓弩手/, C.units[i]) : B.unit[i][1]; });
  EST_IDS.forEach((g, i) => {
    const e = EST[g], o = B.est[i], x = STIR[g];
    e.name = C ? C.est[g][0] : o.name; e.note = C ? C.est[g][1] : o.note;
    e.ask = C ? { name: x.ask[0], text: x.ask[1] } : { ...o.ask };
    e.crisis = C ? { title: x.title, text: x.text, refuse: x.refuse } : { ...o.crisis };
    e.giftName = C ? x.gift : o.giftName;
  });
  POLICIES.forEach((p, i) => { [p.name, p.note] = C ? C.pol[i] : B.pol[i]; });
  const local = !!C && isFar(f);
  for (const s of SITES) if (s.local) s.name = local ? s.local : B.site.get(s.id)!;
  for (const k of Object.keys(CODEX_FAR)) CODEX[k].b = C ? CODEX_FAR[k] : B.book[k];
  setNativeNames(local);
  setEra(C ? (y, turn) => C.era(y, turn, t0) : null);
  const clans = C ? Object.fromEntries(EST_IDS.map((g, i) => (EN ? [tr(B.est[i].name), tr(C.est[g][0]).replace(/^The /, '')] : [B.est[i].name, C.est[g][0]]))) : {};
  setLens(!C ? null : EN ? { ...clans, ...wordsEn(TRIBE[f!].cult!) } : { ...clans, ...C.words });
}

// ———————— 英文界面的当地叫法 ————————
/** 郡（单、复数）、太守、大义、军师、长史；和 cultures.ts 里的 words 对应。大义写 '' 就是照旧叫 Legitimacy */
const EN_WORDS: Record<CultId, [prov: string, provs: string, gov: string, legit: string, guide: string, clerk: string]> = {
  rome: ['Province', 'Provinces', 'Governor', '', 'Prefect', 'Quaestor'],
  pers: ['Province', 'Provinces', 'Satrap', 'Farr', 'Counselor', 'Chief Scribe'],
  kush: ['Province', 'Provinces', 'Satrap', '', 'Counselor', 'Treasurer'],
  ind: ['Province', 'Provinces', 'Governor', 'Dharma', 'Royal Teacher', 'Treasurer'],
  tam: ['Nadu', 'Nadus', 'Chieftain', 'Good Name', 'Court Poet', 'Harbormaster'],
  wa: ['Country', 'Countries', 'Hiko', 'Divine Will', 'Abstainer', 'Grandee'],
  kor: ['Country', 'Countries', 'Eupcha', '', 'Chancellor', 'Registrar'],
  nan: ['Town', 'Towns', 'Warden', 'Divine Gift', 'Royal Brahmin', 'Harbormaster'],
  nomad: ['Tribe', 'Tribes', 'Yabghu', 'Heaven’s Favor', 'Old Shaman', 'Chief Interpreter'],
  ger: ['Tribe', 'Tribes', 'Headman', 'Royal Blood', 'Elder', 'Storekeeper'],
  arab: ['District', 'Districts', 'Tribal Chief', 'Divine Grace', 'Temple Priest', 'Tax Chief'],
  xi: ['City', 'Cities', 'City Lord', '', 'Royal Teacher', 'Chief Interpreter'],
};
function wordsEn(id: CultId): Record<string, string> {
  const [p, ps, g, l, s, c] = EN_WORDS[id], low = (x: string) => (/^(Farr|Dharma|Nadus?|Hiko|Eupcha|Yabghu)$/.test(x) ? x : x.toLowerCase());
  const gs = g === 'Eupcha' || g === 'Hiko' ? g : g === 'Headman' ? 'Headmen' : g + 's';
  return {
    Commandery: p, Commanderies: ps, commandery: low(p), commanderies: low(ps),
    Administrator: g, Administrators: gs, administrator: low(g), administrators: low(gs),
    ...(l ? { Legitimacy: l, legitimacy: low(l) } : {}), Strategist: s, strategist: low(s), 'Chief Clerk': c, Warlords: 'Realms', warlords: 'realms', 'My Lord': 'My King', 'my lord': 'my king', 'My lord': 'My king',
  };
}

// ———————— 就地换词 ————————
let re: RegExp | null = null, dict: Record<string, string> = {};
const orig = new WeakMap<Text, string>(), mine = new WeakMap<Text, string>();
/** 汉地的郡不动：海外之国说起“乐浪郡”，还是乐浪郡 */
const keep = (): string[] => [...new Set([...(EN ? ['Chinese commandery'] : []), ...SITES.filter((s) => !ABROAD.has(s.id) && (s.kind === 'seat' || s.id === 'daifang')).map((s) => (EN ? `${tr(s.name).replace(/ Commandery$/, '')} Commandery` : s.name.replace(/郡?$/, '郡')))])];
/** 英文里前面的冠词跟着换：an Administrator → a Satrap */
const swap = (s: string) => (!re ? s : EN
  ? s.replace(re, (m: string, art: string | undefined, w: string) => { const x = dict[w]; return x === undefined ? m : art ? `${art[0]}${/^[AEIOU]/i.test(x) ? 'n' : ''} ${x}` : x; })
  : s.replace(re, (m) => dict[m] ?? m));
/** 给测试和不经页面的文字用 */
export const inWords = (s: string) => swap(s);
function fix(t: Text) {
  if (isLit(t.parentElement) || t.parentElement?.closest('script,style' + (EN ? '' : ',[data-notr]'))) return;
  const src = mine.get(t) === t.data ? orig.get(t)! : t.data, out = swap(src);
  if (out === t.data) { if (out === src) { orig.delete(t); mine.delete(t); } return; }
  orig.set(t, src); mine.set(t, out); t.data = out;
}
function sweep(n: Node) {
  if (n.nodeType === 3) { fix(n as Text); return; }
  if (n.nodeType !== 1) return;
  const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
  for (let x = w.nextNode(); x; x = w.nextNode()) fix(x as Text);
}
let watching: MutationObserver | null = null;
function setLens(words: Record<string, string> | null) {
  dict = words ?? {};
  const keys = Object.keys(dict).sort((a, b) => b.length - a.length);
  re = !keys.length ? null : EN ? new RegExp(`${keep().join('|')}|(?:\\b([Aa]n?) )?\\b(${keys.join('|')})\\b`, 'g') : new RegExp([...keep(), ...keys].join('|'), 'g');
  if (EN) setDomLens(re ? swap : null);
  if (typeof document === 'undefined') return;
  if (!re) { watching?.disconnect(); watching = null; return; }
  if (!watching) {
    watching = new MutationObserver((recs) => {
      for (const r of recs) {
        if (r.type === 'characterData') { if (mine.get(r.target as Text) !== (r.target as Text).data) fix(r.target as Text); } else r.addedNodes.forEach((a) => { if (a.isConnected) sweep(a); });
      }
    });
    watching.observe(document.body, { subtree: true, childList: true, characterData: true });
  }
  sweep(document.body);
}
