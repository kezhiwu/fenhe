// 分出来的国家：海外大国内乱时裂成两半，新起的那一半没有写在开局表里，要当场登记国风、天下和志在必得之地。
import { TRAITS } from './abroad/traits';
import { TRIBE } from './tribes';

export interface House { of: string; name: string; native?: string; capital: string; sites: string[]; color: string }
/** 登记一个分出来的国家（读档时也要再登记一次） */
export function registerHouse(id: string, h: House) {
  const P = TRIBE[h.of];
  if (!P) return;
  TRIBE[id] = {
    ...P, id, of: P.of ?? P.id, name: h.name, native: h.native, capital: h.capital, sites: h.sites, color: h.color,
    want: [...new Set([...P.sites, ...(P.want ?? [])])], gain: undefined, start: undefined, vassal: undefined, foes: [P.id], note: `由${P.name}分出的支系`,
  };
  if (TRAITS[P.id]) TRAITS[id] = TRAITS[P.id];
}
/** 同一国的底色调深调浅，地图上分得出两家 */
export function tint(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16), f = (v: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))).toString(16).padStart(2, '0');
  return '#' + f(n >> 16) + f((n >> 8) & 255) + f(n & 255);
}
