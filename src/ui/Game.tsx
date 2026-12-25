import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { NewsCard, newsDate, PendingCard } from './EventCard';
import { EST, EST_IDS, TIER_NAME, tierOf } from '../engine/estdata';
import { ledger } from '../engine/econ';
import { slotsOpen } from '../engine/ideas';
import { idleCities } from '../engine/tend';
import { monthsLeft, view as treeView, waiting } from '../engine/tree/run';
import { chooseEvent } from '../engine/events';
import { mutate } from '../engine/game';
import { dueEvent, dueEvents, pathDays, type Note } from '../engine/clock';
import { ClockBar, DateText, LIVE, Toasts, useClock } from './clock';
import { councilCtx, decide, type Council } from '../engine/tactics';
import { route, setDest, toStorm } from '../engine/march';
import type { BattleReport, GameState, News, ResId } from '../engine/types';
import { neighbors } from '../engine/map';
import { whyWoo, wooOdds } from '../engine/woo';
import { ageOf, armiesOf, char, countiesOf, county, dateOf, facName, junSites, size, rk } from '../engine/util';
import { canRankUp } from '../engine/life';
import { Help } from './Help';
import { Modal, Seal, tipRows } from './common';
import { dq, dqs, hz, men, odds, q, qs, sgn, tx } from '../engine/units';
import { tip, TipLayer } from './tip';
import { I, RES_COLOR, RES_ICON, RES_NAME } from './icons';
import { MapView, type MapMode, type Sel } from './MapView';
import { ArmyPanel, armyTargets, CountyPanel, FacPanel, JunPanel } from './Panels';
import { GROUPS, groupOf, Sheet, SHEET_NAME, type SheetId } from './Sheets';
import { CharCard } from './CharCard';
import { Doings, MatchWin } from './Home';
import { Coach } from './teach/Coach';
import { LessonList } from './teach/List';
import type { TeachUI } from './teach/kit';
import type { LessonId } from '../engine/teach';
import { setMusic, sfx, type Sfx } from './audio';
import { MuteBtn, SoundCtl } from './Sound';
import { LangCtl } from './LangCtl';
import { Face } from './Face';
import { Ending } from './Ending';
import { TreePage } from './tree/Page';
import { closings, goOn } from '../engine/closing';
import { whyWork, workCost, WORKS } from '../engine/works';
import { InkScene, TitleMark } from './Title';
import { scenarioById } from '../data/scenarios';
import { GOOD_IDS, GOODS } from '../engine/tradedata';
import { aboutMe, Linked, useLinker, type Go } from './Linked';
import { autosave, loadSave, loadTeach, onTrouble, prevSeason } from './saves';
import { SaveBook, saveLabel } from './SaveBook';
import { dropMods, stale } from '../engine/memo';
import { councilOn, LevelCtl, PlayCtl } from './Prefs';
import { BattleScroll, CouncilModal } from './Council';
import { CounselInline, CounselModal } from './Counsel';
import { counselText } from '../engine/counsel';
import { total, rankTitle } from '../engine/facts';
import { onRoad } from '../engine/field';
import { heirCandidates } from '../engine/family';
import { EN } from '../i18n/lang';
import { learnTree } from '../i18n/trees';

const MODES: { id: MapMode; icon: string; name: string }[] = [
  { id: 'owner', icon: 'legit', name: '势力' },
  { id: 'dev', icon: 'farm', name: '开发' },
  { id: 'pop', icon: 'pop', name: '人口' },
  { id: 'order', icon: 'order', name: '民心' },
  { id: 'diplo', icon: 'ally', name: '外交' },
  { id: 'supply', icon: 'cart', name: '补给' },
  { id: 'trade', icon: 'trade', name: '商路' },
];
const TOP_RES: ResId[] = ['grain', 'coin', 'manpower', 'prestige'];
const MORE_RES: ResId[] = ['iron', 'horse', 'sci', 'legit'];


