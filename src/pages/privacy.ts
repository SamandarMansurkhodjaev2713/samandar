/** Что сайт знает о госте: счётчики, форма, память браузера. Меняется вместе с src/ui/count.ts. */
import { cta, plain, say, telegram, top } from './html.ts';
import { crumbs } from './schema.ts';
import type { Ctx, Page } from './types.ts';

export const page = (c: Ctx): Page => {
  const t = say(c),
    name = c.lang === 'ru' ? 'Данные' : 'Privacy';
  return {
    path: '/privacy/',
    title: plain(c)({ ru: 'Что этот сайт о вас знает | Самандар', en: 'What this site knows about you | Samandar' }),
    description: plain(c)({
      ru: 'Какие счётчики могут стоять на сайте, что они видят, что хранит ваш браузер и как всё это выключить одной кнопкой.',
      en: 'Which visit counters this site may use, what they see, what your browser keeps and the one button that turns it all off.',
    }),
    scene: 'server',
    jsonld: [crumbs(c, [name, '/privacy/'])],
    body: `${top(c, {
      shot: 'server',
      h: { ru: 'Что сайт о вас знает', en: 'What this site knows about you' },
      p: { ru: 'Почти ничего. Ниже весь список.', en: 'Next to nothing. Here’s the whole list.' },
      row: `<a class="go" href="#list">${t({ ru: 'К списку', en: 'To the list' })}</a>`,
    })}
<section class="card" id="list">
<h2>${t({ ru: 'Весь список', en: 'The whole list' })}</h2>
<dl>
<div><dt>${t({ ru: 'Счётчики', en: 'Counters' })}</dt><dd>${t({
      ru: 'Если вы разрешили, Яндекс Метрика и Google Analytics записывают, какие страницы вы открыли, что нажали, где остановились, а ещё страну и тип устройства. Они ставят свои cookie. Cloudflare считает визиты без cookie.',
      en: 'If you said yes, Yandex Metrica and Google Analytics record which pages you opened, what you pressed and where you paused, plus your country and type of device. They set their own cookies. Cloudflare counts visits without cookies.',
    })}</dd></div>
<div><dt>${t({ ru: 'Формы', en: 'Forms' })}</dt><dd>${t({
      ru: 'Они ничего не отправляют. Всё, что вы печатаете, остаётся у вас на экране, и счётчик этого не записывает.',
      en: 'They don’t send anything. What you type stays on your screen, and the counters don’t record it.',
    })}</dd></div>
<div><dt>${t({ ru: 'Память браузера', en: 'Browser memory' })}</dt><dd>${t({
      ru: 'Имя, которое вы поставили на крышу, отметка о просмотренном вступлении и ваш ответ про счётчики. Это лежит на вашем устройстве.',
      en: 'The name you put on the roof, a note that you’ve seen the intro and your answer about counters. It all sits on your own device.',
    })}</dd></div>
<div><dt>${t({ ru: 'Хостинг', en: 'Hosting' })}</dt><dd>${t({
      ru: 'Сайт лежит на GitHub Pages. GitHub, как любой хостинг, видит адреса, с которых к нему приходят.',
      en: 'The site lives on GitHub Pages. Like any host, GitHub sees the addresses that visit it.',
    })}</dd></div>
</dl>
<p class="row choice" data-count-row hidden><button class="ghost" type="button" data-count="yes">${t({ ru: 'Можно считать', en: 'You may count me' })}</button><button class="ghost" type="button" data-count="no">${t({ ru: 'Не считайте', en: 'Don’t count me' })}</button></p>
</section>
<section class="end" data-shot="yours">
<h2>${t({ ru: 'Остались вопросы?', en: 'Still curious?' })}</h2>
<p>${t({ ru: 'Спросите прямо, отвечу.', en: 'Ask me straight, I’ll answer.' })}</p>
<p class="row">${cta(c, 'big')}${telegram(c)}</p>
</section>`,
  };
};
