// 把郡治、县城关隘、边地部族合成一张“地点”表：地图上每个可占领的格子都是一个地点。
import { COUNTIES } from './world';
import { NEAR_LANDS } from './lands';
import { REGIONS } from './abroad/nations';
import { ZHOU_SPHERE, type Sphere } from './abroad/kit';
import { JUN_FIX, NEW_JUN, TRIBES, XIAN } from './xian';

export type SiteKind = 'seat' | 'xian' | 'pass' | 'fort' | 'tribe';
export interface Site {
  id: string; name: string; jun: string; junName: string; zhou: string; owner: string;
  lon: number; lat: number; pop: number; seat: string; kind: SiteKind; note?: string;
  local?: string; // 当地人的叫法（玩海外之国时用）
}

const juns = [...COUNTIES, ...NEW_JUN].map(([id, name, zhou, owner, lon, lat, pop, seat, note]) => {
  const fx = JUN_FIX[id];
  return { id, name, zhou, owner, lon: fx?.lon ?? lon, lat: fx?.lat ?? lat, pop, seat: fx?.seat ?? seat, note: fx?.note ?? note };
});
const junById = new Map(juns.map((j) => [j.id, j]));

// 县城人口从郡里分出去（关隘、营垒另算），郡治至少留 1
const taken = new Map<string, number>();
for (const x of XIAN) if (x[6] === 'xian') taken.set(x[2], (taken.get(x[2]) ?? 0) + x[5]);

export const SITES: Site[] = [
  ...juns.map((j): Site => ({
    id: j.id, name: j.name, jun: j.id, junName: j.name, zhou: j.zhou, owner: j.owner, lon: j.lon, lat: j.lat,
    pop: Math.max(1, j.pop - (taken.get(j.id) ?? 0)), seat: j.seat, kind: 'seat', note: j.note,
  })),
  ...XIAN.map(([id, name, jun, lon, lat, pop, kind, owner, note]): Site => {
    const j = junById.get(jun);
    if (!j) throw new Error('县城所属的郡不存在：' + id);
    return { id, name, jun, junName: j.name, zhou: j.zhou, owner: owner ?? j.owner, lon, lat, pop, seat: name, kind, note };
  }),
  ...[...TRIBES, ...NEAR_LANDS].map(([id, name, lon, lat, pop, note, zhou]): Site => ({
    id, name, jun: id, junName: name, zhou: zhou ?? '塞外', owner: 'none', lon, lat, pop, seat: name, kind: 'tribe', note,
  })),
  // 海外诸国：每省第一处是省治，其余是省内的城；没有城郭的部落各是一处
  ...REGIONS.flatMap((r) => r.provs).flatMap((p) => p.rows.map(([id, name, local, lon, lat, pop, note], i): Site => ({
    id, name, local: local || undefined, lon, lat, pop, seat: name, note, owner: 'none', zhou: p.zhou,
    jun: p.tribal ? id : p.rows[0][0], junName: p.tribal ? name : p.name, kind: p.tribal ? 'tribe' : i ? 'xian' : 'seat',
  }))),
];

/** 海外之地：不算汉地的郡县 */
export const ABROAD = new Set(REGIONS.flatMap((r) => r.provs).flatMap((p) => p.rows.map((x) => x[0])));
/** 远方外国的城邑：汉地的兵马到了那里水土不服（西域南北道离得近，不算） */
export const FAR_SITE = new Set(REGIONS.flatMap((r) => r.provs).filter((p) => p.zhou !== '西域').flatMap((p) => p.rows.map((x) => x[0])));
export const SITE_BY_ID = new Map(SITES.map((s) => [s.id, s]));
/** 一处地方属于哪一片天下（没写的是汉地） */
export const SITE_SPHERE: Record<string, Sphere> = Object.fromEntries(SITES.filter((s) => ABROAD.has(s.id)).map((s) => [s.id, ZHOU_SPHERE[s.zhou]]));
/** 每个郡下面的地点（郡治在前） */
export const JUN_SITES = new Map<string, string[]>();
for (const s of SITES) {
  const l = JUN_SITES.get(s.jun) ?? [];
  if (s.kind === 'seat' || s.kind === 'tribe') l.unshift(s.id); else l.push(s.id);
  JUN_SITES.set(s.jun, l);
}
