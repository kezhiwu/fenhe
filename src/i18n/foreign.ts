// 海外常用人名的英文：顺序和 data/cultures.ts 里的 men、sur 一一对应。
// 中文里连写的两截（罗摩跋摩）和用间隔号隔开的（马尔库斯·科尔内利），英文各按当地的习惯拼。
import { CULTS } from '../data/cultures';
import type { CultId } from '../data/abroad/kit';

const N: Partial<Record<CultId, [men: string, sur: string, join: string]>> = {
  rome: ['Marcus Lucius Gaius Titus Publius Quintus Aulus Sextus Gnaeus Decimus Tiberius Servius', 'Cornelius Valerius Aemilius Claudius Flavius Junius Cassius Annius Pomponius Servilius Licinius Manlius', ' '],
  pers: ['Arda Mihrdat Faraz Shapur Bahram Hormizd Zamasp Tus Rostam Barz Sasan Godarz', 'Suren Karen Mihran Ispahan Varaz Zik Sukhra', ' '],
  kush: ['Kujula Vima Kanishka Huvishka Vasudeva Vasishka Miro Kusha Takshu Shaka Wema Vada', 'Xiumi Shuangmi Kushan Xidun Gaofu Shaka', ' of '],
  ind: ['Deva Brahma Indra Surya Vishnu Rama Rudra Chandra Arjuna Bhima Nara Gotama', 'varman gupta datta sena mitra putra naga', ''],
  tam: ['Ilan Kunra Nedun Cheran Kari Kannan Vel Agan Pari Kovan Viran Udiyan', 'cheliyan valavan adan cheral maran ko', ' '],
  kor: ['Haeru Biryu Onjo Daru Giru Gaeru Goljeong Gudo Ieum Semun Riieum Naeeum Bulsu Jingwa', 'Hae Jin Seok Pak Kim Guk Sa Yan Baek Mok', ' '],
  ger: ['Maro Wod Hild Ala Wid Gund Hrod Had Sig Ath Erman Frid', 'ric mund gast mar wald bert', ''],
};

let map: Map<string, string> | null = null;
function build(): Map<string, string> {
  const out = new Map<string, string>();
  for (const [id, row] of Object.entries(N) as [CultId, [string, string, string]][]) {
    const C = CULTS[id], men = C.men.split(' '), sur = C.sur.split(' '), M = row[0].split(' '), S = row[1].split(' ');
    men.forEach((a, i) => sur.forEach((b, j) => {
      if (id === 'kor') { out.set(b + a, `${S[j]} ${M[i]}`); return; }
      const s = row[2] === ' ' && id === 'tam' ? S[j].charAt(0).toUpperCase() + S[j].slice(1) : S[j];
      out.set(id === 'ind' || id === 'ger' || id === 'tam' ? a + b : `${a}·${b}`, M[i] + row[2] + s);
    }));
  }
  return out;
}
/** 生造出来的海外人名；不认得就返回 undefined */
export const foreignEn = (zh: string): string | undefined => (map ??= build()).get(zh);
