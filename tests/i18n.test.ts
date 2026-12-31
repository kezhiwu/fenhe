// 英文界面：译文表覆盖全部源码字面量，常见拼接句能整句译出
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { NATIONS } from '../src/data/abroad/nations';
import { TRIBE_CHARS } from '../src/data/tribes';
import { knowNames, trForce } from '../src/i18n/tr';
import { openBio } from '../src/engine/tales/abroad';
import book from '../scripts/i18n-en.cjs';
import { learnNames } from '../src/i18n/learn';

const CJK = /[㐀-鿿]/;
const strings = book.strings(), { ids, bad, dup } = book.read();

describe('i18n 英文', () => {
  it('源码里每一条不带插值的中文都有译文', () => {
    // 译文里标 @skip 的是不上界面的字（数字表、程序画像的外貌词、随机人名用字）
    const none = strings.filter((s) => ids.get(s.id) !== '@skip' && !/\{\d+\}/.test(s.zh) && CJK.test(trForce(s.zh.replace(/\{[王都]\}/g, '曹操'))));
    expect(none.map((s) => s.zh).slice(0, 10)).toEqual([]);
  });
  it('译文放在和源码对应的文件里，旁边的中文就是原文，没有作废的、写坏的、两处不一样的', () => {
    const live = new Map(strings.map((s) => [s.id, s])), off: string[] = [];
    for (const f of book.files()) for (const ln of readFileSync(f, 'utf8').split('\n')) {
      const at = f.split('i18n/en/')[1], [id, , zh] = ln.split('\t');
      if (!/^[0-9a-f]{8}$/.test(id)) continue;
      const s = live.get(id);
      if (!s || book.homeOf(s) !== at || s.zh.replace(/\n/g, '\\n') !== zh) off.push(`${at} ${ln.slice(0, 60)}`);
    }
    expect(off.slice(0, 5), '跑一遍 node scripts/i18n-sort.cjs').toEqual([]);
    expect([...bad, ...dup]).toEqual([]);
  });
  it('年号、季节、势力名', () => {
    expect(trForce('建安五年')).toBe("Jian'an 5");
    expect(trForce('建安六年秋')).toBe("Jian'an 6, Autumn");
    expect(trForce('曹操军')).toBe("Cao Cao's Host");
  });
  it('拼起来的界面文字', () => {
    for (const s of ['袁绍军（存粮 5,618,000） · Odds 7 in 10', '张绣（董卓军，忠诚 40）', '郡治 · 司隶 · 治洛阳 · 治所', '3程 · 马腾军，彼得 32,000', '大义 30（无天子诏命，另需 10）（现 12）', '袁绍军攻下高唐（原属曹操军）'])
      expect(trForce(s)).not.toMatch(CJK);
  });
  it('几条原文连成一段也能整段译出', () => {
    const r = trForce('朝廷下诏，凡因军功授官的地方长吏一律裁汰。督邮抵达本县，称病不见，意在索贿。张飞大怒，将督邮缚于县前马桩，折柳条鞭打。（据《三国志》，鞭杖督邮者为刘备本人；《三国演义》改作张飞。）');
    expect(r).not.toMatch(CJK);
    expect(r).toMatch(/Zhang Fei/);
  });
  it('海外各国开场白里的国主都有英文，且不是硬凑的', () => {
    knowNames(TRIBE_CHARS.map((c) => c[1]), NATIONS.map((n) => n.name));
    const bad: string[] = [];
    for (const n of NATIONS) for (const id of new Set(Object.values(n.start?.ruler ?? {}))) {
      const c = TRIBE_CHARS.find((x) => x[0] === id)!, bio = openBio(n.id, id, c.find((x, i) => i > 8 && typeof x === 'string' && x.length > 1 && CJK.test(x)) as string);
      const en = trForce(bio ? `${c[1]}，${bio}` : c[1]);
      if (CJK.test(en) || /King's|Sun$/.test(en)) bad.push(`${n.id} ${c[1]}，${bio} → ${en}`);
    }
    expect(bad).toEqual([]);
  });
  it('部族、外族的名字句中带 the，动词用复数', () => {
    expect(trForce('乌桓破获鲜卑细作')).toBe('The Wuhuan expose a spy ring of the Xianbei');
    expect(trForce('南匈奴与曹操军结盟')).toBe("The Southern Xiongnu and Cao Cao's Host form an alliance");
    expect(trForce('曹操军视南匈奴为宿敌')).toBe("Cao Cao's Host regards the Southern Xiongnu as a rival");
    expect(trForce('黑山军视袁绍军为宿敌')).toBe("The Black Mountain Army regards Yuan Shao's Host as a rival");
  });
  it('人名加动作、地名加营建、名字清单', () => {
    knowNames([], [], ['河南尹', '邺城']);
    expect(trForce('曹操病逝')).toBe('Cao Cao dies of illness');
    expect(trForce('本月河南尹矿冶落成')).toBe('Built this month: Henan mines and forges');
    expect(() => trForce('河南尹矿冶\n又一行没有译文的字')).not.toThrow();
    expect(trForce('河南尹矿冶二级')).toBe('Henan mines and forges (level 2)');
    expect(trForce('✗ 230 年之后方可提出')).toMatch(/^✗ /);
    expect(trForce('女王国、伊都国、投马国')).toBe("the Queen's Country, Ito and Toma");
  });
  it('某家某人、分家的国名、只有姓的女子、一季一月的通报', () => {
    learnNames();
    const say: [string, string][] = [
      ['袁绍军文丑向鄄城进兵，约六日可至', "Wen Chou of Yuan Shao's Host is marching on Juancheng, about 6 days away"],
      ['魏张辽向鄄城进兵，约六日可至', 'Zhang Liao of Wei is marching on Juancheng, about 6 days away'],
      ['小亚细亚大秦', 'Daqin of Asia Minor'], ['东大秦', 'Eastern Daqin'],
      ['曹操娶马氏为妻', 'Cao Cao marries Lady Ma'], ['自马氏归于袁谭', 'leaves the Ma family for the house of Yuan Tan'],
      ['孙权娶颍川钟氏为妻', 'Sun Quan marries Lady Zhong of Yingchuan'],
      ['曹操军南征收兵：攻取三城。', "Cao Cao's Host ends the southern campaign. 3 cities were taken."],
      ['本月落成七处：迦湿弥罗粮仓、呾叉始罗军屯等', '7 works finished this month: Kashmir granary, Taxila military farm and others'],
      ['士族拥戴', 'Scholar-Gentry devoted'], ['司马懿前来任职', 'Sima Yi comes to serve'],
    ];
    for (const [zh, en] of say) expect(trForce(zh)).toBe(en);
  });
  it('史事里的整句：谁做的事归谁，不粘连，不把动词当名词', () => {
    learnNames();
    const say: [string, string][] = [
      ['孔融病逝，年55', 'Kong Rong dies of illness, aged 55'], ['孙策病逝，孙权继位', 'Sun Ce dies of illness; Sun Quan succeeds'],
      ['孙策去世，孙权由众人推举继位', 'Sun Ce dies; the officers choose Sun Quan as successor'], ['军师鲁肃', 'Strategist Lu Su'],
      ['孙权军西讨', "Sun Quan's Host Marches West"], ['曹操军北伐收兵', "Cao Cao's Host Ends the Northern Campaign"],
      ['刘璋军应盟约，对曹操军参战', "Liu Zhang's Host honors its alliance and joins the war against Cao Cao's Host"],
      ['刘璋军依包围网之约，对曹操军参战', "Liu Zhang's Host honors the coalition and joins the war against Cao Cao's Host"],
      ['孙权娶南阳阴氏阴兰为妻', 'Sun Quan marries Yin Lan of Nanyang'],
      ['大宛王动用多年积蓄，发大军东征乌孙，分兵自疏勒进发。此次出征规模远超以往。', 'The King of Dayuan has drawn on years of savings to launch an eastern campaign against the Wusun, advancing from Kashgar. It is far larger than any earlier campaign.'],
    ];
    for (const [zh, en] of say) expect(trForce(zh)).toBe(en);
  });
  it('部落名在句子里带 the，单用不带；好感写成 with 某家', () => {
    learnNames();
    const say: [string, string][] = [
      ['乌桓', 'Wuhuan'], ['魏向山越宣战（援助盟友）', 'Wei declares war on the Shanyue (Aiding an ally)'], ['曹操军攻下上谷（原属鲜卑）', "Cao Cao's Host took Shanggu (formerly of the Xianbei)"],
      ['袁尚军好感 +5', "Favor +5 with Yuan Shang's Host"], ['南匈奴好感 −10', 'Favor −10 with the Southern Xiongnu'], ['外交好感 +15', 'Diplomatic favor +15'],
    ];
    for (const [zh, en] of say) expect(trForce(zh)).toBe(en);
  });
});
