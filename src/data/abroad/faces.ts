// 海外人物暂借的画像：正式立绘还没画好时，先用画风和装束相近的那几张。
// 同一国里不重样；哪天有了本人的立绘（文件名就是人物 id），就自动换成本人的。
const T = `
  jiushou gen_kor1 | postumus gen_rm3 | bhimavarman gen_zhu2 | jiuyi gen_dong1`;
export const LENT_FACE: Record<string, string> = Object.fromEntries(T.split(/[|\n]/).map((x) => x.trim()).filter(Boolean).map((x) => x.split(/\s+/) as [string, string]));
