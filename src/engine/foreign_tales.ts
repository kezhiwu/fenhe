// 外国的故事：使者归来、王庭相遇、倭女王遣使、浮海求夷洲、大秦商人、胡僧译经、万国来朝……
// 都看条件，不看年份和人名：谁通了海东，倭使就来找谁；谁守着凉州，月支、康居的胡侯就投谁。
import { isFar, TRIBE } from '../data/tribes';
import { REALM } from '../data/realms';
import { alive, type EventDef, hurtPct, largest, makeWar, ruledBy, tellWorld } from './evkit';
import { makeFaction, spawnArmy, transfer } from './factions';
import { contact, enfeoff, fiefOf, flagHas, flagTake, met, metList, tripTo } from './foreign';
import { genChar, kill, vacate } from './life';
import { addBuff } from './mods';
import { initName } from './names';
import { isTribe, whyMart } from './tribe';
import { aide, best, clamp, chiefOf, like, lordOf, pick, poor } from './tribe_tales';
import type { Character, FacId, GameState } from './types';
import { cheng } from './units';
import { armiesOf, atWar, char, countiesOf, county, enemiesOf, facName, log, rand, rel, tale, yearOf } from './util';

const has = (st: GameState, f: FacId, ...ids: string[]) => ids.some((id) => county(st, id)?.owner === f);
/** 正经诸侯：有城、不是客居的 */
const lord = (st: GameState, f: FacId) => alive(st, f) && !isTribe(f) && !st.facs[f].rebel && !st.facs[f].guest && countiesOf(st, f).length > 0;
const owner = (st: GameState, ...ids: string[]) => ids.map((id) => county(st, id)?.owner).filter((o): o is FacId => !!o && o !== 'none' && !isTribe(o));
const crowned = (st: GameState, f: FacId) => st.flags.emperor === f || st.facs[f].rank >= 3;
const sci = (st: GameState, f: FacId, v: number) => { st.facs[f].sci += v; };
const all = (st: GameState, f: FacId, v: number) => { for (const c of countiesOf(st, f)) c.order = Math.max(0, Math.min(100, c.order + v)); };
const cheer = (st: GameState, f: FacId, v: number) => { for (const a of armiesOf(st, f)) a.morale = Math.max(0, Math.min(100, a.morale + v)); };
const old = (st: GameState, n: number) => st.turn > st.t0 + n;
const WEST = ['guishuang', 'kangju', 'dawan', 'wusun', 'anxi', 'qiuci', 'yutian', 'shule', 'shanshan', 'cheshi', 'yanqi'];
/** 西边说得上话的国家有几个 */
const west = (st: GameState, f: FacId) => WEST.filter((t) => alive(st, t) && (isFar(t) ? met(st, f, t) : rel(st, f, t).mart !== undefined || st.facs[t].overlord === f));