export function Game({ st, onChange, onQuit, onRestart, onLoad, onLesson }: { st: GameState; onChange: (s: GameState, quiet?: boolean) => void; onQuit: () => void; onRestart: () => void; onLoad: (s: GameState) => void; onLesson: (id?: LessonId) => void }) {
  const me = st.player;
  const F = st.facs[me];
  const [mode, setMode] = useState<MapMode>('owner');
  const [sel, setSel] = useState<Sel>(null);
  const [sheet, setSheet0] = useState<SheetId | null>(null);
  const [lastTab] = useState<Record<string, SheetId>>({});
  const setSheet = (id: SheetId | null) => { if (id) lastTab[groupOf(id).id] = id; setSheet0(id); };
  const [res, setRes] = useState<ResId | null>(null);
  const [menu, setMenu] = useState(false);
  const [quit, setQuit] = useState(false); // 点了“放弃本局”，再问一次
  const [gaze, setGaze] = useState(false); // 终局之后回头看地图
  const [modeOpen, setModeOpen] = useState(false);
  const [help, setHelp] = useState<string | false>(false);
  const [book, setBook] = useState(false);
  const [report, setReport] = useState(false);
  const [counsel, setCounsel] = useState<number | null>(null); // 正在看第几条献策
  const [outline, setOutline] = useState(false);
  const [fold, setFold] = useState(''); // 收起来先看地图的那件事
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const [wed, setWed] = useState<string | null>(null); // 正替谁议婚
  const act = (fn: (s: GameState) => void) => { const ns = mutate(LIVE.st ?? st, fn); LIVE.st = ns; onChange(ns); };
  const { rep } = useMemo(() => ledger(st, me), [st]);
  // 钱粮逢月底入账，顶栏一律写一个月的数
  const resTip = (k: ResId) => ({ h: RES_NAME[k], s: `${q(k, F[k], true)} · 每月 ${dq(k, total(rep[k]) / 3, true)}`, rows: tipRows(rep[k], (v) => dq(k, v / 3)), g: k });
  const selArmy = sel?.kind === 'army' ? st.armies.find((a) => a.id === sel.id) : undefined;
  const targets = useMemo(() => armyTargets(st, selArmy), [st, sel]);
  const [far, setFar] = useState<string | null>(null); // 远行：点了哪一处，还没下令
  const farTo = selArmy && selArmy.fac === me ? far : null;
  const farPath = useMemo(() => { const to = farTo ?? (selArmy?.fac === me ? selArmy.dest : undefined); return selArmy && to ? route(st, selArmy, to) : null; }, [st, sel, farTo]);
  const mates = selArmy ? armiesOf(st, me).filter((a) => a.loc === selArmy.loc && a.id !== selArmy.id && !onRoad(a) && !onRoad(selArmy)) : [];
  useEffect(() => setFar(null), [sel?.id, st.turn]);
  const d = dateOf(st.turn, st.flags.emperor === 'gone');
  const ev = dueEvent(st);

  const goCounty = (id: string, center = false) => { setSel({ kind: 'county', id }); if (center) setFocus({ id, n: Date.now() }); };
  const onCounty = (id: string) => {
    if (selArmy && targets.has(id)) {
      const how = targets.get(id)!;
      act((s) => { const a = s.armies.find((x) => x.id === selArmy.id); if (a) { a.order = { k: how, to: id }; a.dest = undefined; a.halt = undefined; } });
      setFar(null);
      sfx(how === 'attack' ? 'charge' : 'march');
      return;
    }
    if (selArmy && selArmy.fac === me && id !== selArmy.loc && far !== id && route(st, selArmy, id)) { setFar(id); return; }
    // 同一城点两下，选中整个郡；再点一下又回到这一城
    if (sel?.kind === 'county' && sel.id === id && junSites(st, county(st, id).jun).length > 1) { setSel({ kind: 'jun', id: county(st, id).jun }); return; }
    goCounty(id);
  };
  const setOut = (all: boolean) => {
    if (!selArmy || !farTo) return;
    const ids = [selArmy.id, ...(all ? mates.map((a) => a.id) : [])];
    act((s) => { for (const id of ids) setDest(s, id, farTo); });
    sfx('march');
    setFar(null);
  };
  const onArmy = (id: string) => setSel({ kind: 'army', id });
  const onFac = (f: string) => setSel({ kind: 'fac', id: f });
  const [saveTick, setSaveTick] = useState(0); // 自动存档是异步的，存好后再算“上季”
  const prev = useMemo(() => prevSeason(st), [st.turn, st.seed, book, saveTick]);
  const goBack = async () => { const pv = prevSeason(st); if (!pv) return; const s = await loadSave(pv); if (s) { setReport(false); setMenu(false); setSel(null); onLoad(s); } };
  // 日历制：钟一天天走。大仗到了城下开军议问打法，问完接着走
  const [war, setWar] = useState<{ q: Council[]; i: number } | null>(null);
  const [scroll, setScroll] = useState<{ list: BattleReport[]; i: number } | null>(null); // 正在看哪几场战况
  const [paper, setPaper] = useState<News | null>(null); // 点开看的一条天下大事
  const [lessons, setLessons] = useState(false); // 教学局：课目表
  const held = !!(sheet || menu || paper || who || wed || help || book || report || counsel !== null || war || scroll || lessons || st.over);
  const clock = useClock({
    st, held,
    publish: (s, save) => onChange(s, !save),
    onCouncil: (q) => { sfx('event', 1.1); setWar({ q, i: 0 }); },
    onBattle: (L) => setScroll({ list: L, i: 0 }),
    onNote: (n) => { const x = NOTE_SFX[n.k]; if (x) sfx(x, 0.8); },
    onSeason: (s) => {
      const r = s.report, me2 = s.player, nd = dateOf(s.turn, s.flags.emperor === 'gone');
      const built = r?.built?.length ?? 0;
      clock.say({ k: 'season', stop: 1, text: `入${nd.season}。${built ? `营建落成${hz(built)}处。` : ''}看季报` });
      if (s.over && r) sfx(s.over.win ? 'triumph' : 'lament');
      void me2;
      if (!s.tutorial) setTimeout(() => void autosave(LIVE.st ?? s).then(() => setSaveTick((n) => n + 1)), 60); // 换季这一刻最忙，存档错开一点
    },
  });
  useEffect(() => {
    onTrouble((bad) => clock.say(bad ? { k: 'halt', stop: 2, text: '存档写入失败，可能因存储空间不足。清理空间之前请保持游戏开启。' } : { k: 'halt', stop: 1, text: '存档已恢复正常。' }));
    return () => onTrouble(null);
  }, []);
  const nextCouncil = () => {
    if (!war) return;
    const s = LIVE.st!;
    // 前一仗收了兵，后一仗可能也打不成了：跳过；说了以后不问的，余下的由主将自己定
    let i = war.i + 1;
    const ask = councilOn() || !!s.tutorial;
    while (i < war.q.length && (!councilCtx(s, war.q[i]) || !ask)) { if (!ask) decide(s, war.q[i], 'auto'); i++; }
    if (i < war.q.length) setWar({ ...war, i }); else setWar(null);
    const ns = { ...s }; LIVE.st = ns; onChange(ns);
  };
  useEffect(() => { if (sel?.kind === 'army' && !st.armies.some((a) => a.id === sel.id)) setSel(null); }, [st]);
  // 键盘：空格走停，1–4 换速度，N 跑到下一件事
  const keys = useRef({ held, ev: !!ev, clock });
  keys.current = { held, ev: !!ev, clock };
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const k = keys.current;
      if (k.held || k.ev || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.code === 'Space') { e.preventDefault(); k.clock.setRun(!k.clock.run); }
      else if (e.key >= '1' && e.key <= '4') k.clock.setV(Number(e.key) - 1);
      else if (e.key === 'n' || e.key === 'N') k.clock.setSkip();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  // —— 声音：配乐随局势切换，新事件敲钟 ——
  const lastFight = useRef(-99);
  useEffect(() => {
    const fought = !!st.report?.battles.some((b) => b.att.fac === me || b.def.fac === me);
    const besieged = countiesOf(st, me).some((c) => c.siege && c.siege.p > 0);
    if (fought || besieged) lastFight.current = st.turn;
    const atWar = Object.keys(st.facs).some((f) => f !== me && st.facs[f].alive && st.rels[rk(me, f)]?.war);
    setMusic(st.over ? 'menu' : st.turn - lastFight.current <= 1 ? 'war' : atWar ? 'tense' : 'peace');
  }, [st.turn, !!st.over]);
  useEffect(() => { if (ev) sfx('event', 1.1); }, [ev?.id]);

  // —— 提醒：图标一排，长按（悬停）看是什么事，点一下前往 ——
  const alerts: { icon: string; tone: 'bad' | 'warn' | 'info'; h: string; b?: string; rows?: [string, string][]; n?: number; go: () => void }[] = [];
  if (ev) alerts.push({ icon: 'report', tone: 'bad', h: '待决事件', b: ev.title, n: dueEvents(st).length, go: () => setFold('') });
  (st.counsels ?? []).forEach((_, i) => {
    const cs = counselText(st, i);
    if (cs) alerts.push({ icon: 'report', tone: 'info', h: `${cs.role}献策`, b: `${cs.by.name}提出一项建议，待裁定。`, go: () => setCounsel(i) });
  });
  if (st.decree) { const t = st.decree.t; alerts.push({ icon: 'swords', tone: 'info', h: `军令：攻取${county(st, t).name}`, b: `${hz(Math.max(0, st.decree.until - st.turn + 1))}季之内攻下，名望 +100；逾期名望 −50。`, go: () => goCounty(t, true) }); }
  const gNet = total(rep.grain);
  if (gNet < 0 && F.grain + gNet * 5 < 0) alerts.push({ icon: 'grain', tone: 'bad', h: `存粮仅支${hz(Math.max(0, Math.floor(F.grain / -gNet * 3)))}个月`, b: `存粮 ${q('grain', F.grain, true)}，每月 ${dq('grain', gNet / 3, true)}。宜减少[[relief|赈济]]、裁减驻军或[[trade_grain|籴]]粮。`, go: () => setRes('grain') });
  if (!F.research) alerts.push({ icon: 'sci', tone: 'warn', h: '方略未定', b: '学正在积累，可选择一项[[tech|方略]]研究。', go: () => setSheet('tech') });
  const idle = idleCities(st, me);
  if (idle.length && !st.auto) alerts.push({ icon: 'prod', tone: 'warn', h: `${hz(idle.length)}城闲置，无营建`, b: '点击安排营建，亦可在城中托付太守办理。', rows: idle.slice(0, 8).map((c) => [c.name, '']), n: idle.length, go: () => goCounty(idle[0].id, true) });
  const emptySlots = slotsOpen(F) - F.groups.length;
  if (emptySlots > 0) alerts.push({ icon: 'policy', tone: 'info', h: `理念空缺${hz(emptySlots)}席`, b: '可选择一组[[idea|理念]]放入空槽。', n: emptySlots, go: () => setSheet('idea') });
  const tv = useMemo(() => { if (EN) learnTree(me); return treeView(st, me); }, [st]), ready = tv.S.run ? [] : waiting(tv), risks = Object.keys(tv.S.risk).map((id) => tv.T.by[id]).filter(Boolean);
  if (risks.length) alerts.push({ icon: 'war', tone: 'bad', h: `危机：${risks[0].name}`, b: '期限之内须达成所列条件，否则承受代价。点开[[mission|任务]]查看。', rows: risks.map((n) => [n.name, `余 ${monthsLeft(st, tv.S.risk[n.id].till)} 个月`]), n: risks.length, go: () => setSheet('mission') });
  if (ready.length) alerts.push({ icon: 'mission', tone: 'info', h: '有任务可以推行', b: '前置与条件均已满足，可在[[mission|任务]]中选择一项推行。', rows: ready.slice(0, 6).map((n) => [n.name, '']), n: ready.length, go: () => setSheet('mission') });
  const noGen = armiesOf(st, me).filter((a) => !a.gen && size(a) >= 3);
  if (noGen.length) alerts.push({ icon: 'person', tone: 'info', h: `${hz(noGen.length)}军无主将`, rows: noGen.slice(0, 6).map((a) => [county(st, a.loc).name, men(size(a)) + '人']), n: noGen.length, go: () => { setSel({ kind: 'army', id: noGen[0].id }); setFocus({ id: noGen[0].loc, n: Date.now() }); } });
  const shaky = st.chars.filter((c) => c.fac === me && c.status === 'active' && c.loyalty < 30 && F.ruler !== c.id);
  if (shaky.length) alerts.push({ icon: 'order', tone: 'bad', h: `${shaky.length > 1 ? shaky[0].name + '等' + hz(shaky.length) + '人' : shaky[0].name}有离去之意`, b: '[[loyalty|忠诚]]低于 20 时可能出走或投敌。可赏赐、加官或宴饮群臣。', rows: shaky.slice(0, 6).map((c) => [c.name, '忠诚 ' + Math.round(c.loyalty)]), n: shaky.length, go: () => setSheet('chars') });
  const sieges = countiesOf(st, me).filter((c) => c.siege && c.siege.p > 0);
  if (sieges.length) alerts.push({ icon: 'swords', tone: 'bad', h: `${sieges.map((c) => c.name).slice(0, 3).join('、')}被围`, rows: sieges.slice(0, 6).map((c) => [c.name, `围城 ${Math.round(c.siege!.p * 100)}%`]), n: sieges.length, go: () => goCounty(sieges[0].id, true) });
  const wooable = F.woo || F.court ? [] : [...new Set(countiesOf(st, me).flatMap((c) => neighbors(c.id)))].filter((id) => county(st, id).owner === 'none' && !whyWoo(st, me, id)).map((id) => ({ id, p: wooOdds(st, me, id).p })).filter((x) => x.p >= 0.45).sort((a, b) => b.p - a.p);
  if (wooable.length) alerts.push({ icon: 'gift', tone: 'info', h: `可招抚${county(st, wooable[0].id).name}${wooable.length > 1 ? `等${hz(wooable.length)}处` : ''}`, rows: wooable.slice(0, 6).map((x) => [county(st, x.id).name, odds(x.p)]), n: wooable.length, go: () => goCounty(wooable[0].id) });
  if (F.guest) alerts.push({ icon: 'hall', tone: 'info', h: `客居${facName(st, F.guest.host)}`, b: `宾主之谊 ${Math.round(F.guest.trust)}。点击查看可否辞行、自立或反客为主。`, go: () => onFac(F.guest!.host) });
  if (canRankUp(st, me)) alerts.push({ icon: 'prestige', tone: 'info', h: `可进位为${rankTitle(me, F.rank + 1)}`, b: '见[[rank|爵位]]。', go: () => setSheet('decide') });
  const works = F.work ? [] : WORKS.filter((W) => !whyWork(st, me, W) && F.coin > workCost(st, me, W).coin * 0.7);
  if (works.length) alerts.push({ icon: 'wonder', tone: 'info', h: '府库充盈，可兴大役', rows: works.slice(0, 6).map((W) => [W.name, q('coin', workCost(st, me, W).coin)]), b: '见[[works|国之大役]]。', go: () => setSheet('works') });
  const ends = closings(st).filter((c) => c.ok && c.id !== 'submit'); // 归降不作提醒，要归降自去决议页
  if (ends.length && !st.over) alerts.push({ icon: 'flag', tone: 'info', h: `可以收官：${ends[0].name}`, b: '见[[closing|收官]]。亦可继续游戏。', go: () => setSheet('decide') });
  const ruler = char(st, F.ruler);
  if (ruler && ageOf(st, ruler) >= 50 && !heirCandidates(st, me, ruler.id).length) alerts.push({ icon: 'person', tone: 'warn', h: `主公年${hz(ageOf(st, ruler))}，尚未立嗣`, b: '主公去世后若无人可继，由众将推举，大义大幅下降。见[[heir|储君]]。', go: () => setSheet('decide') });
  const sore = F.estates ? EST_IDS.filter((g) => tierOf(F.estates![g]!.app) === 'angry' || tierOf(F.estates![g]!.app) === 'rebel') : [];
  if (sore.length) alerts.push({ icon: 'hall', tone: sore.some((g) => tierOf(F.estates![g]!.app) === 'rebel') ? 'bad' : 'warn', h: sore.map((g) => `${EST[g].name}${TIER_NAME[tierOf(F.estates![g]!.app)]}`).join('、'), rows: sore.map((g) => [EST[g].name, '好感 ' + sgn(F.estates![g]!.app)]), b: '见[[estates|世家豪族]]。', n: sore.length, go: () => setSheet('court') });
  const lowOrder = countiesOf(st, me).filter((c) => c.order < 30);
  if (lowOrder.length) alerts.push({ icon: 'relief', tone: 'warn', h: `${hz(lowOrder.length)}郡民心不稳`, rows: lowOrder.slice(0, 8).map((c) => [c.name, '民心 ' + Math.round(c.order)]), b: '[[order|民心]]低于 30 时产出大减，敌国可施招降。', n: lowOrder.length, go: () => goCounty(lowOrder[0].id, true) });

  const teach: TeachUI = { sel, sheet, res, who, wed, menu, help: !!help, book, report, counsel: counsel !== null, paper: !!paper, war: !!war, scroll: !!scroll, ev: ev?.id ?? null, fold: !!ev && fold === ev.id, mode, modeOpen, outline, far: farTo, run: clock.run, v: clock.v, skip: clock.skip };

  const lk = useLinker(st);
  const go: Go = { county: (id) => goCounty(id, true), char: (id) => setWho(id), fac: (f) => onFac(f) };

  const panelOpen = !!sel;
  const inL = outline ? 190 : 56, inR = panelOpen ? 300 : 0; // 小窗居中时让开左右两边的栏
  const tutoring = !!st.tutorial && st.tutorial.i >= 0, evL = tutoring ? 0 : inL, evR = tutoring ? 348 : inR; // 教程里小窗靠左，右边留给步骤卡
  const myArmies = armiesOf(st, me).sort((a, b) => size(b) - size(a));
  const wars = Object.keys(st.facs).filter((f) => st.facs[f].alive && f !== me && st.rels[rk(me, f)]?.war);

  return (
    <div class="game">
      <div class={'top' + (d.era.length + F.name.length > 8 ? ' tight' : '')}>
        <button class="me" onClick={() => onFac(me)} {...tip({ h: F.name, b: '本方势力。点击查看概况；名称由来见[[names|势力名]]。' })}><Seal st={st} f={me} s={24} /><span class="me-n">{F.name}</span></button>
        <div class="res-main">
          {TOP_RES.map((k) => {
            const v = F[k];
            const dlt = total(rep[k]) / 3;
            const warn = (k === 'grain' && gNet < 0 && F.grain + gNet * 5 < 0) || (k === 'coin' && F.coin + dlt < 0);
            return (
              <button key={k} data-tut={'res-' + k} class={'res' + (warn ? ' warn' : '')} onClick={() => setRes(k)} {...tip(resTip(k), true)}>
                <I n={RES_ICON[k]} s={15} />
                <span class="res-v">{qs(k, v)}</span>
                <span class={'res-d ' + (dlt > 0 && dq(k, dlt) !== '±0' ? 'up' : dlt < 0 && dq(k, dlt) !== '±0' ? 'down' : '')}>{dqs(k, dlt)}</span>
              </button>
            );
          })}
        </div>
        <div class="res-more">
          {MORE_RES.map((k) => <button key={k} data-tut={'res-' + k} class="res2" onClick={() => setRes(k)} {...tip(resTip(k), true)}><I n={RES_ICON[k]} s={12} /><span>{qs(k, F[k])}</span></button>)}
        </div>
        <button class="date" onClick={() => setHelp('season')} {...tip({ h: `${d.era}${d.season}`, s: d.era.startsWith('公元') ? '' : `公元 ${d.year} 年`, b: '时间逐日推进，可随时暂停。攻城每十天一次，钱粮于月底结算，人事于[[season|季]]末判定。点击典籍可查阅全部词条。' })}>
          <span class="date-main">{d.era} · {d.season}</span>
          {st.over ? <span class="date-sub">终局</span> : <DateText st={st} ce={!d.era.startsWith('公元')} />}
        </button>
        <MuteBtn />
        <button class="menu-btn" onClick={() => { setQuit(false); setMenu(true); }} aria-label="菜单"><I n="menu" s={17} /></button>
      </div>

      <MapView st={st} mode={mode} sel={sel} targets={targets} path={selArmy && farPath ? [selArmy.loc, ...farPath] : null} focus={focus} inset={{ l: outline ? 190 : 0, r: panelOpen ? 300 : 0 }}
        onCounty={onCounty} onArmy={onArmy} onBlank={() => setSel(null)} pops={clock.pops} live={clock.run && !held && !ev} />
      {!farTo && <Toasts c={clock} hide={!!(ev && fold !== ev.id) || !!war || !!scroll || counsel !== null} stay={/^(time|home)$/.test(st.tutorial?.id ?? '')} up={panelOpen} onGo={(t) => { if (t.k === 'season') setReport(true); else if (t.k === 'tech') setSheet('tech'); else if (t.k === 'mission') setSheet('mission'); else if (t.rep) setScroll({ list: [t.rep], i: 0 }); else if (t.k === 'news') setPaper([...(st.news ?? [])].reverse().find((n) => n.h === t.text) ?? null); else if (t.at) goCounty(t.at, true); }} />}

      <div class="alerts" style={{ left: `${(outline ? 190 : 0) + 8}px` }}>
        {alerts.map((a, i) => (
          <button key={i} class={'alert ' + a.tone} data-alert={a.icon} onClick={a.go} {...tip({ h: a.h, b: a.b, rows: a.rows?.map(([x, y]) => [x, y, '']) })}>
            <span class="alert-i"><I n={a.icon} s={16} /></span>
            {a.n && a.n > 1 ? <span class="alert-c">{a.n}</span> : null}
          </button>
        ))}
      </div>

      <div class={'modes2' + (modeOpen ? ' open' : '')} style={{ right: `${(panelOpen ? 300 : 0) + 8}px` }}>
        <button class="mode-cur" onClick={() => setModeOpen(!modeOpen)} {...tip('modes')}><I n={MODES.find((m) => m.id === mode)!.icon} s={14} /><span>{MODES.find((m) => m.id === mode)!.name}</span><i class="caret" /></button>
        {modeOpen && MODES.filter((m) => m.id !== mode).map((m) => <button key={m.id} data-mode={m.id} onClick={() => { setMode(m.id); setModeOpen(false); }}><I n={m.icon} s={14} /><span>{m.name}</span></button>)}
      </div>
      {mode !== 'owner' && <Legend mode={mode} />}

      <button class="tab left" onClick={() => setOutline(!outline)} style={{ left: outline ? '190px' : '0' }}>{outline ? '收' : '大纲'}</button>
      <div class={'outline-drawer' + (outline ? '' : ' closed')}>
        <div class="ol-h"><I n="shield" s={12} />军团 {myArmies.length}</div>
        {myArmies.map((a) => (
          <button key={a.id} class={'ol-row' + (sel?.id === a.id ? ' on' : '')} onClick={() => { setSel({ kind: 'army', id: a.id }); setFocus({ id: a.loc, n: Date.now() }); }}>
            <I n={a.order.k === 'hold' ? 'hold' : a.order.k === 'attack' ? 'swords' : 'arrow'} s={11} />
            <Face st={st} ch={char(st, a.gen)} s={15} /><span class="ol-n">{char(st, a.gen)?.name ?? '无主将'}</span>
            <span class="ol-v">{men(size(a))}</span>
            <span class="ol-l">{county(st, a.loc).name}{a.dest ? `→${county(st, a.dest).name}` : ''}</span>
          </button>
        ))}
        {(st.facs[me].deeds || st.facs[me].suits) && <div class="ol-h"><I n="order" s={12} />往来</div>}
        <Doings st={st} onChar={setWho} />
        {wars.length > 0 && <><div class="ol-h"><I n="war" s={12} />战事</div>{wars.map((f) => <button key={f} class="ol-row" onClick={() => onFac(f)}><Seal st={st} f={f} s={12} /><span class="ol-n">{facName(st, f)}</span></button>)}</>}
        <div class="ol-h"><I n="report" s={12} />近事</div>
        {st.log.slice(0, 14).map((l, i) => <div key={i} class="ol-log"><span class="muted">{dateOf(l.turn).year % 100}·{dateOf(l.turn).season}</span> <Linked text={l.text} lk={lk} go={go} /></div>)}
      </div>

      {sel?.kind === 'county' && <CountyPanel key={sel.id} st={st} id={sel.id} act={act} onFac={onFac} onArmy={onArmy} onCounty={(id) => goCounty(id, true)} onJun={() => setSel({ kind: 'jun', id: county(st, sel.id).jun })} onClose={() => setSel(null)} onMuster={(at) => { act((s) => { s.facs[me].muster = at; }); setSheet('army'); }} />}
      {sel?.kind === 'jun' && <JunPanel key={sel.id} st={st} id={sel.id} act={act} onCounty={(id) => goCounty(id, true)} onFac={onFac} onChar={setWho} onClose={() => setSel(null)} />}
      {sel?.kind === 'army' && <ArmyPanel st={st} id={sel.id} act={act} onCounty={(id) => goCounty(id, true)} onArmy={onArmy} onClose={() => setSel(null)} />}
      {sel?.kind === 'fac' && <FacPanel key={sel.id} st={st} f={sel.id} act={act} onCounty={(id) => goCounty(id, true)} onLook={(id) => setFocus({ id, n: Date.now() })} onChar={setWho} onClose={() => setSel(null)} />}

      <div class="groups" style={{ left: `${(outline ? 190 : 0) + 8}px` }}>
        {GROUPS.map((g) => {
          const on = sheet && g.tabs.includes(sheet);
          return <button key={g.id} data-tut={'grp-' + g.id} data-sfx="page" class={'grp' + (on ? ' on' : '')} onClick={() => setSheet(on ? null : (lastTab[g.id] ?? g.tabs[0]))} {...tip({ h: g.name, b: g.tabs.map((t) => SHEET_NAME[t]).join('、') })}><b>{g.ch}</b><span>{g.name}</span></button>;
        })}
      </div>
      {!sheet && <ClockBar c={clock} wait={ev ? `${dueEvents(st).length} 件待决` : null} onWait={fold === ev?.id ? () => setFold('') : undefined} right={(panelOpen ? 300 : 0) + 10} over={!!st.over} />}

      {farTo && farPath && selArmy && !sheet && !ev && (() => {
        const storm = toStorm(st, me, farPath), far = hz(pathDays(st, selArmy, farPath));
        return (
          <div class="farbar" style={{ left: `${(outline ? 190 : 0) + 8}px`, right: `${(panelOpen ? 300 : 0) + 8}px` }}>
            <div class="farbar-in">
              <I n="flag" s={13} /><span><b>{char(st, selArmy.gen)?.name ?? '此军'}往{county(st, farTo).name}</b>{storm.length > 3 ? `，约${far}日，须破${storm.slice(0, 3).map((id) => county(st, id).name).join('、')}等${hz(storm.length)}城` : storm.length ? `，约${far}日，须破${storm.map((id) => county(st, id).name).join('、')}` : `，约${far}日，沿途均为本方或盟友地界`}</span>
              <button class="mini on" data-sfx="none" onClick={() => setOut(false)}>出发</button>
              {mates.length > 0 && <button class="mini" data-sfx="none" onClick={() => setOut(true)} {...tip({ h: '同城各军同往', b: `与同驻的${hz(mates.length)}军一并出发。` })}>同城各军同往</button>}
              <button class="mini ghost" onClick={() => goCounty(farTo)}>看此地</button>
              <button class="mini ghost" onClick={() => setFar(null)} aria-label="作罢"><I n="close" s={10} /></button>
            </div>
          </div>
        );
      })()}
      {sheet === 'mission' && <TreePage st={st} act={act} onClose={() => setSheet(null)} />}
      {sheet && sheet !== 'mission' && <Sheet id={sheet} st={st} act={act} onClose={() => setSheet(null)} onSheet={setSheet} onChar={setWho} onMatch={setWed} onHelp={(g) => setHelp(g)} onCounty={(id) => { setSheet(null); goCounty(id, true); }} onFac={(f) => { setSheet(null); onFac(f); const at = st.facs[f]?.capital; if (st.facs[f]?.alive && at) setFocus({ id: at, n: Date.now() }); }} onArmy={(id) => { setSheet(null); const a = st.armies.find((x) => x.id === id); setSel({ kind: 'army', id }); if (a) setFocus({ id: a.loc, n: Date.now() }); }} />}
      {who && <CharCard key={who} st={st} id={who} act={act} onClose={() => setWho(null)} onChar={setWho} onMatch={(id) => { setWho(null); setWed(id); }} />}
      {wed && <MatchWin key={wed} st={st} id={wed} act={act} onClose={() => setWed(null)} onChar={(id) => { setWed(null); setWho(id); }} />}


      {ev && !report && fold !== ev.id && (!sheet || (sheet === 'mission' && ev.def === 'tree')) && <PendingCard st={st} l={sheet ? 0 : evL} r={sheet ? 0 : evR} high={!!sheet} onPick={(id, opt) => act((x) => chooseEvent(x, id, opt))} onFold={sheet ? undefined : () => setFold(ev.id)} />}

      {paper && !ev && <NewsCard st={st} n={paper} onClose={() => setPaper(null)} />}

      {war && councilCtx(st, war.q[war.i]) && <CouncilModal key={war.i} st={st} k={war.q[war.i]} n={war.i + 1} of={war.q.length} l={inL} r={inR} onDone={nextCouncil} />}
      {scroll && scroll.list[scroll.i]?.tac && <BattleScroll key={scroll.i} st={st} b={scroll.list[scroll.i]} n={scroll.i + 1} of={scroll.list.length} l={report ? 0 : inL} r={report ? 0 : inR} top={report} onClose={() => setScroll(scroll.i + 1 < scroll.list.length ? { ...scroll, i: scroll.i + 1 } : null)} />}
      {report && !scroll && st.report && <Report st={st} onBattle={(i) => setScroll({ list: [st.report!.battles[i]], i: 0 })} onClose={() => setReport(false)} go={{ county: (id) => { setReport(false); goCounty(id, true); }, char: (id) => setWho(id), fac: (f) => { setReport(false); onFac(f); } }} onBack={prev ? goBack : undefined} onCounsel={(i) => { setReport(false); setCounsel(i); }} />}
      {counsel !== null && !report && !ev && <CounselModal key={counsel} st={st} i={counsel} l={evL} r={evR} act={act} onClose={() => setCounsel(null)} onNext={(i) => setCounsel(i)} />}

      {st.over && !report && !ev && !gaze && <Ending st={st} onMenu={onRestart} onLook={() => setGaze(true)} onGo={st.over.kind === 'tree' ? () => { setGaze(false); act(goOn); } : undefined} />}
      {st.over && gaze && <button class="gaze-back brush" onClick={() => setGaze(false)}>史评</button>}

      {menu && (
        <div class="pause">
          <InkScene dim />
          <TitleMark />
          <div class="pause-info">{scenarioById(st.scenario).name} · {facName(st, st.player)} · {d.era}{d.season} · 第 {st.turn - st.t0 + 1} 季</div>
          <nav class={'ts-menu pause-menu' + (st.tutorial ? '' : ' tight')}>
            <button class="ts-mi on" data-sfx="choose" onClick={() => setMenu(false)}><span>返回游戏</span></button>
            {st.tutorial ? <>
              <button class="ts-mi" onClick={() => { setMenu(false); setLessons(true); }}><span>课目表</span><em>选择其他课目</em></button>
              <button class="ts-mi" onClick={() => onLesson(st.tutorial!.id as LessonId)}><span>重做本课</span></button>
            </> : <>
              <button class="ts-mi" onClick={() => setBook(true)}><span>存档</span><em>手动存档与读档</em></button>
              <button class="ts-mi" data-menu="lessons" onClick={() => { setMenu(false); setLessons(true); }}><span>新手教程</span><em>当前战役已存档</em></button>
            </>}
            {prev && <button class="ts-mi" onClick={goBack}><span>回到上季</span><em>{saveLabel(prev).h}初</em></button>}
            <button class="ts-mi" onClick={() => { setMenu(false); setHelp('season'); }}><span>典籍</span></button>
            <button class="ts-mi" onClick={onQuit}><span>{st.tutorial ? '退出教程' : '回主菜单'}</span><em>{st.tutorial ? '进度已保留' : '已自动存档'}</em></button>
            {st.tutorial ? null : quit ? <button class="ts-mi sure" onClick={onRestart}><span>确定放弃？</span><em>结束当前战役，存档簿中的存档保留</em></button>
              : <button class="ts-mi" onClick={() => setQuit(true)}><span>放弃本局</span></button>}
          </nav>
          <div class="pause-snd"><LangCtl /><LevelCtl cls="cfg-row lv-row" level={st.level ?? 'mid'} onPick={(v) => act((s) => { s.level = v === 'mid' ? undefined : v; for (const F of Object.values(s.facs)) dropMods(F); stale(s); })} /><SoundCtl /><PlayCtl /></div>
        </div>
      )}
      {help && <Help start={help} onClose={() => setHelp(false)} />}
      {book && <SaveBook st={st} onLoad={(s) => { setMenu(false); setSel(null); onLoad(s); }} onClose={() => setBook(false)} />}
      <TipLayer onClose={(el) => { if (el.hasAttribute('data-tut') && el.getAttribute('data-tut')!.startsWith('res-')) setRes(null); }} />
      {st.tutorial && <Coach st={st} act={act} ui={teach} go={{ look: (id) => setFocus({ id, n: Date.now() }), halt: () => clock.setRun(false) }} hide={lessons} onList={() => setLessons(true)} onLesson={onLesson} onQuit={onQuit} />}
      {st.tutorial && lessons && <LessonList cur={st.tutorial.id} at={st.tutorial.i} onPick={onLesson} onResume={() => setLessons(false)} onClose={() => setLessons(false)} onQuit={onQuit} />}
      {!st.tutorial && lessons && <LessonList cur={loadTeach()?.tutorial?.id} at={loadTeach()?.tutorial?.i} onPick={onLesson} onResume={() => onLesson()} onClose={() => setLessons(false)} />}
    </div>
  );
}

