/** Общие куски разметки для страниц. Стилей здесь нет, классы описаны в docs/COPY.md. */
import type { Lang, Text } from '../content/text.ts';
import { automat, ctaNote, links, ui } from '../content/site.ts';
import type { Ctx, Scene } from './types.ts';

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ESC[ch] ?? ch);

/** Короткие слова не остаются в конце строки, число не отрывается от слова. */
const SMALL = /(?<=^|[\s(«])(в|во|и|а|но|с|со|к|ко|о|об|у|на|не|ни|по|за|из|от|до|для|без|под|при|что|как|это)\s+(?=\S)/giu;
export const glue = (s: string, lang: Lang) => (lang === 'ru' ? s.replace(SMALL, '$1\u00a0') : s).replace(/(?<=\S)-(?=\p{L})/gu, '-\u2060').replace(/(\d)\s+(?=\p{L})/gu, '$1\u00a0');

/** Печатает текст на языке страницы. */
export const say = (c: Ctx) => (x: Text) => esc(glue(x[c.lang], c.lang));
/** Чистая строка для title и description: их экранирует head.ts. */
export const plain = (c: Ctx) => (x: Text) => x[c.lang];
/** То же, что say, но для атрибутов: без неразрывных пробелов. */
export const raw = (c: Ctx) => (x: Text) => esc(x[c.lang]);

export const cta = (c: Ctx, cls = '') => `<a class="cta${cls ? ` ${cls}` : ''}" href="${c.url('/contact/')}"><i>${say(c)(ui.cta)}</i></a>`;

/** Ссылка наружу: новая вкладка, и скринридер об этом скажет. */
export const out = (c: Ctx, href: string, label: Text, cls = 'go') => `<a class="${cls} out" href="${esc(href)}" target="_blank" rel="noopener">${say(c)(label)}<span class="sr">, ${raw(c)(ui.newTab)}</span></a>`;

export const telegram = (c: Ctx, cls = 'go') => out(c, links.telegram, ui.telegram, cls);

interface Top {
  shot: Scene;
  /** название работы перед заголовком */
  name?: string;
  h: Text;
  p: Text;
  /** ряд под фразой: призыв и вторая ссылка */
  row: string;
  back?: string;
  /** что-то ещё на первом экране, например клавиши автомата */
  more?: string;
}

export const top = (c: Ctx, o: Top) => {
  const t = say(c),
    h = o.name ? `<span class="nm">${esc(o.name)}</span> <span class="hk">${t(o.h)}</span>` : t(o.h);
  return `<header class="top" data-shot="${o.shot}"><div class="tx">
${o.back ?? ''}<h1>${h}</h1>
<p>${t(o.p)}</p>
<p class="row">${o.row}</p>${o.more ?? ''}
</div></header>`;
};

/** Последний экран страницы: зачем это вам и один призыв. */
export const end = (c: Ctx, h: Text, p: Text, note = false) => `<section class="end" data-shot="yours">
<h2>${say(c)(h)}</h2>
<p>${say(c)(p)}</p>
<p class="row">${cta(c, 'big')}${telegram(c)}</p>${note ? `\n<p class="aside">${say(c)(ctaNote)}</p>` : ''}
</section>`;

/** Название для пустой ячейки 32: буквы сразу появляются на белой коробке в автомате. */
export const own32 = (c: Ctx, hidden = false) =>
  `<form class="own32" data-go="${c.url('/contact/')}"${hidden ? ' hidden' : ''}><label><span>${say(c)(automat.own)}</span><input name="name" type="text" maxlength="24" autocomplete="off" enterkeyhint="done" placeholder="${raw(c)(automat.ownPlace)}"></label><button type="submit"><i>${say(c)(automat.ownGive)}</i></button></form>`;

/** Клавиши автомата. Разметка та же, что на главной, поэтому скрипт один. */
export const pad = (c: Ctx) => {
  const r = raw(c),
    keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'x', '0', 'ok'];
  const key = (k: string) => {
    if (k === 'x') return `<button type="button" data-key="x" aria-label="${r(automat.clear)}">×</button>`;
    if (k === 'ok') return `<button type="button" data-key="ok" aria-label="${r(automat.ok)}">✓</button>`;
    return `<button type="button" data-key="${k}">${k}</button>`;
  };
  return `<div class="pad" role="group" aria-label="${r(automat.title)}" data-falls="${r(automat.falls)}" data-empty="${r(automat.empty)}" data-wrong="${r(automat.wrong)}" data-half="${r(automat.half)}"><output aria-live="polite">--</output><p class="help">${say(c)(automat.help)}</p><div class="keys">${keys.map(key).join('')}<button type="button" class="any" data-key="any">${say(c)(automat.any)}</button></div></div>${own32(c, true)}`;
};
