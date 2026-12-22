// 初平元年到初平四年（190–193）：讨董诸战、孙坚之死、界桥、刘虞之死、连环计、曹嵩被害、袁术移屯寿春。
// 正史为骨架、演义名场面为分支；184、190 两个开局都有。前提（人物在不在、谁占着哪里）不满足就不发生。
import { addBuff } from './mods';
import type { FacSpec } from '../data/scenarios';
import { breakUp, enlist, junOf, raise, transfer } from './factions';
import { kill } from './life';
import { active, alive, anfu, claim, endWar, type EventDef, facOf, hurtPct, inZhou, largest, makeWar, moveChar, ruledBy, tellWorld as say, touches } from './evkit';
import type { FacId, GameState } from './types';
import { char, countiesOf, county, log, rand, rel, turnOf as T } from './util';

const early = (st: GameState) => st.scenario === '184' || st.scenario === '190';
const within = (st: GameState, a: number, b: number) => early(st) && st.turn >= a && st.turn <= b;
const fresh = (st: GameState) => st.turn > st.t0; // 开局第一季只放开场白
const XIANYU: FacSpec = { id: 'xianyu', name: '鲜于辅', ruler: 'xianyufu', color: '#6E7DA8', capital: 'yuyang', grain: 200, coin: 80, manpower: 6, iron: 3, horse: 6, prestige: 20, legit: 55, minor: true, note: '刘虞旧部，誓报故主之仇' };
const seatsOfYuan = (st: GameState) => countiesOf(st, 'yuan').filter((c) => c.kind === 'seat').length;

