// 下方五类十三页的名册：页签叫什么、归哪一类、头一回打开时说什么。添一页：这里添一行，Sheet.tsx 里把它画出来。

import type { MapMode } from '../map/parts';

export type SheetId = 'home' | 'realm' | 'trade' | 'court' | 'chars' | 'army' | 'tech' | 'idea' | 'mission' | 'diplo' | 'scheme' | 'decide' | 'works';

export const SHEETS: { id: SheetId; icon: string; name: string; g: string }[] = [
  { id: 'realm', icon: 'county', name: '郡县', g: 'county' },
  { id: 'trade', icon: 'trade', name: '工商', g: 'goods' },
  { id: 'court', icon: 'hall', name: '朝堂', g: 'estates' },
  { id: 'chars', icon: 'person', name: '人物', g: 'char' },
  { id: 'home', icon: 'order', name: '家室', g: 'home' },
  { id: 'army', icon: 'barracks', name: '军务', g: 'template' },
  { id: 'tech', icon: 'sci', name: '方略', g: 'tech' },
  { id: 'idea', icon: 'policy', name: '理念', g: 'idea' },
  { id: 'mission', icon: 'mission', name: '任务', g: 'mission' },
  { id: 'diplo', icon: 'ally', name: '外交', g: 'opinion' },
  { id: 'scheme', icon: 'scheme', name: '计策', g: 'scheme' },
  { id: 'decide', icon: 'prestige', name: '决议', g: 'rank' },
  { id: 'works', icon: 'wonder', name: '大役', g: 'works' },
];

/** 合上这一页去看地图，看哪一种图式；没有对应的不列 */
export const SHEET_MAP: Partial<Record<SheetId, MapMode>> = { realm: 'dev', trade: 'trade', court: 'order', chars: 'gov', diplo: 'diplo', army: 'supply', scheme: 'sight' };

export const SHEET_NAME = Object.fromEntries(SHEETS.map((x) => [x.id, x.name])) as Record<SheetId, string>;

/** 每页第一次打开：说明这页管什么（取典籍词条）、先做什么；点“确认”就不再出现 */
export const GUIDE: Record<SheetId, { g: string[]; todo: string }> = {
  realm: { g: ['county'], todo: '标为“闲置”的郡可点击郡名安排营建，亦可开启“自动营建”。' },
  trade: { g: ['goods', 'route'], todo: '商路有空额时可开设新路；古迹可修缮，奇观可营造。' },
  court: { g: ['estates', 'policy'], todo: '先查看不满的集团并予以赏赐，再依需要推行政令。' },
  works: { g: ['works'], todo: '据有十五郡后可兴办大役。府库充裕时可择一项办理，效果永久。' },
  decide: { g: ['rank', 'strain'], todo: '条件满足时可进位；主公年高时宜早立储君；内忧渐深时可分封一方。' },
  army: { g: ['template', 'march'], todo: '可按编制一次征募成军；选中军团后点击地图远处城池，军团逐程行进。' },
  scheme: { g: ['scheme', 'spy'], todo: '每季可施行一项计策，宜选胜算较高者。平时可先遣细作，经营邻国眼线。' },
  chars: { g: ['char'], todo: '忠诚偏低者可赏赐或加官；太守、军师空缺时宜委任。' },
  home: { g: ['home', 'match'], todo: '无正室时宜先议婚；子女满六岁后可择师。' },
  diplo: { g: ['opinion', 'wary', 'rival'], todo: '点击势力名打开详情，可宣战、结盟或议和。取地之前，宜先查看各方戒心。' },
  tech: { g: ['tech'], todo: '可选择一项方略研究，以免学闲置。' },
  idea: { g: ['idea'], todo: '有空槽时可放入一组理念。' },
  mission: { g: ['mission'], todo: '绿框为可推行的任务；未解锁的任务以红字标明尚缺的前置。' },
};

/** 五个分组：志 政 军 人 略。志是整屏的任务书（ui/tree/Page.tsx），其余点开是带页签的面板 */
export const GROUPS: { id: string; ch: string; name: string; tabs: SheetId[] }[] = [
  { id: 'zhi', ch: '志', name: '任务', tabs: ['mission'] },
  { id: 'zheng', ch: '政', name: '内政', tabs: ['realm', 'trade', 'court', 'works', 'decide'] },
  { id: 'jun', ch: '军', name: '军事', tabs: ['army', 'scheme'] },
  { id: 'ren', ch: '人', name: '人物', tabs: ['chars', 'home', 'diplo'] },
  { id: 'lue', ch: '略', name: '方略', tabs: ['tech', 'idea'] },
];

export const groupOf = (id: SheetId) => GROUPS.find((g) => g.tabs.includes(id))!;
