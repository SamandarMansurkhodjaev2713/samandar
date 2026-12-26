/** Текст сразу на двух языках. Английский пишется заново, а не переводится слово в слово. */
export type Lang = 'ru' | 'en';

export interface Text {
  ru: string;
  en: string;
}

export const LANGS: readonly Lang[] = ['ru', 'en'];
