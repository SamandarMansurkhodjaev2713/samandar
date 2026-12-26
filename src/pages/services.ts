/** Услуги: шесть жалоб, на которые у меня есть ответ, потом порядок работы и два главных вопроса. */
import { questions, services, steps, type Service } from '../content/site.ts';
import { work } from '../content/works.ts';
import { cta, end, esc, out, plain, raw, say, telegram, top } from './html.ts';
import { crumbs, offers } from './schema.ts';
import type { Ctx, Page } from './types.ts';

const proof = (c: Ctx, s: Service) => {
  const own = s.proof.map((slug) => {
    const w = work(slug);
    return `<li><a href="${c.url(`/works/${w.slug}/`)}" data-shot="${w.room.id}">${esc(w.name)}</a></li>`;
  });
  const more = (s.more ?? []).map((m) => `<li>${out(c, m.href, m.label, 'ext')}</li>`);
  return `<ul class="proof" aria-label="${raw(c)({ ru: 'Примеры', en: 'Examples' })}">${[...own, ...more].join('')}</ul>`;
};

const job = (c: Ctx, s: Service, i: number) => {
  const t = say(c),
    [a, b] = c.lang === 'ru' ? ['«', '»'] : ['“', '”'];
  return `<section class="job" id="${s.id}" data-shot="services" data-near="${i + 1}" data-still="${s.room}">
<p class="say">${a}${t(s.say)}${b}</p>
<h2>${t(s.name)}</h2>
<p>${t(s.how)}</p>
<ul class="get">${s.get.map((g) => `<li>${t(g)}</li>`).join('')}</ul>
${proof(c, s)}
</section>`;
};

export const page = (c: Ctx): Page => {
  const t = say(c),
    name = c.lang === 'ru' ? 'Услуги' : 'Services',
    ask = questions.filter((q) => q.group === 'money');
  return {
    path: '/services/',
    title: plain(c)({ ru: 'Услуги: сайт, приложение, система, бот | Самандар', en: 'Services: websites, apps, systems, bots | Samandar' }),
    description: plain(c)({
      ru: 'Сайты, веб-продукты, приложения, боты, ИИ-помощники и проверка качества. Расскажите, что мешает в работе, и узнайте, с чего начать.',
      en: 'Websites, web products, mobile apps, bots, AI assistants and testing. Say what gets in your way and find out where to start.',
    }),
    scene: 'crew',
    jsonld: [offers(c, name, services), crumbs(c, [name, '/services/'])],
    body: `${top(c, {
      shot: 'crew',
      h: { ru: 'Скажите, что мешает. Я уберу', en: 'Tell me what’s in the way. I’ll clear it' },
      p: { ru: 'Можно узнать себя в одной из шести фраз ниже. Можно просто описать проблему, а название услуги подберу я.', en: 'You may recognise yourself in one of the six lines below. Or just describe the problem and let me work out what to call it.' },
      row: `${cta(c)}${telegram(c)}`,
    })}
<div class="jobs">
${services.map((s, i) => job(c, s, i)).join('\n')}
</div>
<section class="way" data-shot="steps">
<h2>${t({ ru: 'Один толчок, пять меток', en: 'One push, five marks' })}</h2>
<p>${t({ ru: 'Толчок даёте вы. На каждой метке стою я.', en: 'You give the push. I stand on every mark.' })}</p>
<p class="row"><button class="go push" type="button" data-again="${raw(c)({ ru: 'Ещё раз', en: 'Again' })}">${t({ ru: 'Толкнуть шар', en: 'Push the ball' })}</button><span class="act">${t({ ru: 'Или оттяните красный шар', en: 'Or pull the red ball back' })}</span></p>
<ol class="marks">${steps.map((s) => `<li><b>${t(s.h)}</b><span>${t(s.p)}</span></li>`).join('')}</ol>
</section>
<section class="pre" data-shot="faq">
<h2>${t({ ru: 'Два вопроса, которые задают первыми', en: 'The two questions everyone asks first' })}</h2>
<dl>${ask.map((q) => `<div><dt>${t(q.q)}</dt><dd>${t(q.a)}</dd></div>`).join('')}</dl>
<p class="row"><a class="go" href="${c.url('/questions/')}">${t({ ru: 'Остальные вопросы', en: 'The other questions' })}</a></p>
</section>
${end(c, { ru: 'Не нашли свою фразу?', en: 'Didn’t find your line?' }, { ru: 'Напишите её сами, своими словами. С неё и начнём.', en: 'Write it yourself, in your own words. We’ll start from there.' }, true)}`,
  };
};
