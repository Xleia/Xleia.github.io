import { SITE } from './site';

export interface Word {
  text: string;
  translation?: string;
  source?: string;
  date?: string; // YYYY-MM-DD; leave unset if the original date is unknown.
}

// Add personal notes or verified quotations here. Do not invent attribution or dates.
export const WORDS: readonly Word[] = [
  { text: SITE.themeMotto, source: '本站主题签名' },
  { text: SITE.taglineZh, translation: SITE.tagline, source: '原站签名' },
];