/** 倍率写成百分比：1.25 → +25%，0.85 → −15% */
const pctUp = (v: number) => { const p = Math.round((v - 1) * 100); return p === 0 ? '±0' : (p > 0 ? '+' : '−') + Math.abs(p) + '%'; };

/** 各样消息配什么声音 */
const NOTE_SFX: Partial<Record<Note['k'], Sfx>> = { built: 'build', tier: 'triumph', siege: 'battle', lost: 'defeat', won: 'victory', arrive: 'march', meet: 'battle', season: 'turn' };


function Legend({ mode }: { mode: MapMode }) {
  const L: Record<MapMode, [string, string][]> = {
    owner: [['#C0392B', '交战边界'], ['#1E1A16', '势力边界']],
    dev: [['#F1E8D2', '未开发'], ['#5E7A3A', '改良和建筑多']],
    pop: [['#F1E8D2', '人少'], ['#7E5A3A', '人多']],
    order: [['#B8483A', '民心低'], ['#6F9A5A', '民心高']],
    diplo: [['#D88B7C', '交战'], ['#9DBB86', '同盟'], ['#C9C2B0', '停战']],
    supply: [['#4F7A3E', '粮足（可养营数多）'], ['#B8483A', '驻军缺粮'], ['#9A7A52', '粮道被劫']],
    trade: [...GOOD_IDS.map((g): [string, string] => [GOODS[g].color, GOODS[g].name]), ['#C9A13B', '本方商路'], ['#A8322A', '奇观']],
  };
  return <div class="legend">{L[mode].map(([c, t]) => <span key={t}><i style={{ background: c }} />{t}</span>)}</div>;
}

function Report({ st, onClose, go, onBack, onCounsel, onBattle }: { st: GameState; onBattle: (i: number) => void; onClose: () => void; go: Go; onBack?: () => void; onCounsel: (i: number) => void }) {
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
