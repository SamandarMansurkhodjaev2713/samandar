import type { Lang } from '../content/text.ts';
import type { SceneId } from '../world/film.ts';

export type { Lang };

/** Кадр, который камера держит на первом экране: сцена фильма или обложка работы. */
export type Scene = SceneId;

/** Всё, что странице надо знать о своём месте на сайте. Собирает scripts/pages.mjs. */
export interface Ctx {
  lang: Lang;
  /** адрес страницы того же языка: url('/works/') */
  url: (path: string) => string;
  /** файл из public, общий для обоих языков: file('/favicon.svg') */
  file: (path: string) => string;
  /** полный адрес для canonical, соцсетей и разметки */
  abs: (path: string, lang?: Lang) => string;
  /** эта же страница на другом языке */
  swap: string;
  /** полный адрес картинки для соцсетей, если она лежит в public/og */
  og?: string | undefined;
  /** когда менялся текст страницы, ГГГГ-ММ-ДД */
  date?: string | undefined;
}

export interface Page {
  path: string;
  title: string;
  description: string;
  /** содержимое <main> */
  body: string;
  jsonld: object[];
  scene: Scene;
  /** служебная страница, поиску не нужна */
  hidden?: boolean;
}
