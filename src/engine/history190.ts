// 190 年以后、官渡以前的结构性事件（184、190 两个开局都有）：韩馥让冀州、曹操入主兖州。
// 其余名场面（虎牢关、连环计、三让徐州、迎天子、白门楼……）在下一次发布补上。
import { absorb, kill } from './life';
import { active, alive, type EventDef, tell } from './evkit';
import type { GameState } from './types';
import { atWar, char, countiesOf, turnOf as T } from './util';
import { neighbors } from './map';

const early = (st: GameState) => st.scenario === '184' || st.scenario === '190';
const borders = (st: GameState, a: string, b: string) => countiesOf(st, a).some((c) => neighbors(c.id).some((n) => st.counties.find((x) => x.id === n)?.owner === b));

export const HISTORY190: EventDef[] = [
  // —— 初平二年：韩馥让冀州 ——
  {
    id: 'h_jizhou',
    who: (st) => (alive(st, 'yuan') && alive(st, 'hanfu') && st.player !== 'hanfu' ? 'yuan' : null),
    when: (st) => early(st) && st.turn >= T(191, 1) && st.turn <= T(192, 3) && st.facs.yuan.ruler === 'yuanshao' && st.facs.hanfu.ruler === 'hanfu'
      && active(st, 'hanfu', 'hanfu') && !atWar(st, 'yuan', 'hanfu') && borders(st, 'yuan', 'hanfu'),
    make: () => ({
      title: '韩馥让冀州', portrait: '逢纪',
      body: '逢纪献策：暗中约公孙瓒南下，韩馥必定害怕；再派能言善辩之人去讲明利害，冀州可不战而得。荀谌、高干去见韩馥。韩馥胆小，长史耿武、别驾闵纯苦苦劝阻也不听，便把冀州让给了你。',
      options: [
        { id: 'take', label: '领冀州牧', effects: ['韩馥的地盘、兵马、人物并入本方', '沮授、田丰、审配、张郃等归你'] },
        { id: 'no', label: '不行此谲诈之事', effects: ['大义 +5'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt !== 'take') { st.facs[f].legit = Math.min(100, st.facs[f].legit + 5); return; }
      const hf = char(st, 'hanfu');
      absorb(st, 'hanfu', f, '韩馥', '让出冀州');
      if (hf && hf.status === 'active') { hf.fac = 'none'; hf.status = 'free'; }
      if (f !== st.player) tell(st, st.player, '韩馥让冀州', '袁绍用逢纪之计，逼韩馥让出冀州。耿武、闵纯拔刀阻拦也来不及，袁绍就此领冀州牧，河北之势由此而成。', '袁绍');
    },
    ai: () => 'take',
  },
  // —— 初平二年：曹操破黑山于东郡，袁绍表为东郡太守（桥瑁已为刘岱所杀） ——
  {
    id: 'h_dongjun',
    who: (st) => (alive(st, 'cao') ? 'cao' : null),
    when: (st) => early(st) && st.turn >= T(191, 2) && st.turn <= T(192, 0) && st.facs.cao.ruler === 'caocao' && alive(st, 'qiaomao') && st.player !== 'qiaomao' && !atWar(st, 'cao', 'qiaomao'),
    make: () => ({
      title: '东郡太守', portrait: '曹操',
      body: '刘岱与桥瑁不和，杀了桥瑁，让王肱接管东郡。黑山于毒、白绕等十余万人进犯东郡，王肱抵挡不住。你领兵进入东郡，在濮阳击破白绕。袁绍上表举你为东郡太守，治所设在东武阳。',
      options: [{ id: 'ok', label: '受任东郡', effects: ['东郡诸城归你'] }],
    }),
    apply: (st, f) => {
      const q = char(st, 'qiaomao');
      if (q && q.status === 'active') kill(st, q, '为刘岱所杀', true);
      if (alive(st, 'qiaomao')) absorb(st, 'qiaomao', f, '桥瑁', '被杀');
      if (f !== st.player) tell(st, st.player, '曹操领东郡', '刘岱杀了东郡太守桥瑁。黑山军进犯东郡，曹操领兵击破，袁绍上表举曹操为东郡太守。', '曹操');
    },
  },
  // —— 初平三年：刘岱死于黄巾，曹操入主兖州，收青州兵 ——
  {
    id: 'h_yanzhou',
    who: (st) => (alive(st, 'cao') && alive(st, 'liudai') && st.player !== 'liudai' ? 'cao' : null),
    when: (st) => early(st) && st.turn >= T(192, 1) && st.turn <= T(193, 3) && st.facs.cao.ruler === 'caocao' && !atWar(st, 'cao', 'liudai'),
    make: (st) => ({
      title: '入主兖州', portrait: '陈宫',
      body: `青州黄巾号称百万，涌入兖州，刺史刘岱轻率出战，兵败身死。陈宫去游说州中官员，与济北相鲍信等人一同迎你出任兖州牧。${alive(st, 'huangjin') ? '黄巾正在寿张一带，若能破之，降卒可编为一军。' : ''}`,
      options: [
        { id: 'take', label: '领兖州牧，追击黄巾', effects: ['刘岱（及鲍信）的地盘、兵马并入本方', ...(alive(st, 'huangjin') && st.player !== 'huangjin' ? ['青州黄巾降服，编为“青州兵”'] : [])] },
        { id: 'no', label: '不趁人之危', effects: ['大义 +3'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt !== 'take') { st.facs[f].legit = Math.min(100, st.facs[f].legit + 3); return; }
      const ld = char(st, 'liudai');
      if (ld && ld.status === 'active') kill(st, ld, '为黄巾所杀', true);
      if (alive(st, 'liudai')) absorb(st, 'liudai', f, '刘岱', '战死');
      if (alive(st, 'baoxin') && st.player !== 'baoxin') {
        const bx = char(st, 'baoxin');
        if (bx && bx.status === 'active') kill(st, bx, '力战而死', true);
        if (alive(st, 'baoxin')) absorb(st, 'baoxin', f, '鲍信', '战死');
      }
      if (alive(st, 'huangjin') && st.player !== 'huangjin' && st.facs.huangjin.minor) {
        absorb(st, 'huangjin', f, '黄巾渠帅', '兵败乞降');
        for (const a of st.armies) if (a.fac === f) a.morale = Math.min(100, a.morale + 5);
        st.facs[f].manpower += 10;
      }
      if (f !== st.player) tell(st, st.player, '曹操入主兖州', '刘岱死于青州黄巾之手，陈宫、鲍信迎曹操出任兖州牧。曹操追击黄巾到济北，收降卒三十余万，挑出精锐编为“青州兵”。', '曹操');
    },
    ai: () => 'take',
  },
];
