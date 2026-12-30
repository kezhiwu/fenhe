// i18n-en.cjs 的类型（测试里引用）
interface Str { id: string; zh: string; at: string; args?: string[] }
declare const book: {
  ROOT: string; EN: string;
  files(dir?: string): string[];
  read(): { ids: Map<string, string>; hand: [string, string][]; bad: string[]; dup: string[] };
  strings(): Str[];
  homeOf(s: Str): string;
};
export = book;
