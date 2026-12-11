// 随想数据源：首页轮播与随想页共享这里的记录，新增句子时填写真实来源及日期（若已知）。
import { SITE } from './site';

export interface Word {
  text: string;
  translation?: string;
  source?: string;
  date?: string; // YYYY-MM-DD；原始日期未知时留空。
}

// 在此添加个人随想或已核实的引语，不虚构署名和日期。
export const WORDS: readonly Word[] = [
  { text: SITE.themeMotto, source: '本站主题签名' },
  { text: SITE.taglineZh, translation: SITE.tagline, source: '原站签名' },
];
