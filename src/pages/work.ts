/** Страница одной работы. Порядок блоков и вид рассказа у каждой свои: works.ts, поля order и how.form. */
import { nextWork, works, type Block, type HowForm, type HowItem, type Work } from '../content/works.ts';
import type { Text } from '../content/text.ts';
import { ui } from '../content/site.ts';
import { cta, end, esc, out, raw, say, top } from './html.ts';
import { creative, crumbs } from './schema.ts';
import type { Ctx, Page } from './types.ts';

type Draw = (items: readonly HowItem[], t: (x: Text) => string, w: Work) => string;

const li = (items: readonly HowItem[], t: (x: Text) => string) => items.map((x) => `<li><h3>${t(x.h)}</h3><p>${t(x.p)}</p></li>`).join('\n');
const ordered: Draw = (items, t, w) => `<ol class="${w.how.form}">\n${li(items, t)}\n</ol>`;
const loose: Draw = (items, t, w) => `<ul class="${w.how.form}">\n${li(items, t)}\n</ul>`;
const marked: Draw = (items, t, w) => `<ol class="${w.how.form}">\n${items.map((x) => `<li><p class="k">${x.k ? t(x.k) : ''}</p><div><h3>${t(x.h)}</h3><p>${t(x.p)}</p></div></li>`).join('\n')}\n</ol>`;

const WAS: Text = { ru: 'Было', en: 'Before' },
  NOW: Text = { ru: 'Стало', en: 'After' },
  WHAT: Text = { ru: 'Что', en: 'What' };

const draw: Record<HowForm, Draw> = {
  roles: (items, t) => `<dl class="roles">\n${items.map((x) => `<div><dt>${t(x.h)}</dt><dd>${t(x.p)}</dd></div>`).join('\n')}\n</dl>`,
  strip: ordered,
  talk: marked,
  ask: (items, t, w) => `${w.how.before ? `<blockquote class="q"><p>${t(w.how.before)}</p></blockquote>\n` : ''}<ol class="ask">\n${li(items, t)}\n</ol>`,
  day: marked,
  fix: (items, t) =>
    `<table class="fix"><thead><tr><th scope="col">${t(WHAT)}</th><th scope="col">${t(WAS)}</th><th scope="col">${t(NOW)}</th></tr></thead><tbody>\n${items.map((x) => `<tr><th scope="row">${t(x.h)}</th><td>${x.k ? t(x.k) : ''}</td><td>${t(x.p)}</td></tr>`).join('\n')}\n</tbody></table>`,
  two: (items, t) => `<div class="two">\n${items.map((x) => `<section><h3>${t(x.h)}</h3><p>${t(x.p)}</p></section>`).join('\n')}\n</div>`,
  zoom: marked,
  desks: loose,
  quiet: (items, t) => `<div class="quiet">\n${items.map((x) => `<p><b>${t(x.h)}</b> ${t(x.p)}</p>`).join('\n')}\n</div>`,
  chain: ordered,
  steps: ordered,
  cams: ordered,
  ticket: ordered,
  vault: loose,
};

const blocks: Record<Block, (c: Ctx, w: Work) => string> = {
  what: (c, w) => `<section class="what"><p class="big">${say(c)(w.inside)}</p><p>${say(c)(w.who)}</p></section>`,
  how: (c, w) => {
    const t = say(c);
    return `<section class="how"><h2>${t(w.how.h)}</h2>\n${draw[w.how.form](w.how.items, t, w)}${w.how.after ? `\n<p class="after">${t(w.how.after)}</p>` : ''}</section>`;
  },
  mine: (c, w) => `<section class="mine" data-shot="${w.room.id}" data-near><h2>${say(c)({ ru: 'Моя часть', en: 'My part' })}</h2><p>${say(c)(w.mine)}</p></section>`,
  note: (c, w) => `<aside class="note"><p>${say(c)(w.note)}</p></aside>`,
  facts: (c, w) => {
    const t = say(c),
      away = [w.link, w.code].filter((x) => x !== undefined);
    return `<section class="facts"><h2 class="sr">${t({ ru: 'Коротко', en: 'In short' })}</h2><dl>
<div><dt>${t({ ru: 'Состояние', en: 'Status' })}</dt><dd>${t(w.state.text)}</dd></div>
<div><dt>${t({ ru: 'Сделано на', en: 'Built with' })}</dt><dd>${w.stack.map(esc).join(', ')}</dd></div>
${away.length ? `<div><dt>${t({ ru: 'Посмотреть', en: 'Have a look' })}</dt><dd>${away.map((l) => out(c, l.href, l.label)).join(' ')}</dd></div>\n` : ''}</dl></section>`;
  },
};

const next = (c: Ctx, w: Work) => {
  const n = nextWork(w),
    t = say(c);
  return `<nav class="next" aria-label="${raw(c)(ui.next)}"><a href="${c.url(`/works/${n.slug}/`)}" data-shot="${n.room.id}" data-code="${n.no}"><span class="k">${t(ui.next)}</span> <b class="nm">${esc(n.name)}</b> <span class="hk">${t(n.hook)}</span></a></nav>`;
};

const build =
  (w: Work) =>
  (c: Ctx): Page => ({
    path: `/works/${w.slug}/`,
    title: w.seo.title[c.lang],
    description: w.seo.description[c.lang],
    scene: w.room.id,
    jsonld: [creative(c, w), crumbs(c, [c.lang === 'ru' ? 'Работы' : 'Work', '/works/'], [w.name, `/works/${w.slug}/`])],
    body: `<article class="work form-${w.how.form}" data-code="${w.no}" data-color="${w.color}">
${top(c, {
  shot: w.room.id,
  name: w.name,
  h: w.hook,
  p: w.line,
  row: w.link ? `${out(c, w.link.href, w.link.label, 'cta')}<a class="go" href="${c.url('/contact/')}">${say(c)(ui.cta)}</a>` : cta(c),
  back: `<p class="back"><a href="${c.url('/works/')}">${say(c)(ui.allWorks)}</a></p>\n`,
})}
${w.order.map((b) => blocks[b](c, w)).join('\n')}
</article>
${end(c, w.yours.h, w.yours.p)}
${next(c, w)}`,
  });

export const pages = works.map(build);