export const HISTORY191: EventDef[] = [
  // —— 初平元年：温酒斩华雄（演义）／阳人之战（正史，孙坚斩华雄） ——
  {
    id: 'h_huaxiong',
    who: (st) => {
      if (!alive(st, 'dong') || !active(st, 'huaxiong', 'dong')) return null;
      const g = facOf(st, 'guanyu');
      if (g && g !== 'dong' && st.facs[g].ruler === 'liubei') return g;
      return ruledBy(st, 'sunjian');
    },
    when: (st) => within(st, T(190, 0), T(191, 0)) && fresh(st),
    make: (st, f) => st.facs[f].ruler === 'liubei' ? {
      title: '温酒斩华雄', portrait: '关羽',
      body: '董卓派猛将华雄出关挑战，连斩联军数将，诸侯大惊失色。袁绍叹道：“可惜我的上将颜良、文丑不在！”刘备帐下马弓手关羽请战，曹操斟上一杯热酒给他。关羽说：“酒先放下，我去去就来。”提刀出帐，飞身上马，不多时便提着华雄的人头掷于帐前——那杯酒还是温的。（演义；正史华雄为孙坚所斩）',
      options: [
        { id: 'go', label: '令关羽出战', effects: ['华雄被斩', '名望 +10，关羽忠诚 +10', '董卓各军士气 −10', '关东诸侯好感 +10'] },
        { id: 'three', label: '兄弟三人同去叫阵', effects: ['华雄闻风避战，不出关', '名望 +4，关羽、张飞忠诚 +5'] },
        { id: 'no', label: '不与诸侯争功', effects: ['主力趁空操练：士气 +10'] },
      ],
    } : {
      title: '阳人之战', portrait: '孙坚',
      body: '你进驻阳人，董卓派胡轸领步骑五千来攻，吕布统领骑兵。胡轸与吕布不和，军中夜里惊乱，士卒四散。你乘势出击，大破敌军，斩其都督华雄。',
      options: [
        { id: 'go', label: '乘胜追击，斩华雄', effects: ['华雄被斩', '名望 +10', '董卓各军士气 −10'] },
        { id: 'zhao', label: '生擒华雄，收为己用（幻想）', effects: ['五成把握：华雄来归', '不成则让他走脱，名望 +5'] },
        { id: 'luo', label: '不恋小胜，直趋洛阳', effects: ['两年内进攻 +10%', '宣称河南', '华雄走脱'] },
      ],
    },
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'three') { F.prestige += 4; for (const id of ['guanyu', 'zhangfei']) { const c = char(st, id); if (c) c.loyalty = Math.min(100, c.loyalty + 5); } return; }
      if (opt === 'no') { const a = largest(st, f); if (a) a.morale = Math.min(100, a.morale + 10); return; }
      if (opt === 'zhao') { if (rand(st) < 0.5) { moveChar(st, 'huaxiong', f); log(st, '孙坚生擒华雄，收为部将'); } else F.prestige += 5; return; }
      if (opt === 'luo') { claim(st, f, ['henan']); addBuff(st, F, 'x_luo', '直趋洛阳', { att: 0.1 }, 8); return; }
      const guan = F.ruler === 'liubei';
      const hx = char(st, 'huaxiong');
      if (hx && hx.status === 'active') kill(st, hx, '被斩', true, f);
      F.prestige += 10;
      if (guan) {
        const g = char(st, 'guanyu'); if (g) g.loyalty = Math.min(100, g.loyalty + 10);
        for (const o of Object.keys(st.facs)) if (o !== f && st.facs[o].alive && rel(st, o, 'dong').war) rel(st, f, o).opinion += 10;
      }
      for (const a of st.armies) if (a.fac === 'dong') a.morale = Math.max(0, a.morale - 10);
      log(st, guan ? '关羽温酒斩华雄' : '孙坚破胡轸于阳人，斩华雄');
      if (f !== st.player) say(st, guan ? '温酒斩华雄' : '阳人之战', guan ? '华雄连斩联军数将，刘备帐下关羽请战，提刀出帐，片刻便斩了华雄回来，曹操斟的酒还是温的。' : '孙坚进驻阳人，董卓派胡轸、吕布来攻。胡轸与吕布不和，军中夜里惊乱，孙坚乘势击破，斩其都督华雄。', guan ? '关羽' : '孙坚');
    },
    ai: () => 'go',
  },
  // —— 初平元年：三英战吕布（演义） ——
  {
    id: 'h_sanying',
    who: (st) => {
      if (!alive(st, 'dong') || !active(st, 'lvbu', 'dong')) return null;
      const f = ruledBy(st, 'liubei');
      return f && active(st, 'guanyu', f) && active(st, 'zhangfei', f) ? f : null;
    },
    when: (st) => within(st, T(190, 1), T(191, 1)) && fresh(st),
    make: () => ({
      title: '三英战吕布', portrait: '吕布',
      body: '吕布率铁骑出虎牢关，头戴紫金冠，手持方天画戟，胯下赤兔马，联军八路诸侯无人能挡。张飞挺丈八蛇矛出战，五十回合不分胜负；关羽舞青龙偃月刀夹攻，又战三十回合；你拔双股剑助战。三人围住吕布，走马灯般厮杀。吕布招架不住，拨马退回关上。',
      options: [
        { id: 'fight', label: '兄弟三人齐出', effects: ['名望 +15', '关羽、张飞忠诚 +5', '吕布所部士气 −15'] },
        { id: 'jian', label: '阵前喊话，离间吕布', effects: ['吕布忠诚 −15，名望 +4'] },
        { id: 'no', label: '避其锋芒，趁乱取辎重', effects: ['粮 +60，铁 +3'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt === 'jian') { const l = char(st, 'lvbu'); if (l) l.loyalty = Math.max(0, l.loyalty - 15); st.facs[f].prestige += 4; return; }
      if (opt === 'no') { st.facs[f].grain += 60; st.facs[f].iron += 3; return; }
      st.facs[f].prestige += 15;
      for (const id of ['guanyu', 'zhangfei']) { const c = char(st, id); if (c) c.loyalty = Math.min(100, c.loyalty + 5); }
      const a = st.armies.find((x) => x.gen === 'lvbu');
      if (a) a.morale = Math.max(0, a.morale - 15);
      log(st, '刘备、关羽、张飞战吕布于虎牢关下');
      if (f !== st.player) say(st, '三英战吕布', '吕布出虎牢关挑战，诸侯无人能挡。刘备、关羽、张飞三人围住吕布厮杀，吕布招架不住，退回关上。', '吕布');
    },
    ai: () => 'fight',
  },
  // —— 初平元年：焚洛阳，迁长安 ——
  {
    id: 'h_qiandu',
    who: (st) => (ruledBy(st, 'dongzhuo') === 'dong' && st.facs.dong.capital !== 'jingzhao' && county(st, 'jingzhao').owner === 'dong' ? 'dong' : null),
    when: (st) => within(st, T(190, 1), T(191, 3)) && countiesOf(st, 'dong').length > 0 && Object.keys(st.facs).some((o) => o !== 'dong' && rel(st, o, 'dong').war),
    make: () => ({
      title: '焚洛阳，迁长安', portrait: '董卓',
      body: '关东兵起，洛阳四面受敌。你提议迁都长安，司徒杨彪、太尉黄琬劝阻，都被罢官。于是驱赶洛阳数百万百姓西入关中，兵马在后驱逼，百姓互相践踏；宫殿、官府、民宅尽数烧毁，方圆二百里化为焦土。又让吕布挖开历代帝陵，收取珍宝。',
      options: [
        { id: 'go', label: '挟天子西迁长安', effects: ['治所与天子迁到京兆（长安）', '钱 +300（掘陵所得）', '河南尹人口 −40%、民心 −30', '大义 −8'] },
        { id: 'soft', label: '奉驾西迁，不焚宫室', effects: ['治所与天子迁到京兆（长安）', '大义 +2，河南尹民心 −10', '宗室百官稍安'] },
        { id: 'stay', label: '死守洛阳', effects: ['与关东诸侯决战于洛阳', '大义 +3，守方战力 +10%（8 季）'] },
      ],
    }),
    apply: (st, f, opt) => {
      const D = st.facs[f];
      if (opt === 'stay') { D.legit = Math.min(100, D.legit + 3); addBuff(st, D, 'x_shouluo', '死守洛阳', { def: 0.1 }, 8); return; }
      D.capital = 'jingzhao';
      st.flags.luoyang = opt === 'soft' ? 'whole' : 'burnt'; // 洛阳用哪张图看这个
      if (opt === 'soft') { if (st.flags.emperor === f) st.flags.emperorAt = 'jingzhao'; D.legit = Math.min(100, D.legit + 2); for (const c of st.counties.filter((x) => x.jun === 'henan')) c.order = Math.max(0, c.order - 10); log(st, '董卓奉天子西迁长安'); return; }
      if (st.flags.emperor === f) st.flags.emperorAt = 'jingzhao';
      D.coin += 300; D.legit = Math.max(0, D.legit - 8);
      for (const c of st.counties.filter((x) => x.jun === 'henan')) { c.pop = Math.max(1, Math.round(c.pop * 0.6 * 10) / 10); c.order = Math.max(0, c.order - 30); }
      log(st, '董卓焚洛阳，挟天子西迁长安');
      if (f !== st.player) say(st, '焚洛阳，迁长安', '董卓挟天子西迁长安，驱赶洛阳数百万百姓入关，烧尽宫殿官府，方圆二百里化为焦土；又让吕布挖开历代帝陵。', '董卓', ['天子迁到长安']);
    },
    ai: () => 'go',
  },
  // —— 初平二年：孙坚得传国玉玺 ——
  {
    id: 'h_yuxi',
    who: (st) => ruledBy(st, 'sunjian'),
    when: (st) => within(st, T(191, 0), T(192, 0)) && !st.flags.yuxi,
    make: (st) => ({
      title: '传国玉玺', portrait: '孙坚',
      body: '你进军洛阳。董卓烧了宫室、挖了帝陵，洛阳方圆二百里一片焦土。你清扫宗庙，以牛羊猪三牲祭祀。军士在城南甄官井中捞出一方印玺：四寸见方，顶上盘着五条龙，刻着“受命于天，既寿永昌”——正是传国玉玺。',
      options: [
        { id: 'keep', label: '密藏玉玺', effects: ['名望 +15，大义 −3', '日后可凭玉玺向袁术借兵', ...(alive(st, 'yuanshu') ? ['袁术好感 −10'] : [])] },
        { id: 'huan', label: '遣使送还天子', effects: ['大义 +15，名望 +8', '孙氏忠名传于天下'] },
        ...(alive(st, 'yuanshu') ? [{ id: 'give', label: '献于袁术', effects: ['与袁术好感 +30', '袁术得玉玺，渐生僭越之心'] }] : []),
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'huan') { st.flags.yuxi = String(st.flags.emperor ?? 'han'); F.legit = Math.min(100, F.legit + 15); F.prestige += 8; log(st, '孙坚遣使送传国玉玺归于天子'); return; }
      if (opt === 'give' && alive(st, 'yuanshu')) { st.flags.yuxi = 'yuanshu'; rel(st, f, 'yuanshu').opinion += 30; log(st, '孙坚以传国玉玺献袁术'); return; }
      st.flags.yuxi = f; F.prestige += 15; F.legit = Math.max(0, F.legit - 3);
      if (alive(st, 'yuanshu')) rel(st, f, 'yuanshu').opinion -= 10;
      log(st, '孙坚于洛阳甄官井中得传国玉玺');
      if (f !== st.player) say(st, '传国玉玺', '孙坚进军洛阳，清扫宗庙。军士在甄官井中捞出传国玉玺，刻着“受命于天，既寿永昌”。孙坚把它藏了起来。', '孙坚');
    },
    ai: () => 'keep',
  },
  // —— 初平二年冬：孙坚之死（岘山） ——
  {
    id: 'h_xianshan',
    who: (st) => (alive(st, 'liubiao') && st.facs.liubiao.ruler === 'liubiao' ? ruledBy(st, 'sunjian') : null),
    when: (st, f) => within(st, T(191, 3), T(193, 0)) && !rel(st, f, 'liubiao').ally,
    make: () => ({
      title: '岘山', portrait: '孙坚',
      body: '袁术派你征讨荆州。刘表派黄祖在樊城、邓县之间迎战，被你击破，你渡过汉水围住襄阳。黄祖夜里出城调兵，正要回城，你乘胜追击，单骑走上岘山。竹林间伏兵骤起……',
      options: [
        { id: 'chase', label: '单马追击黄祖', effects: ['孙坚中伏身亡，长子孙策继位', '孙氏与刘表结下血仇（复仇之战不耗大义）'] },
        { id: 'wei', label: '围城不追，缓缓图之', effects: ['孙坚得免，与刘表开战', '一年内围城 +20%', '士卒久顿坚城：主力士气 −10'] },
        { id: 'stop', label: '穷寇莫追（幻想）', effects: ['孙坚得免，寿数延长', '与刘表罢兵（停战 8 季）', '袁术怪你逗留不进：名望 −10'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'wei') { const j = char(st, 'sunjian'); if (j) j.dies = Math.max(j.dies, 200); makeWar(st, f, 'liubiao'); addBuff(st, F, 'x_weixiang', '围襄阳', { siege: 0.2 }, 4); const a = largest(st, f); if (a) a.morale = Math.max(0, a.morale - 10); return; }
      if (opt === 'stop') {
        const sj = char(st, 'sunjian'); if (sj) sj.dies = Math.max(sj.dies, 205);
        if (rel(st, f, 'liubiao').war) endWar(st, f, 'liubiao', 8);
        F.prestige = Math.max(0, F.prestige - 10);
        return;
      }
      // 长子孙策随父从军
      const ce = char(st, 'sunce');
      if (ce && ce.status !== 'dead' && ce.status !== 'captive' && ce.fac !== st.player) { if (ce.status === 'unborn' || ce.status === 'free') enlist(st, 'sunce', f, true); }
      if (active(st, 'sunce', f)) F.heir = 'sunce';
      makeWar(st, f, 'liubiao');
      const sj = char(st, 'sunjian')!;
      kill(st, sj, '中伏身亡于岘山', false, 'liubiao');
      if (f !== st.player) say(st, '孙坚之死', '孙坚征讨荆州，渡汉水围住襄阳。他乘胜追击黄祖，单骑走上岘山，被埋伏在竹林里的黄祖军士射杀，年三十七。长子孙策年方十七。', '孙坚');
    },
    ai: () => 'chase',
  },
  // —— 初平二年至三年：界桥之战 ——
  {
    id: 'h_jieqiao',
    who: (st) => (ruledBy(st, 'yuanshao') === 'yuan' && ruledBy(st, 'gongsunzan') && ruledBy(st, 'gongsunzan') !== st.player && active(st, 'quyi', 'yuan') ? 'yuan' : null),
    when: (st) => within(st, T(191, 3), T(193, 0)) && seatsOfYuan(st) >= 3 && !rel(st, 'yuan', ruledBy(st, 'gongsunzan')!).ally,
    make: () => ({
      title: '界桥', portrait: '麴义',
      body: '公孙瓒的堂弟公孙越死于袁、孙相争，他因此怨恨你，起兵南下，屯在界桥以南二十里：步兵三万列成方阵，白马义从万余骑分在左右，旌旗铠甲，光耀天地。你命麴义领八百精兵打头阵，千张强弩在两旁接应。',
      options: [
        { id: 'go', label: '令麴义先登', effects: ['与公孙瓒开战（若未开战）', '公孙瓒最大一支军团折损三成、士气 −30', '名望 +10', '麴义恃功而骄：忠诚 −5'] },
        { id: 'jiao', label: '遣使刘虞，两面夹击', effects: ['与公孙瓒开战（若未开战）', '刘虞好感 +25，公孙瓒与刘虞好感 −30', '一年内守方战力 +15%'] },
        { id: 'no', label: '坚壁清野，不与争锋', effects: ['与公孙瓒好感 +10'] },
      ],
    }),
    apply: (st, f, opt) => {
      const g = ruledBy(st, 'gongsunzan')!;
      if (opt === 'jiao') {
        makeWar(st, f, g); addBuff(st, st.facs[f], 'x_jieqiao', '坚阵以待', { def: 0.15 }, 4);
        const L = ruledBy(st, 'liuyu'); if (L) { rel(st, f, L).opinion += 25; rel(st, g, L).opinion -= 30; } return;
      }
      if (opt !== 'go') { rel(st, f, g).opinion += 10; return; }
      makeWar(st, f, g);
      const a = largest(st, g);
      hurtPct(a, 0.3); if (a) a.morale = Math.max(0, a.morale - 30);
      st.facs[f].prestige += 10;
      const q = char(st, 'quyi'); if (q) q.loyalty = Math.max(0, q.loyalty - 5);
      log(st, '麴义先登，大破公孙瓒于界桥');
      if (f !== st.player) say(st, '界桥之战', '公孙瓒南下，白马义从分列左右。袁绍命麴义的八百精兵伏在盾下不动，等敌骑冲到几十步内，一齐跃起，强弩齐发，中者必倒，公孙瓒大败。', '麴义');
    },
    ai: () => 'go',
  },
  // —— 初平三年：连环计 ——
  {
    id: 'h_lianhuan',
    who: (st) => (ruledBy(st, 'dongzhuo') === 'dong' && active(st, 'lvbu', 'dong') && active(st, 'wangyun', 'dong') && !st.flags.lvbuLoyal ? 'dong' : null),
    when: (st) => within(st, T(192, 0), T(193, 3)),
    make: (st) => ({
      title: '连环计', portrait: '貂蝉',
      body: '司徒王允见你日益凶暴，暗中结交吕布。王允府中歌女貂蝉，先许给吕布，又献给了你。吕布在凤仪亭见貂蝉哭诉，怒形于色。李儒劝你：“当年楚庄王宴上有人调戏爱妃，他不但不追究，反让众人扯断帽缨遮掩……不如把貂蝉赐给吕布，他感恩戴德，必以死相报。”',
      options: [
        { id: 'keep', label: '貂蝉不可与人', effects: ['八成可能：王允、吕布合谋，于北掖门刺杀董卓', '董卓死后，李傕、郭汜接掌西凉军，攻破长安，杀王允', '吕布、张辽、高顺出奔关东'] },
        { id: 'give', label: '听李儒之言，以貂蝉赐吕布（幻想）', disabled: active(st, 'liru', 'dong') ? undefined : '需要李儒在帐下', effects: ['吕布感恩：忠诚 +25，不会再被离间', '王允计穷：称病不出', '董卓寿数延长'] },
        { id: 'wang', label: '先下手，收王允（幻想）', effects: ['王允下狱而死，大义 −8', '长安士族离心：汉臣忠诚 −15', '六成可能吕布惊惧出奔'] },
      ],
    }),
    apply: (st, f, opt) => {
      const D = st.facs[f];
      const lb = char(st, 'lvbu')!, dz = char(st, 'dongzhuo')!;
      if (opt === 'give') {
        lb.loyalty = Math.min(100, lb.loyalty + 25); lb.loyMod += 15;
        st.flags.lvbuLoyal = true;
        dz.dies = Math.max(dz.dies, 198);
        enlist(st, 'diaochan', f, true);
        const dc = char(st, 'diaochan'); if (dc) dc.note = '已赐吕布为妾';
        log(st, '董卓以貂蝉赐吕布');
        return;
      }
      if (opt === 'wang') {
        const w = char(st, 'wangyun'); if (w && w.status === 'active') kill(st, w, '下狱而死', false, f);
        D.legit = Math.max(0, D.legit - 8); st.flags.lvbuLoyal = true;
        for (const c of st.chars) if (c.status === 'active' && c.fac === f && c.pol >= 13) c.loyalty = Math.max(0, c.loyalty - 15);
        if (rand(st) < 0.6) { for (const id of ['lvbu', 'zhangliao', 'gaoshun']) if (active(st, id, f)) moveChar(st, id, 'free', 'henei'); log(st, '王允下狱，吕布惊惧出奔'); }
        return;
      }
      if (rand(st) >= 0.8) {
        const wy = char(st, 'wangyun'); if (wy && wy.status === 'active') kill(st, wy, '事泄被杀', false, f);
        lb.loyalty = Math.max(0, lb.loyalty - 10);
        log(st, '王允谋泄被杀');
        if (f !== st.player) say(st, '王允事泄', '司徒王允密谋诛杀董卓，事情泄露被杀。吕布惶恐不安。', '王允');
        return;
      }
      // 吕布刺董：西凉旧部李傕继统其众，吕布等出奔
      const heir = ['lijue', 'guosi', 'zhangjiz', 'niufu'].find((id) => active(st, id, f));
      if (heir) D.heir = heir;
      kill(st, dz, '为吕布所杀');
      for (const id of ['lvbu', 'zhangliao', 'gaoshun']) if (active(st, id, f)) moveChar(st, id, 'free', 'henei');
      const dc = char(st, 'diaochan');
      if (dc && dc.status === 'unborn') { dc.status = 'free'; dc.fac = 'none'; dc.loc = 'henei'; dc.note = '随吕布出奔'; }
      const wy = char(st, 'wangyun'); if (wy && wy.status === 'active') kill(st, wy, '为李傕所杀', true);
      D.legit = Math.max(0, D.legit - 10);
      for (const a of st.armies) if (a.fac === f) a.morale = Math.max(0, a.morale - 15);
      log(st, '王允、吕布诛董卓；李傕、郭汜攻破长安');
      say(st, '连环计', '王允用貂蝉离间董卓、吕布。董卓入朝时，吕布在北掖门持诏书刺杀了他，长安军民相互庆贺。不久，董卓旧部李傕、郭汜用贾诩之计，收拢十余万兵马攻破长安，杀了王允。吕布带数百骑出武关东逃，张辽、高顺随行。', '貂蝉', ['吕布、张辽、高顺在野（河内一带），可以招揽']);
    },
    ai: () => 'keep',
  },
  // —— 初平四年：刘虞之死 ——
  {
    id: 'h_liuyu',
    who: (st) => {
      const g = ruledBy(st, 'gongsunzan');
      return g && ruledBy(st, 'liuyu') && ruledBy(st, 'liuyu') !== st.player ? g : null;
    },
    when: (st, f) => within(st, T(193, 0), T(194, 3)) && touches(st, f, ruledBy(st, 'liuyu')!) && !rel(st, f, ruledBy(st, 'liuyu')!).ally,
    make: () => ({
      title: '刘虞之死', portrait: '刘虞',
      body: '刘虞与你积怨日深，起兵十万来攻。刘虞不懂打仗，还告诫士卒“不要伤及旁人，只杀公孙瓒一人”。你招募数百敢死之士，顺风放火，直冲敌阵，大破其众，在居庸擒获刘虞。幽州百姓夹道看着囚车，没有人出声。',
      options: [
        { id: 'kill', label: '斩刘虞于蓟市', effects: ['只得蓟城一郡，民心 −20，大义 −10', '鲜于辅收集旧部据渔阳等地，誓报此仇', '乌桓、鲜卑与你结怨'] },
        { id: 'jin', label: '囚之蓟城，逼其上表，以他的名义发令', effects: ['得蓟城一郡，大义 −4', '宣称幽州诸郡，三年内在幽州招抚更易成', '幽州其余各城各自为守'] },
        { id: 'keep', label: '奉刘虞为州牧，不害其命（幻想）', effects: ['与刘虞罢兵结盟', '大义 +8，名望 +8'] },
      ],
    }),
    apply: (st, f, opt) => {
      const L = ruledBy(st, 'liuyu')!;
      const F = st.facs[f];
      if (opt === 'keep') { endWar(st, f, L, 8); rel(st, f, L).ally = true; rel(st, f, L).opinion = Math.max(rel(st, f, L).opinion, 50); F.legit = Math.min(100, F.legit + 8); F.prestige += 8; return; }
      const ji = junOf(st, 'guangyang', [L]);
      const seat = ji.length ? ji : [st.facs[L].capital];
      if (opt === 'kill') {
        const rest = countiesOf(st, L).map((c) => c.id).filter((id) => !seat.includes(id));
        const ok = active(st, 'xianyufu', L) && rest.length > 0 && raise(st, XIANYU, { sites: rest, from: [L], officers: ['xianyuyin', 'yanrou', 'tianchou'], armies: [['xianyu', 'xianyufu', 'yuyang', 4, 3, 0]], wars: [f] });
        if (ok) for (const id of ['xianyuyin', 'yanrou', 'tianchou']) { const c = char(st, id); if (c && c.status === 'active' && c.fac === L) c.fac = 'xianyu'; }
        breakUp(st, L, f, { sites: seat, troops: 0.3, order: 35 });
        kill(st, char(st, 'liuyu')!, '被公孙瓒斩于蓟市', true);
        if (ok) st.facs.xianyu.revenge = f;
        F.legit = Math.max(0, F.legit - 10);
        for (const o of ['wuhuan', 'xianbei']) if (alive(st, o)) rel(st, f, o).opinion -= 30;
        log(st, '公孙瓒杀刘虞，鲜于辅据渔阳起兵报仇');
      } else {
        breakUp(st, L, f, { sites: seat, troops: 0.3, order: 45 });
        const ly = char(st, 'liuyu'); if (ly) { ly.status = 'captive'; ly.fac = L; ly.captor = f; ly.capturedAt = st.turn; }
        F.legit = Math.max(0, F.legit - 4);
        claim(st, f, ['zhuojun', 'daijun', 'shanggu', 'yuyang']); anfu(st, f, '幽州', 12);
        log(st, '公孙瓒囚刘虞于蓟城，挟其名以令幽州');
      }
      if (f !== st.player) say(st, '刘虞之死', '幽州牧刘虞攻打公孙瓒，因不懂用兵，被公孙瓒打败，在居庸被擒，于蓟城街市被斩。刘虞素有恩德，北方百姓无不痛惜；鲜于辅、阎柔等人收集旧部，誓要报仇。', '刘虞');
    },
    ai: () => 'kill',
  },
  // —— 初平四年：曹嵩被害，曹操东征徐州 ——
  {
    id: 'h_caosong',
    who: (st) => (ruledBy(st, 'caocao') && ruledBy(st, 'taoqian') && ruledBy(st, 'taoqian') !== ruledBy(st, 'caocao') ? ruledBy(st, 'caocao') : null),
    when: (st, f) => within(st, T(193, 1), T(194, 1)) && !rel(st, f, ruledBy(st, 'taoqian')!).ally,
    make: () => ({
      title: '曹嵩被害', portrait: '曹操',
      body: '你父亲曹嵩辞官后在琅邪避难，你派泰山太守应劭去接。陶谦部将张闿贪图他的财物，在华县、费县之间截杀了曹嵩，你的弟弟曹德和家人四十余口全部遇害。',
      options: [
        { id: 'tu', label: '尽起兵东征，血债血偿', effects: ['与陶谦开战（复仇，不耗大义）', '复仇之师：进攻 +15%（6 季）', '所过多所残戮：陶谦诸城民心 −20，大义 −10'] },
        { id: 'zhu', label: '只诛首恶，抚其百姓', effects: ['与陶谦开战（复仇，不耗大义）', '大义 +5'] },
        { id: 'no', label: '国事为重，暂缓复仇', effects: ['名望 −10'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      const Tq = ruledBy(st, 'taoqian')!;
      if (opt === 'no') { F.prestige = Math.max(0, F.prestige - 10); return; }
      F.revenge = Tq;
      makeWar(st, f, Tq);
      if (opt === 'tu') {
        addBuff(st, F, 'fuchou_xu', '复仇之师', { att: 0.15 }, 6);
        for (const c of countiesOf(st, Tq)) c.order = Math.max(0, c.order - 20);
        F.legit = Math.max(0, F.legit - 10);
      } else F.legit = Math.min(100, F.legit + 5);
      log(st, '曹嵩为陶谦部将所害，曹操兴兵东征徐州');
      if (f !== st.player) say(st, '曹操征徐州', '曹操的父亲曹嵩在琅邪避难，被陶谦部将张闿所杀。曹操兴兵东征，连下十余城，所过之处大肆杀戮，尸体堵塞，泗水为之不流。', '曹操');
    },
    ai: () => 'tu',
  },
  // —— 初平四年：匡亭之战，袁术移屯寿春 ——
  {
    id: 'h_shouchun',
    who: (st) => ruledBy(st, 'yuanshu'),
    when: (st, f) => within(st, T(193, 0), T(194, 1)) && county(st, 'nanyang').owner === f && county(st, 'jiujiang').owner !== f
      && ['none', 'han'].includes(county(st, 'jiujiang').owner),
    make: () => ({
      title: '移屯寿春', portrait: '袁术',
      body: '南阳人口数百万，你却奢侈无度、横征暴敛，百姓叫苦。刘表断了你的粮道，你领兵进入陈留，屯在封丘，在匡亭被曹操大败，一路被追到襄邑、宁陵。谋士劝你：九江寿春是淮南富庶之地，扬州刺史陈温刚死，可以前去占据。',
      options: [
        { id: 'go', label: '弃南阳，移屯寿春', effects: ['得寿春一城，治所移往；宣称九江、庐江', '三年内在扬州招抚更易成', '南阳诸城就此无主'] },
        { id: 'stay', label: '固守南阳，整顿吏治', effects: ['南阳诸城民心 +12', '钱 −60，名望 −3'] },
        { id: 'back', label: '北上再战，雪匡亭之耻', effects: ['全军士气 +10，一年内进攻 +10%', '粮 −80，主力折损一成'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'stay') { F.coin -= 60; F.prestige = Math.max(0, F.prestige - 3); for (const c of countiesOf(st, f)) if (c.jun === 'nanyang') c.order = Math.min(100, c.order + 12); return; }
      if (opt === 'back') { F.grain = Math.max(0, F.grain - 80); hurtPct(largest(st, f), 0.1); addBuff(st, F, 'x_kuangting', '雪匡亭之耻', { att: 0.1 }, 4); for (const a of st.armies) if (a.fac === f) a.morale = Math.min(100, a.morale + 10); return; }
      transfer(st, 'jiujiang', f);
      F.capital = 'jiujiang';
      for (const c of st.counties.filter((x) => x.jun === 'nanyang' && x.owner === f)) { transfer(st, c.id, 'none'); c.owner = 'none'; c.core = 'none'; }
      for (const a of st.armies.filter((x) => x.fac === f && county(st, x.loc).owner !== f)) { a.loc = 'jiujiang'; a.order = { k: 'hold' }; a.dest = undefined; }
      claim(st, f, ['jiujiang', 'lujiang']); anfu(st, f, '扬州', 12);
      if (alive(st, 'liubiao')) claim(st, 'liubiao', ['nanyang']);
      log(st, '袁术败于匡亭，弃南阳，移屯寿春');
      if (f !== st.player) say(st, '袁术移屯寿春', '袁术屯在封丘，在匡亭被曹操大败，于是放弃南阳，逃往九江，杀了扬州刺史陈温，占据寿春。宛城一带从此无主。', '袁术', [], touches(st, st.player, f));
    },
    ai: () => 'go',
  },
];

export const inYanzhou = (st: GameState, f: FacId) => inZhou(st, f, '兖州');
