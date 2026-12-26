/** Все работы: автомат, четыре полки и одна пустая ячейка. */
import { EMPTY_NO, works, type Shelf, type Work } from '../content/works.ts';
import type { Text } from '../content/text.ts';
import { cta, end, esc, own32, pad, plain, raw, say, telegram, top } from './html.ts';
import { crumbs, list } from './schema.ts';
import type { Ctx, Page } from './types.ts';

const SHELVES: readonly { id: Shelf; h: Text; p: Text }[] = [
  { id: 'open', h: { ru: 'Откройте прямо сейчас', en: 'Open these right now' }, p: { ru: 'Живые страницы. Нажали, и вы внутри.', en: 'Live pages. One click and you’re in.' } },
  { id: 'code', h: { ru: 'Загляните внутрь', en: 'Look inside' }, p: { ru: 'Прототипы, код которых лежит на GitHub.', en: 'Prototypes with their code on GitHub.' } },
  {
    id: 'closed',
    h: { ru: 'За закрытой дверью', en: 'Behind a closed door' },
    p: { ru: 'Эти системы принадлежат компаниям. Показываю, как они устроены, без чужих данных.', en: 'These belong to companies. I show how they’re built and leave out other people’s data.' },
  },
  { id: 'making', h: { ru: 'Ещё на верстаке', en: 'Still on the bench' }, p: { ru: 'На каждой странице написано, что уже готово, а чего пока нет.', en: 'Each page says what’s ready and what isn’t yet.' } },
];

const row = (c: Ctx, w: Work) =>
  `<li class="rise" data-room="${w.room.id}"><a href="${c.url(`/works/${w.slug}/`)}" data-code="${w.no}" data-shot="${w.room.id}"><b class="no">${w.no}</b> <span class="nm">${esc(w.name)}</span> <span class="hk">${say(c)(w.hook)}</span></a> <span class="st">${say(c)(w.state.text)}</span></li>`;

export const page = (c: Ctx): Page => {
  const t = say(c),
    title: Text = { ru: 'Работы', en: 'Work' };
  const shelves = SHELVES.map(
    (s) => `<section class="shelf" id="${s.id}">
<h2>${t(s.h)}</h2><p>${t(s.p)}</p>
<ul class="codes">
${works
  .filter((w) => w.state.shelf === s.id)
  .map((w) => row(c, w))
  .join('\n')}
</ul>
</section>`,
  );
  return {
    path: '/works/',
    title: plain(c)({ ru: 'Работы: 15 продуктов в одном автомате | Самандар', en: 'Work: 15 products in one machine | Samandar' }),
    description: plain(c)({
      ru: 'Пятнадцать продуктов Самандара: 3D для стоматологов, система агентства, помощник по законам, камера, мессенджер. Часть можно открыть сразу.',
      en: 'Fifteen products by Samandar: 3D for dentists, an agency system, a guide to the law, a camera, a messenger. Some you can open right away.',
    }),
    scene: 'machine',
    jsonld: [list(c, title[c.lang], works), crumbs(c, [title[c.lang], '/works/'])],
    body: `${top(c, {
      shot: 'machine',
      h: { ru: 'Пятнадцать работ и одна пустая ячейка', en: 'Fifteen projects and one empty cell' },
      p: { ru: 'Наберите номер или нажмите на коробку. Внутри каждой лежит комната проекта.', en: 'Key in a number or pick a box. Each one has the project’s room inside.' },
      row: `${cta(c)}${telegram(c)}`,
      more: `<div class="vend">${pad(c)}</div>`,
    })}
<div class="pick" data-shot="pick" data-name="${raw(c)({ ru: 'Список', en: 'List' })}">
${shelves.join('\n')}
</div>
<section class="cell" data-shot="machine" data-near data-code="${EMPTY_NO}">
<p class="no">${EMPTY_NO}</p>
<h2>${t({ ru: 'Здесь будет ваш', en: 'Yours goes here' })}</h2>
<p>${t({
      ru: 'В автомате шестнадцать мест, занято пятнадцать. Впишите название: посмотрим, как оно стоит на полке.',
      en: 'The machine holds sixteen boxes and fifteen are taken. Type a name and see how it looks on the shelf.',
    })}</p>
${own32(c)}
</section>
${end(c, { ru: 'Что поставим в неё?', en: 'What shall we put in it?' }, { ru: 'Хватит одной фразы о том, что вам сейчас мешает.', en: 'One sentence about what’s in your way is enough.' }, true)}`,
  };
};