export const FOREIGN_TALES: EventDef[] = [
  // ———————— 使者 ————————
  {
    id: 'fx_gui', repeat: true,
    who: (st) => (flagHas(st, 'fx_gui') ? st.player : null),
    when: () => true,
    make: (st, f) => {
      const [t, who, first] = flagTake(st, 'fx_gui')!;
      const ch = char(st, who), R = REALM[t], n = first === '1' ? 1 : 0.5;
      return {
        title: `使归${facName(st, t)}`, portrait: ch?.name ?? chiefOf(st, t), data: { t, n },
        body: `${ch ? `${ch.name}风尘满面，持节复命。` : '译长捧着节杖回来复命，衣裳已换成了胡服。'}${R.seen}`,
        options: [
          { id: 'lu', label: '录其山川风俗，藏于秘府', effects: [`学 +${Math.round((R.seek.k === 'sci' ? 30 : 40) * n)}`] },
          { id: 'xian', label: '陈其方物于殿庭，遍示群臣', effects: [`名望 +${Math.round(8 * n)}，大义 +${Math.round(4 * n)}`] },
          { id: 'qiu', label: R.seek.label, effects: [seekText(t, n)] },
          { id: 'shi', label: '与其约定通商', effects: ['钱 −40，与其互市', '好感 +5'], disabled: rel(st, f, t).mart !== undefined ? '已有互市' : whyMart(st, f, t) ?? undefined },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const t = String(ev.data?.t), n = Number(ev.data?.n), F = st.facs[f], R = REALM[t];
      if (opt === 'lu') { sci(st, f, Math.round((R.seek.k === 'sci' ? 30 : 40) * n)); return; }
      if (opt === 'xian') { F.prestige += Math.round(8 * n); F.legit = Math.min(100, F.legit + Math.round(4 * n)); return; }
      if (opt === 'shi') { F.coin -= 40; const r = rel(st, f, t); r.mart = st.turn; r.opinion = Math.min(100, r.opinion + 5); log(st, `${F.name}与${facName(st, t)}通商`); return; }
      const v = Math.max(1, Math.round(R.seek.v * n));
      if (R.seek.k === 'sci') sci(st, f, v);
      else if (R.seek.k === 'order') all(st, f, v);
      else F[R.seek.k] += v;
    },
    ai: () => 'xian',
  },
  {
    id: 'fx_huxue', repeat: true,
    who: (st) => (flagHas(st, 'fx_hx') ? st.player : null),
    when: (st, f) => {
      const [t, foe] = String(st.flags.fx_hx).split(';')[0].split('|');
      if (alive(st, t) && alive(st, foe) && tripTo(st, f, t)) return true;
      flagTake(st, 'fx_hx'); return false;
    },
    make: (st, f) => {
      const [t, foe] = flagTake(st, 'fx_hx')!;
      const ch = char(st, tripTo(st, f, t)!.ch);
      return {
        title: '虎穴', portrait: ch?.name ?? chiefOf(st, t), data: { t, foe },
        body: `${ch?.name ?? '译长'}到了${facName(st, t)}王庭，起初供张甚厚，过了几日忽然冷淡下来。侍者支吾半天才说实话：${facName(st, foe)}的使者也到了，就住在城北，带着百余从人。${ch ? `随行吏士三十六人，都看着${ch.name}。` : '随行吏士面面相觑。'}`,
        options: [
          { id: 'ye', label: '不入虎穴，焉得虎子：夜攻其营', effects: [`${cheng(raid(ch))}把握：尽斩敌使，国王震怖，只认你一家`, '不成则使者多半回不来', `与${facName(st, foe)}好感 −20`] },
          { id: 'bian', label: '明日廷争，以大义折之', effects: [`${cheng(talk(ch))}把握：国王改容相待，敌使自去`, '说不过人家，此行便难有所成'] },
          { id: 'lu', label: '加倍其赂', effects: ['钱 −60', '此行胜算 +15%'], disabled: poor(st, f, 60) },
          { id: 'ren', label: '隐忍不发，看其动静', effects: ['此行胜算 −10%'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const t = String(ev.data?.t), foe = String(ev.data?.foe), x = tripTo(st, f, t);
      if (!x) return;
      const ch = char(st, x.ch), who = ch?.name ?? '译长';
      if (opt === 'lu') { st.facs[f].coin -= 60; x.b = (x.b ?? 0) + 0.15; return; }
      if (opt === 'ren') { x.b = (x.b ?? 0) - 0.1; return; }
      if (opt === 'bian') {
        if (rand(st) < talk(ch)) { x.b = (x.b ?? 0) + 0.25; like(st, foe, t, -20); if (ch) tale(st, ch, `于${facName(st, t)}王庭折服敌使`); log(st, `${who}在${facName(st, t)}王庭廷争，敌使语塞而去`); }
        else { x.b = (x.b ?? 0) - 0.3; log(st, `${who}廷争不胜，${facName(st, t)}待之益薄`); }
        return;
      }
      like(st, f, foe, -20);
      if (rand(st) < raid(ch)) {
        x.b = (x.b ?? 0) + 0.5; st.facs[f].prestige += 6; like(st, f, t, 10);
        const r = rel(st, foe, t); r.envoy = undefined; r.mart = undefined; r.opinion = Math.min(r.opinion, -10);
        if (fiefOf(st, t) === foe) st.flags[`feng_${t}`] = '';
        if (ch) tale(st, ch, `夜斩敌使于${facName(st, t)}`);
        log(st, `${who}夜以火攻，尽斩${facName(st, foe)}使者，${facName(st, t)}举国震怖`);
      } else {
        st.facs[f].trips = st.facs[f].trips!.filter((y) => y !== x);
        like(st, f, t, -10);
        if (ch && rand(st) < 0.6) { kill(st, ch, '战死于异国王庭', false, foe); return; }
        log(st, `${who}夜袭不成，弃节逃归`);
      }
    },
  },
  {
    id: 'fx_danzhou',
    who: (st) => (st.flags.fx_dan ? st.player : null),
    when: () => true,
    make: (st, f) => {
      const ch = char(st, String(st.flags.fx_dan));
      st.flags.fx_dan = '';
      const L = char(st, st.facs[f].ruler);
      return {
        title: '亶洲', portrait: ch?.name ?? lordOf(st, f),
        body: `海舶遇了大风，漂流十余日，望见一座大岛。岛上人结发束衣，说话竟与中原古音相近。老者拄杖而出，说先祖是秦时随徐福入海求仙的童男童女，到此便不敢回去，传到今日，已有数万家。他问：“始皇帝还在么？”`,
        options: [
          { id: 'meng', label: '具言秦亡汉兴，约为往来', effects: ['钱 −20', '名望 +8，学 +20'], disabled: poor(st, f, 20) },
          { id: 'zai', label: '载其愿归者数百家还', effects: ['兵员 +2', '治所人口 +1'] },
          { id: 'yao', label: '问他仙药何在', effects: [`五成把握：得灵芝数本，${L?.name ?? '主公'}服之延年`, '不成，白白误了船期，大义 −2'] },
        ],
      };
    },
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'meng') { F.coin -= 20; F.prestige += 8; sci(st, f, 20); return; }
      if (opt === 'zai') { F.manpower += 2; const c = county(st, F.capital); if (c?.owner === f) c.pop += 1; return; }
      const L = char(st, F.ruler);
      if (rand(st) < 0.5 && L) { L.dies += 4; tale(st, L, '服亶洲灵芝'); log(st, `亶洲父老赠灵芝数本，${L.name}服之，自觉身轻`); } else { F.legit = Math.max(0, F.legit - 2); log(st, '亶洲并无仙药，老者说：若有，先祖怎会不在'); }
    },
  },
  // ———————— 海东 ————————
  {
    id: 'fx_wonv',
    who: (st) => (alive(st, 'wo') && ruledBy(st, 'beimihu') === 'wo' ? pick(st, (f) => lord(st, f) && !atWar(st, f, 'wo') && (has(st, f, 'lelang') || met(st, f, 'wo')), owner(st, 'lelang')) : null),
    when: (st, f) => old(st, 10) && rand(st) < (met(st, f, 'wo') ? 0.12 : 0.05),
    make: (st, f) => ({
      title: '倭女王遣使', portrait: '难升米',
      body: `倭女王卑弥呼遣大夫难升米等渡海而来，献男女生口十人、班布二匹二丈，求诣天子朝献。译官说，他们过了三道海，走了整整一个夏天。使者黥面文身，伏地而拜，两手据地，久久不起。`,
      options: [
        { id: 'feng', label: '制诏褒美，假以金印紫绶', effects: ['钱 −60', '册封倭王，好感 +30', '名望 +8，大义 +3'], disabled: !crowned(st, f) ? '须奉天子，或已称帝' : poor(st, f, 60) },
        { id: 'jing', label: '赐铜镜百枚、锦缎若干，厚礼而还', effects: ['钱 −30', '与倭国通使，好感 +20，名望 +4'], disabled: poor(st, f, 30) },
        { id: 'song', label: '遣吏护送，诣京师见天子', effects: ['与倭国通使，好感 +8', '大义 +4'], disabled: st.flags.emperor === f ? '天子就在你处' : undefined },
        { id: 'ju', label: '海路悬远，虚耗粮赐，就此遣还', effects: ['倭国好感 −20', '钱 +10'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'ju') { like(st, f, 'wo', -20); F.coin += 10; return; }
      contact(st, f, 'wo', undefined, opt === 'feng' ? 18 : opt === 'jing' ? 20 : 8);
      if (opt === 'feng') { F.coin -= 60; F.prestige += 8; enfeoff(st, f, 'wo', true); }
      else if (opt === 'jing') { F.coin -= 30; F.prestige += 4; }
      else F.legit = Math.min(100, F.legit + 4);
    },
    ai: (st, f) => (crowned(st, f) && st.facs[f].coin > 160 ? 'feng' : 'song'),
  },
  {
    id: 'fx_yiyu',
    who: (st) => (alive(st, 'wo') && char(st, 'beimihu')?.status === 'dead' && !st.flags.fx_yy ? st.player : null),
    when: (st, f) => { if (met(st, f, 'wo') && !atWar(st, f, 'wo')) return true; st.flags.fx_yy = 1; return false; },
    make: (st) => {
      st.flags.fx_yy = 1;
      return {
        title: '倭国之乱', portrait: '卑弥呼',
        body: `倭使带来凶信：女王卑弥呼已死，大作冢，径百余步，殉葬者百余人。国中更立男王，诸国不服，互相诛杀，当时已死千余人。使者说，国人都在看大国的意思。`,
        options: [
          { id: 'xi', label: '遣使持檄告喻，立宗女壹与', effects: ['钱 −30', '壹与为倭王，国中遂定', '倭国好感 +30，名望 +6'] },
          { id: 'nan', label: '赐印绶与男王，助其弹压', effects: ['倭国好感 +10', '其国兵马折损三成'] },
          { id: 'ting', label: '海外之事，听其自定', effects: ['倭国好感 −8'] },
        ],
      };
    },
    apply: (st, f, opt) => {
      const W = st.facs.wo;
      if (opt === 'ting') { like(st, f, 'wo', -8); return; }
      if (opt === 'nan') { like(st, f, 'wo', 10); for (const a of armiesOf(st, 'wo')) hurtPct(a, 0.3); return; }
      st.facs[f].coin -= 30; st.facs[f].prestige += 6; like(st, f, 'wo', 30);
      const y = char(st, 'yiyu');
      if (y && y.status !== 'dead') { y.status = 'active'; y.fac = 'wo'; y.loc = undefined; y.loyalty = 100; vacate(st, 'yiyu'); W.ruler = 'yiyu'; log(st, '倭国复立卑弥呼宗女壹与为王，国中遂定'); }
    },
  },
  {
    id: 'fx_yizhou',
    who: (st) => (county(st, 'yizhoudao')?.owner === 'none' ? pick(st, (f) => lord(st, f) && has(st, f, 'kuaiji', 'dongye') && countiesOf(st, f).length >= 8 && st.facs[f].coin >= 120, owner(st, 'kuaiji')) : null),
    when: (st) => old(st, 12) && rand(st) < 0.05,
    make: (st, f) => {
      const a = aide(st, f, 'wit'), p = clamp(0.35 + ((best(st, f, 'lead')?.lead ?? 12) - 12) * 0.03, 0.3, 0.6);
      return {
        title: '浮海求夷洲', portrait: a?.name ?? lordOf(st, f), data: { p, a: a?.id ?? '' },
        body: `会稽的海商说，海中有夷洲、亶洲。长老相传，秦始皇遣徐福率童男女数千人入海，止于亶洲不还，世代相承，已有数万家。诸将听了跃跃欲试。${a ? `${a.name}却道：“万里袭取，风波难测。民易水土，必致疾疫，欲益更损。”` : '也有老吏摇头：民易水土，必致疾疫。'}`,
        options: [
          { id: 'wan', label: '发甲士万人，浮海求之', effects: ['钱 −80，最大一军疾疫死者三成半', `${cheng(p)}把握：得夷洲，兵员 +3`, '名望 +4'], disabled: !largest(st, f) ? '没有可遣的军团' : poor(st, f, 80) },
          { id: 'xiao', label: '先遣轻舸数艘探路', effects: ['钱 −30，学 +15', '四成把握：夷洲诸部愿来归附'], disabled: poor(st, f, 30) },
          { id: 'shang', label: '许海商自往，岁取其税', effects: ['钱 +40', '沿海民心 +5'] },
          { id: 'ba', label: '纳谏，罢其议', effects: [a ? `${a.name}忠诚 +8` : '群臣忠诚略增', '大义 +2'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f], a = char(st, String(ev.data?.a));
      if (opt === 'ba') { if (a) a.loyalty = Math.min(100, a.loyalty + 8); F.legit = Math.min(100, F.legit + 2); return; }
      if (opt === 'shang') { F.coin += 40; for (const c of countiesOf(st, f)) if (['kuaiji', 'dongye', 'wujun'].includes(c.jun)) c.order = Math.min(100, c.order + 5); return; }
      if (opt === 'xiao') { F.coin -= 30; sci(st, f, 15); if (rand(st) < 0.4) { transfer(st, 'yizhoudao', f); county(st, 'yizhoudao').order = 45; log(st, `夷洲诸部随海舶来归${F.name}`); } else log(st, '探路的轻舸只带回些海贝，夷洲人见船便走'); return; }
      F.coin -= 80; F.prestige += 4; hurtPct(largest(st, f), 0.35);
      if (rand(st) < Number(ev.data?.p)) { transfer(st, 'yizhoudao', f); county(st, 'yizhoudao').order = 40; F.manpower += 3; log(st, `${F.name}浮海得夷洲，携数千人还`); }
      else log(st, `${F.name}浮海求夷洲、亶洲，经岁而还，士卒疾疫死者甚众，一无所得`);
    },
    ai: (st, f) => (st.facs[f].coin > 260 && rand(st) < 0.4 ? 'wan' : 'ba'),
  },
  // ———————— 南海 ————————
  {
    id: 'fx_xianglin',
    who: (st) => (!st.facs.linyi && county(st, 'linyi')?.owner === 'none' && county(st, 'dianchong')?.owner === 'none' && yearOf(st.turn) >= 192 ? owner(st, 'rinan', 'jiaozhi')[0] ?? null : null),
    when: (st) => rand(st) < 0.12,
    make: (st, f) => ({
      title: '象林之变', portrait: '区连',
      body: `日南急报：象林县功曹之子区连聚众数千，攻杀县令，自号林邑王。其地在徼外，山险海阻，瘴疠横行，太守的兵走不到一半就病倒了三成，请示进止。`,
      options: [
        { id: 'tao', label: '发兵讨之，不可开此例', effects: ['与林邑开战', '大义 +4'] },
        { id: 'feng', label: '就其所请，赐以印绶', effects: ['与林邑通使，好感 +30', '大义 −3'] },
        { id: 'zhi', label: '徼外之地，置之不问', effects: ['日南民心 −10', '名望 −3'] },
      ],
    }),
    apply: (st, f, opt) => {
      foundLinyi(st);
      const F = st.facs[f];
      if (opt === 'tao') { makeWar(st, f, 'linyi'); F.legit = Math.min(100, F.legit + 4); return; }
      if (opt === 'feng') { contact(st, f, 'linyi', undefined, 30); F.legit = Math.max(0, F.legit - 3); return; }
      const c = county(st, 'rinan'); if (c?.owner === f) c.order = Math.max(0, c.order - 10);
      F.prestige = Math.max(0, F.prestige - 3);
    },
    ai: () => 'zhi',
  },
  {
    id: 'fx_qinlun',
    who: (st) => pick(st, (f) => lord(st, f) && has(st, f, 'jiaozhi', 'rinan', 'nanhai', 'hepu'), owner(st, 'jiaozhi', 'nanhai')),
    when: (st) => old(st, 14) && rand(st) < 0.05,
    make: (st, f) => ({
      title: '大秦贾人', portrait: '秦论',
      body: `有大秦贾人字秦论，乘大舶来到交趾，太守遣人送他来见。此人深目虬髯，解开包袱，琉璃、珊瑚、织成金缕罽摊了一地。他的汉话说得磕磕绊绊，却问什么答什么，说到兴起，还拿炭条在地上画起海路来。`,
      options: [
        { id: 'wen', label: '细问其方土谣俗', effects: ['学 +45'] },
        { id: 'song', label: '差吏送他归国，因通大秦', effects: ['钱 −60，名望 +3', '五成把握：吏随其舶到大秦，从此通使'], disabled: poor(st, f, 60) },
        { id: 'liu', label: '留居交州，使主诸国互市', effects: ['钱 +30', '胡商云集：十二季内商路收益 +10%'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'wen') { sci(st, f, 45); return; }
      if (opt === 'liu') { F.coin += 30; addBuff(st, F, 'fx_qinlun', '胡商云集', { routeC: 0.1 }, 12); return; }
      F.coin -= 60; F.prestige += 3;
      if (rand(st) < 0.5) { contact(st, f, 'daqin', undefined, 15); log(st, '送秦论归国的吏卒竟到了大秦，携其国书而还'); } else log(st, '送秦论归国的吏在途中病故，秦论径还本国');
    },
    ai: () => 'wen',
  },
  {
    id: 'fx_kangtai',
    who: (st) => pick(st, (f) => lord(st, f) && has(st, f, 'jiaozhi', 'nanhai', 'hepu') && alive(st, 'funan') && met(st, f, 'funan') && !atWar(st, f, 'funan'), owner(st, 'jiaozhi', 'nanhai')),
    when: (st) => old(st, 16) && rand(st) < 0.08,
    make: (st, f) => ({
      title: '宣化南海', portrait: '康泰',
      body: `交州刺史上表：扶南既通，其外尚有百数十国，商舶所传，语多怪诞。从事朱应、中郎康泰愿乘扶南大舶，一国一国走去，把所见所闻都记下来。两人都还年轻，说起涨海里的珊瑚洲，眼睛发亮。`,
      options: [
        { id: 'qian', label: '许之，凡舶所能至，皆往', effects: ['钱 −90', '学 +50，名望 +6', '天竺、掸国、林邑，大半可望通使'], disabled: poor(st, f, 90) },
        { id: 'jin', label: '只到扶南、林邑，勿涉绝远', effects: ['钱 −40，学 +20', '扶南、林邑好感 +15'], disabled: poor(st, f, 40) },
        { id: 'ba', label: '省此无益之费', effects: ['交州民心 +4', '扶南好感 −6'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'ba') { for (const c of countiesOf(st, f)) if (c.zhou === '交州') c.order = Math.min(100, c.order + 4); like(st, f, 'funan', -6); return; }
      F.coin -= opt === 'qian' ? 90 : 40; sci(st, f, opt === 'qian' ? 50 : 20);
      like(st, f, 'funan', opt === 'qian' ? 10 : 15);
      for (const [t, p] of opt === 'qian' ? ([['linyi', 0.8], ['tianzhu', 0.65], ['shanguo', 0.5]] as const) : ([['linyi', 0.8]] as const)) if (alive(st, t) && !atWar(st, f, t) && rand(st) < p) contact(st, f, t, undefined, 15);
      if (opt === 'qian') { F.prestige += 6; log(st, '康泰、朱应宣化南海诸国，所经及传闻百数十国，因立记传'); }
    },
    ai: (st, f) => (st.facs[f].coin > 260 ? 'qian' : 'jin'),
  },
  // ———————— 西域 ————————
  {
    id: 'fx_hanxue',
    who: (st) => pick(st, (f) => lord(st, f) && alive(st, 'dawan') && met(st, f, 'dawan') && rel(st, f, 'dawan').opinion >= 0, []),
    when: (st) => rand(st) < 0.12,
    make: (st, f) => {
      const g = best(st, f, 'war');
      return {
        title: '天马来', portrait: chiefOf(st, 'dawan'), data: { g: g?.id ?? '' },
        body: `大宛使者牵来两匹天马，蹄腕细长，汗从肩头渗出，殷红如血。满营将士围着看，谁也不敢出声。使者却悄悄说：“贰师城中还有更好的，我王藏着，不肯叫汉使看见。”`,
        options: [
          { id: 'zhong', label: '留以为种，牧于苑中', effects: ['马 +3', '二十季内骑兵战力 +4%'] },
          { id: 'ci', label: g ? `赐与${g.name}` : '赐与军中骁将', effects: [g ? `${g.name}忠诚 +18` : '诸将忠诚 +3', '各军士气 +6'] },
          { id: 'qiu', label: '持千金往求贰师善马', effects: ['钱 −80', '六成把握：马 +8', '不成则大宛好感 −20'], disabled: poor(st, f, 80) },
          { id: 'huan', label: '却还其马，以示不贵异物', effects: ['大义 +4，名望 +4', '大宛好感 +10'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f], g = char(st, String(ev.data?.g));
      if (opt === 'zhong') { F.horse += 3; addBuff(st, F, 'fx_tianma', '天马之种', { cav: 0.04 }, 20); return; }
      if (opt === 'ci') { if (g) { g.loyalty = Math.min(100, g.loyalty + 18); tale(st, g, '得赐汗血天马'); } cheer(st, f, 6); return; }
      if (opt === 'huan') { F.legit = Math.min(100, F.legit + 4); F.prestige += 4; like(st, f, 'dawan', 10); return; }
      F.coin -= 80;
      if (rand(st) < 0.6) { F.horse += 8; log(st, '大宛王受千金，出贰师善马数十匹'); } else { like(st, f, 'dawan', -20); log(st, '大宛王匿其善马，使者怒椎金马而去'); }
    },
  },
  {
    id: 'fx_wusun',
    who: (st) => pick(st, (f) => lord(st, f) && alive(st, 'wusun') && met(st, f, 'wusun') && !rel(st, f, 'wusun').kin && rel(st, f, 'wusun').opinion >= 0, []),
    when: (st) => rand(st) < 0.1,
    make: (st, f) => ({
      title: '昆弥请婚', portrait: chiefOf(st, 'wusun'), with: '宗女',
      body: `乌孙昆弥遣翕侯来，愿以良马千匹为聘，娶汉家公主。宗正翻出旧册：前有细君，后有解忧，都嫁去过乌孙，一个作了黄鹄之歌，一个白头才得归来。屏风后面，有人低低哭了一声。`,
      options: [
        { id: 'zong', label: '以宗女为公主，厚其妆奁', effects: ['钱 −80', '两家结为姻亲，好感 +35，马 +5'], disabled: poor(st, f, 80) },
        { id: 'gong', label: '选良家子，假公主之号', effects: ['钱 −40，马 +4', '七成把握不被识破：好感 +18', '被识破则好感 −25'], disabled: poor(st, f, 40) },
        { id: 'ci', label: '辞以国中多故', effects: ['乌孙好感 −8', '大义 +2'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f], r = rel(st, f, 'wusun');
      if (opt === 'zong') { F.coin -= 80; F.horse += 5; r.kin = true; like(st, f, 'wusun', 35); log(st, `${F.name}以宗女妻乌孙昆弥`); return; }
      if (opt === 'ci') { like(st, f, 'wusun', -8); F.legit = Math.min(100, F.legit + 2); return; }
      F.coin -= 40; F.horse += 4;
      if (rand(st) < 0.7) like(st, f, 'wusun', 18); else { like(st, f, 'wusun', -25); log(st, '乌孙昆弥识破假公主，大怒'); }
    },
  },
  {
    id: 'fx_zhifu',
    who: (st) => pick(st, (f) => lord(st, f) && has(st, f, 'wuwei', 'zhangye', 'jiuquan', 'dunhuang', 'jincheng', 'longxi', 'hanyang') && enemiesOf(st, f).some((e) => !isTribe(e)) && west(st, f).length >= 2, owner(st, 'longxi', 'hanyang', 'wuwei')),
    when: (st) => rand(st) < 0.12,
    make: (st, f) => {
      const c = countiesOf(st, f).filter((x) => ['wuwei', 'zhangye', 'jiuquan', 'dunhuang', 'jincheng', 'longxi', 'hanyang'].includes(x.id))[0];
      return {
        title: '胡侯来会', portrait: '支富', data: { at: c?.id ?? st.facs[f].capital },
        body: `凉州诸国王听说你起兵，各遣月支、康居胡侯支富、康植等二十余人来到军前，愿受节度。他们带来的骑士皮甲蒙尘，马背上挂着弯弓，听不懂号令，却都把手按在胸前。`,
        options: [
          { id: 'xian', label: '大军北出，使为先锋', effects: ['支富、康植来投', '得胡骑四千'] },
          { id: 'dao', label: '用为向导、译长，往来诸国', effects: ['西域诸国好感 +12', '十二季内境外转运粮耗 −10%'] },
          { id: 'shang', label: '厚赏遣归，令各守其国', effects: ['钱 −40', '西域诸国好感 +18，大义 +3'], disabled: poor(st, f, 40) },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f];
      if (opt === 'xian') {
        const at = String(ev.data?.at), mk = (name: string, s: [number, number, number, number], note: string) => { const c = genChar(st, f, { age: 34 }); [c.lead, c.war, c.wit, c.pol] = s; c.name = name; c.note = note; c.loyalty = 78; return c; };
        const z = mk('支富', [13, 14, 9, 6], '月支胡侯，率部来会，愿受节度'); mk('康植', [12, 13, 10, 7], '康居胡侯，率部来会，愿受节度');
        spawnArmy(st, f, county(st, at)?.owner === f ? at : F.capital, 0, 4, 0, z.id, 85);
        log(st, `月支、康居胡侯支富、康植等诣${F.name}受节度`);
        return;
      }
      if (opt === 'shang') { F.coin -= 40; F.legit = Math.min(100, F.legit + 3); }
      for (const t of west(st, f)) like(st, f, t, opt === 'shang' ? 18 : 12);
      if (opt === 'dao') addBuff(st, F, 'fx_huhou', '胡侯为导', { abroad: -0.1 }, 12);
    },
    ai: () => 'xian',
  },
  {
    id: 'fx_bosi',
    who: (st) => (st.flags.fx_bosi && alive(st, 'anxi') ? st.player : null),
    when: () => true,
    make: (st, f) => {
      st.flags.fx_bosi = 0;
      return {
        title: '安息之亡', portrait: '安息王',
        body: `一队驼马连夜入塞，为首的青年解下佩刀，自称安息王子。他说属国波斯起兵，三战三败，国王死在阵前，和椟城的旗子已经换了。随从只剩七人，驮着的不是金银，是几箱子书。`,
        options: [
          { id: 'liu', label: '赐以宅第，留为上宾', effects: ['安息王子来投', '学 +30', '波斯好感 −25'] },
          { id: 'he', label: '遣使贺波斯新王', effects: ['钱 −40', '波斯好感 +15，互市照旧'], disabled: poor(st, f, 40) },
          { id: 'song', label: '资以兵甲，送他西归复国', effects: ['钱 −60，铁 −3', '四成把握：波斯内乱，其兵折半，名望 +10', '不成则波斯好感 −40'], disabled: poor(st, f, 60) ?? (st.facs[f].iron < 3 ? '铁不够' : undefined) },
        ],
      };
    },
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'he') { F.coin -= 40; like(st, f, 'anxi', 15); return; }
      if (opt === 'liu') { sci(st, f, 30); like(st, f, 'anxi', -25); const c = genChar(st, f, { age: 26 }); c.name = '安息王子'; [c.lead, c.war, c.wit, c.pol] = [10, 11, 15, 14]; c.note = '国亡来奔，通晓胡书'; c.loyalty = 82; return; }
      F.coin -= 60; F.iron -= 3;
      if (rand(st) < 0.4) { F.prestige += 10; for (const a of armiesOf(st, 'anxi')) hurtPct(a, 0.5); like(st, f, 'anxi', -20); log(st, '安息王子得资西归，旧部蜂起，波斯大乱'); } else { like(st, f, 'anxi', -40); log(st, '安息王子西归，兵败身死'); }
    },
  },
  // ———————— 朝堂 ————————
  {
    id: 'fx_huseng',
    who: (st) => pick(st, (f) => lord(st, f) && ['anxi', 'guishuang', 'tianzhu', 'kangju'].some((t) => alive(st, t) && met(st, f, t)), []),
    when: (st) => rand(st) < 0.07,
    make: (st, f) => {
      const t = ['guishuang', 'anxi', 'tianzhu', 'kangju'].find((x) => alive(st, x) && met(st, f, x))!, w = best(st, f, 'wit'), p = clamp(0.35 + ((w?.wit ?? 12) - 12) * 0.05, 0.3, 0.8);
      return {
        title: '胡僧东来', portrait: '胡僧', data: { t, p },
        body: `一个胡僧随${facName(st, t)}的商队而来，剃发赭衣，自言弃了家业学道。他在城南赁屋译经，早晚诵声不绝，来听的人一日多过一日。掾史说这是左道惑众，请逐之；也有人说，听了他的话，夜里睡得安稳些。`,
        options: [
          { id: 'si', label: '为立精舍，许其译经', effects: ['钱 −50', '十六季内学 +4%、民心 +1'], disabled: poor(st, f, 50) },
          { id: 'wen', label: '召来廷问，与群臣辩难', effects: [`${cheng(p)}把握：各有所得，学 +40，名望 +3`, '不成则群臣哗然，大义 −2'] },
          { id: 'yao', label: '许其行医施药，不得聚众', effects: ['各郡民心 +3'] },
          { id: 'zhu', label: '斥为左道，逐之出境', effects: ['大义 +3', `${facName(st, t)}好感 −10`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f];
      if (opt === 'si') { F.coin -= 50; addBuff(st, F, 'fx_yijing', '精舍译经', { sci: 0.04, order: 1 }, 16); return; }
      if (opt === 'yao') { all(st, f, 3); return; }
      if (opt === 'zhu') { F.legit = Math.min(100, F.legit + 3); like(st, f, String(ev.data?.t), -10); return; }
      if (rand(st) < Number(ev.data?.p)) { sci(st, f, 40); F.prestige += 3; } else F.legit = Math.max(0, F.legit - 2);
    },
  },
  {
    id: 'fx_huanren',
    who: (st) => pick(st, (f) => lord(st, f) && ['shanguo', 'anxi', 'daqin', 'tianzhu'].some((t) => alive(st, t) && met(st, f, t) && rel(st, f, t).opinion >= 8), []),
    when: (st) => rand(st) < 0.08,
    make: (st, f) => {
      const t = ['shanguo', 'anxi', 'daqin', 'tianzhu'].find((x) => alive(st, x) && met(st, f, x) && rel(st, f, x).opinion >= 8)!, a = aide(st, f, 'pol');
      return {
        title: '幻人', portrait: '幻人', data: { a: a?.id ?? '' },
        body: `岁首大会，${facName(st, t)}使者献幻人一队：能吐火，自支解，易牛马头，又善跳丸，数至于千。满座看得目不转睛。${a ? `${a.name}却离席正色道：“帝王之庭，不宜设夷狄之技。”` : '也有老臣离席而去。'}`,
        options: [
          { id: 'yan', label: '大宴三日，与群臣同观', effects: ['钱 −40', '群臣忠诚 +4，名望 +4'], disabled: poor(st, f, 40) },
          { id: 'shi', label: '使作戏于市，与民同乐', effects: ['治所民心 +10，各郡 +2'] },
          { id: 'jun', label: '令军中习其角抵跳丸', effects: ['各军士气 +10'] },
          { id: 'que', label: '纳谏却之', effects: [a ? `${a.name}忠诚 +10` : '大义 +1', '大义 +3'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f], a = char(st, String(ev.data?.a));
      if (opt === 'yan') { F.coin -= 40; F.prestige += 4; for (const c of st.chars) if (c.fac === f && c.status === 'active') c.loyalty = Math.min(100, c.loyalty + 4); return; }
      if (opt === 'shi') { all(st, f, 2); const c = county(st, F.capital); if (c?.owner === f) c.order = Math.min(100, c.order + 8); return; }
      if (opt === 'jun') { cheer(st, f, 10); return; }
      F.legit = Math.min(100, F.legit + (a ? 3 : 4)); if (a) a.loyalty = Math.min(100, a.loyalty + 10);
    },
  },
  {
    id: 'fx_chengxiang',
    who: (st) => ruledBy(st, 'caocao'),
    when: (st, f) => yearOf(st.turn) >= 200 && yearOf(st.turn) <= 207 && (alive(st, 'sunce') || metList(st, f).some((t) => ['linyi', 'funan', 'tianzhu', 'shanguo'].includes(t))) && rand(st) < 0.1,
    make: (st, f) => ({
      title: '称象', portrait: '曹操',
      body: `南方送来一头巨象，站在河边，像一堵会呼吸的墙。你问群下：谁能称出它的斤重？众人面面相觑，没有一杆秤吊得动它。你的幼子曹冲才五六岁，从人缝里钻出来，说：“置象大船之上，刻其水痕所至，再称物以载之，便知道了。”`,
      options: [
        { id: 'chong', label: '大悦，即如其言', effects: ['名望 +6，学 +20', '群臣忠诚 +3'] },
        { id: 'zhen', label: '留此象，令军中习见，以备南征', effects: ['二十季内进攻战力 +3%'] },
        { id: 'fang', label: '命置苑中，许百姓来看', effects: ['各郡民心 +3'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'zhen') { addBuff(st, F, 'fx_xiang', '习见巨象', { att: 0.03 }, 20); return; }
      if (opt === 'fang') { all(st, f, 3); return; }
      F.prestige += 6; sci(st, f, 20);
      for (const c of st.chars) if (c.fac === f && c.status === 'active') c.loyalty = Math.min(100, c.loyalty + 3);
      tale(st, char(st, 'caocao') as Character, '幼子曹冲以舟称象，大奇之');
    },
    ai: () => 'chong',
  },
  {
    id: 'fx_laichao',
    who: (st) => pick(st, (f) => lord(st, f) && metList(st, f).length >= 5, []),
    when: (st) => (st.turn - 1) % 4 === 0,
    make: (st, f) => {
      const L = metList(st, f);
      return {
        title: '重译来朝', portrait: lordOf(st, f), data: { n: L.length },
        body: `正旦大会，${L.slice(0, 5).map((t) => facName(st, t)).join('、')}的使者同日立在庭中，衣冠各异，言语辗转几重翻译才能相通。白发的老吏说，自永元以后，他再没有见过这样的场面。众人都看着你，等你开口。`,
        options: [
          { id: 'bing', label: '陈兵庭燎，大会诸国', effects: ['钱 −100', '名望 +16，诸国好感 +8', '邻国戒惧，威胁 +6'], disabled: poor(st, f, 100) },
          { id: 'shi', label: '开市三日，恣其所欲', effects: ['钱 −40', '诸国好感 +15，八季内钱 +5%'], disabled: poor(st, f, 40) },
          { id: 'jian', label: '罢宴节用，各赐束帛而还', effects: ['大义 +8', '诸国好感 +5'] },
        ],
      };
    },
    apply: (st, f, opt) => {
      const F = st.facs[f], up = opt === 'bing' ? 8 : opt === 'shi' ? 15 : 5;
      for (const t of metList(st, f)) like(st, f, t, up);
      if (opt === 'bing') { F.coin -= 100; F.prestige += 16; F.threat = (F.threat ?? 0) + 6; }
      else if (opt === 'shi') { F.coin -= 40; addBuff(st, F, 'fx_laichao', '诸国互市', { coin: 0.05 }, 8); }
      else F.legit = Math.min(100, F.legit + 8);
      if (f !== st.player) tellWorld(st, '重译来朝', `${F.name}正旦大会，外国使者数国同至。`, lordOf(st, f), [], false);
    },
  },
];

/** 夜攻、廷争的把握，看使者是什么人 */
function raid(ch?: Character) { return ch ? clamp(0.35 + (ch.war - 10) * 0.035 + (ch.wit - 12) * 0.02, 0.15, 0.85) : 0.15; }
function talk(ch?: Character) { return ch ? clamp(0.4 + (Math.max(ch.wit, ch.pol) - 12) * 0.05, 0.15, 0.85) : 0.2; }
function seekText(t: FacId, n: number): string {
  const { k, v } = REALM[t].seek, x = Math.max(1, Math.round(v * n));
  switch (k) {
    case 'horse': return `马 +${x}`;
    case 'coin': return `钱 +${x}`;
    case 'sci': return `学 +${x}`;
    case 'manpower': return `兵员 +${x}`;
    case 'grain': return `粮 +${x}`;
    case 'order': return `各郡民心 +${x}`;
  }
}
/** 区连自立：林邑成为一国 */
export function foundLinyi(st: GameState) {
  if (st.facs.linyi) return;
  found(st, 'linyi', 'oulian', { grain: 80, coin: 40, manpower: 6, iron: 4, horse: 0, prestige: 12, legit: 15 }, 4);
}
function found(st: GameState, t: FacId, lead: string, r: Record<'grain' | 'coin' | 'manpower' | 'iron' | 'horse' | 'prestige' | 'legit', number>, n: number) {
  const d = TRIBE[t], F = makeFaction({ id: t, name: d.name, ruler: '', color: d.color, capital: d.capital, note: d.note, ...r }, d.sites.length, [], yearOf(st.turn));
  st.facs[t] = F;
  let ch = char(st, lead);
  if (ch && ch.status !== 'dead') { ch.status = 'active'; ch.fac = t; ch.loc = undefined; } else { ch = genChar(st, t, { age: 32 }); ch.name = d.chief; }
  ch.loyalty = 100; F.ruler = ch.id;
  initName(st, F, d.name);
  for (const s of d.sites) if (county(st, s)?.owner === 'none') { transfer(st, s, t); county(st, s).order = 65; }
  spawnArmy(st, t, d.capital, n * 0.8, 0, n * 0.2, undefined, 80);
}
