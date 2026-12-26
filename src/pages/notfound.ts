/** 404. Сервер отдаёт один и тот же файл на любой неверный адрес, поэтому здесь есть строка и на втором языке. */
import { record } from '../content/site.ts';
import { work } from '../content/works.ts';
import { esc, plain, raw, say, top } from './html.ts';
import type { Ctx, Page } from './types.ts';

/** Куда может прыгнуть игла: три работы, которые открываются прямо сейчас. */
const JUMP = ['smilemax', 'super-lofi-cam', 'button-erp'] as const;

export const page = (c: Ctx): Page => {
  const t = say(c),
    ru = c.lang === 'ru';
  const track = (slug: string, i: number) => {
    const w = work(slug);
    return `<li data-track="${i}"><a href="${c.url(`/works/${slug}/`)}"><i></i><b>${esc(w.name)}</b> <span>${t(w.hook)}</span></a></li>`;
  };
  return {
    path: '/404.html',
    title: plain(c)({ ru: 'Пластинку заело | Самандар', en: 'The record is stuck | Samandar' }),
    description: plain(c)({ ru: 'Такой страницы нет. Остальные на месте: работы, услуги и вопросы.', en: 'There’s no such page. The others are still here: work, services and questions.' }),
    scene: 'about',
    hidden: true,
    jsonld: [],
    body: `${top(c, {
      shot: 'about',
      h: { ru: 'Пластинку заело', en: 'The record is stuck' },
      p: { ru: 'Такой страницы нет. Толкните пластинку, и игла перескочит.', en: 'There’s no such page. Push the record and the needle will jump.' },
      row: `<button class="cta" type="button" data-leap><i>${t(record.push)}</i></button><a class="go" href="${c.url('/')}">${t({ ru: 'На главную', en: 'Home' })}</a>`,
      more: `<ol class="jump" data-say="${raw(c)(record.hit)}">
${JUMP.map(track).join('\n')}
</ol>
<p class="other" lang="${ru ? 'en' : 'ru'}"><a href="${c.swap}">${ru ? 'This page is missing. English version of the site' : 'Такой страницы нет. Сайт на русском'}</a></p>`,
    }).replace('data-shot="about"', `data-shot="about" data-name="${ru ? 'Заело' : 'Stuck'}"`)}`,
  };
};
