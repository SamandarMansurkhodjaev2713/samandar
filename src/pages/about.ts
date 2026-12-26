/** Обо мне: пластинка. Сторона А про работу, сторона Б про то, что люблю, и справка для тех, кто нанимает. */
import { about, links, record } from '../content/site.ts';
import type { Text } from '../content/text.ts';
import { cta, end, out, plain, raw, say, telegram, top } from './html.ts';
import { crumbs, person } from './schema.ts';
import type { Ctx, Page } from './types.ts';

interface Track {
  h: Text;
  p: Text;
  /** своя работа или внешняя страница */
  slug?: string;
  href?: string;
  go: Text;
}

const SIDE_A: readonly Track[] = [
  {
    h: { ru: 'Пишу, чего продукт не умеет', en: 'I write down what a product can’t do' },
    p: {
      ru: 'На странице SmartWash так и сказано: автоматический учёт пока выключен. Вам я скажу о слабом месте так же прямо.',
      en: 'The SmartWash page says it outright: automatic counting is still off. You’ll hear about weak spots from me just as plainly.',
    },
    slug: 'smartwash',
    go: { ru: 'Страница SmartWash', en: 'The SmartWash page' },
  },
  {
    h: { ru: 'Сначала думаю о плохом дне', en: 'I plan for the bad day first' },
    p: { ru: 'Пропала связь, закрыли приложение, отправили дважды. Сообщение в ChAT всё это переживает.', en: 'The signal drops, the app gets closed, someone taps send twice. A message in ChAT survives all of it.' },
    slug: 'chat',
    go: { ru: 'Как устроен ChAT', en: 'How ChAT works' },
  },
  {
    h: { ru: 'У меня есть и своё дело', en: 'I run something of my own too' },
    p: { ru: 'Softly я придумал сам и сам за него отвечаю. Поэтому понимаю, почему вы переживаете за своё.', en: 'Softly was my idea and it’s on me if it fails. So I know why you worry about yours.' },
    slug: 'softly',
    go: { ru: 'История Softly', en: 'The Softly page' },
  },
];

const SIDE_B: readonly Track[] = [
  { h: { ru: 'Камеры', en: 'Cameras' }, p: { ru: 'Сделал свою, с плёнками и ручным режимом.', en: 'I built my own, with film looks and a manual mode.' }, slug: 'super-lofi-cam', go: { ru: 'Super LoFi Cam', en: 'Super LoFi Cam' } },
  {
    h: { ru: 'Звук', en: 'Sound' },
    p: { ru: 'Собрал синтезатор, на котором играют прямо в браузере. Бренд выдуманный, ноты настоящие.', en: 'I built a synth you play right in the browser. The brand is made up, the notes are real.' },
    href: 'https://samandarmansurkhodjaev2713.github.io/detune/',
    go: { ru: 'Detune', en: 'Detune' },
  },
  { h: { ru: 'Игры', en: 'Games' }, p: { ru: 'Поэтому урок программирования однажды оказался внутри шлема.', en: 'Which is how a coding lesson ended up inside a headset.' }, slug: 'itpu-vr', go: { ru: 'ITPU VR', en: 'ITPU VR' } },
];

export const page = (c: Ctx): Page => {
  const t = say(c),
    name = c.lang === 'ru' ? 'Обо мне' : 'About';
  const link = (x: Track) => (x.href ? out(c, x.href, x.go) : `<a class="go" href="${c.url(`/works/${x.slug}/`)}">${t(x.go)}</a>`);
  // строка это дорожка: дочитали или нажали на круг, и игла едет туда
  const track = (from: number) => (x: Track, i: number) =>
    `<li class="rise" data-track="${from + i}"><button class="put" type="button" aria-pressed="false" aria-label="${raw(c)(record.put)}: ${raw(c)(x.h)}"><i></i></button><h3>${t(x.h)}</h3><p>${t(x.p)}</p><p class="row">${link(x)}</p></li>`;
  return {
    path: '/about/',
    title: plain(c)({ ru: 'Самандар, продуктовый инженер из Ташкента', en: 'Samandar, a product engineer in Tashkent' }),
    description: plain(c)({
      ru: 'Кто делает эти продукты: чем занимается Самандар, где работал, на чём пишет и что любит. Есть короткая справка для тех, кто нанимает.',
      en: 'The person behind the products: what Samandar does, where he has worked, what he writes in and what he loves. With a summary for recruiters.',
    }),
    scene: 'about',
    jsonld: [person(c), crumbs(c, [name, '/about/'])],
    body: `${top(c, {
      shot: 'about',
      h: { ru: 'Я Самандар. Делаю продукт от первой фразы до запуска', en: 'I’m Samandar. I take a product from first sentence to launch' },
      p: { ru: 'Люблю кино, камеры и музыку. Поэтому в моих работах есть свет и ритм.', en: 'I love film, cameras and music. That’s where the light and rhythm in my work come from.' },
      row: `${cta(c)}<a class="go" href="#card">${t({ ru: 'Если вы нанимаете', en: 'If you’re hiring' })}</a>`,
      more: `<p class="act spin">${t(record.spin)}</p>`,
    })}
<section class="side a" data-shot="about" data-near="1">
<h2><b class="ab">${t({ ru: 'Сторона А', en: 'Side A' })}</b> ${t({ ru: 'Как я работаю', en: 'How I work' })}</h2>
<ol class="tracks">
${SIDE_A.map(track(0)).join('\n')}
</ol>
</section>
<section class="side b" data-shot="about" data-near="2">
<h2><b class="ab">${t({ ru: 'Сторона Б', en: 'Side B' })}</b> ${t({ ru: 'Что я люблю', en: 'What I love' })}</h2>
<ol class="tracks small">
${SIDE_B.map(track(3)).join('\n')}
</ol>
</section>
<section class="card" id="card">
<h2>${t({ ru: 'Коротко, если спешите', en: 'The short version' })}</h2>
<dl>
${about.card.map((x) => `<div><dt>${t(x.h)}</dt><dd>${t(x.p)}</dd></div>`).join('\n')}
</dl>
<p class="row">${out(c, links.github, { ru: 'GitHub', en: 'GitHub' })}${out(c, links.linkedin, { ru: 'LinkedIn', en: 'LinkedIn' })}${telegram(c)}</p>
</section>
${end(c, { ru: 'Теперь ваша очередь рассказывать', en: 'Your turn to talk' }, { ru: 'Чем вы занимаетесь и что в этом хочется исправить?', en: 'What do you do, and what would you fix about it?' })}`,
  };
};
