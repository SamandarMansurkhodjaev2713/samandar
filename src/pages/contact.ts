/** Написать: вывеска на крыше, настоящий Telegram и честная демонстрационная форма. */
import { form, links, services } from '../content/site.ts';
import type { Text } from '../content/text.ts';
import { out, plain, raw, say, telegram, top } from './html.ts';
import { crumbs } from './schema.ts';
import type { Ctx, Page } from './types.ts';

const SAMPLE: Text = {
  ru: 'Здравствуйте! У нас пекарня. Заказы приходят в три чата, и мы их теряем. Хочу, чтобы всё было в одном месте. С чего начать?',
  en: 'Hi! We run a bakery. Orders come in through three chats and we lose some of them. I want them all in one place. Where do we start?',
};

export const page = (c: Ctx): Page => {
  const t = say(c),
    r = raw(c),
    name = c.lang === 'ru' ? 'Написать' : 'Contact';
  const err = (id: string, x: Text) => `<p class="err" id="${id}" hidden>${t(x)}</p>`;
  return {
    path: '/contact/',
    title: plain(c)({ ru: 'Написать Самандару: сайт, приложение, система', en: 'Contact Samandar: website, app or system' }),
    description: plain(c)({
      ru: 'Напишите в Telegram, что мешает в вашем деле. Техническое задание не нужно. А название вашего дела можно сразу поставить на крышу.',
      en: 'Tell me on Telegram what gets in the way of your business. No spec needed. And you can put your own name on the roof while you’re here.',
    }),
    scene: 'yours',
    jsonld: [crumbs(c, [name, '/contact/'])],
    body: `${top(c, {
      shot: 'yours',
      h: { ru: 'Напишите как есть', en: 'Write it the way you’d say it' },
      p: {
        ru: 'Техническое задание не нужно, отвечаю сам. А если впишете в форму ниже название своего дела, кран поднимет его на крышу.',
        en: 'No spec needed, and I’m the one who answers. Type your business name into the form below and the crane will put it on the roof.',
      },
      row: `${telegram(c, 'cta')}<a class="go" href="#brief">${t({ ru: 'К форме', en: 'To the form' })}</a>`,
    })}
<section class="first" data-shot="yours" data-near>
<h2>${t({ ru: 'Первое сообщение может быть таким', en: 'Your first message can be this simple' })}</h2>
<blockquote class="sample"><p id="sample">${t(SAMPLE)}</p></blockquote>
<p>${t({ ru: 'Это выдуманный пример. В вашем пусть будет, кто вы и что неудобно. Остальное спрошу сам.', en: 'I made this one up. In yours, say who you are and what’s awkward. I’ll ask about the rest.' })}</p>
</section>
<section class="brief" id="brief" data-shot="yours" data-near>
<h2>${t({ ru: 'Не знаете, как начать?', en: 'Not sure how to start?' })}</h2>
<p class="honest">${t(form.honest)}</p>
<form method="dialog" data-form="brief" data-message="${r(form.message)}" novalidate>
<p class="field"><label for="f-name">${t(form.name)}</label><input id="f-name" name="name" type="text" maxlength="40" autocomplete="organization" placeholder="${r(form.namePlace)}" aria-describedby="e-name" required></p>
${err('e-name', form.noName)}
<p class="field"><label for="f-kind">${t(form.kind)}</label><select id="f-kind" name="kind"><option>${t(form.kindUnsure)}</option>${services.map((s) => `<option>${t(s.name)}</option>`).join('')}</select></p>
<p class="field"><label for="f-pain">${t(form.pain)}</label><textarea id="f-pain" name="pain" rows="4" maxlength="600" placeholder="${r(form.painPlace)}" aria-describedby="e-pain" required></textarea></p>
${err('e-pain', form.noPain)}
<p class="row"><button class="cta" type="submit"><i>${t(form.submit)}</i></button></p>
</form>
<div class="ready" role="status" hidden>
<p>${t(form.ready)}</p>
<pre class="msg" tabindex="0"></pre>
<p class="row"><button class="cta" type="button" data-copy data-done="${r(form.copied)}" data-fail="${r(form.copyFail)}"><i>${t(form.copy)}</i></button>${telegram(c)}</p>
</div>
</section>
<section class="else">
<h2>${t({ ru: 'Хотите сначала присмотреться?', en: 'Rather look first?' })}</h2>
<ul>
<li>${out(c, links.github, { ru: 'GitHub, открытый код', en: 'GitHub, for the open code' })}</li>
<li>${out(c, links.linkedin, { ru: 'LinkedIn, если вы нанимаете', en: 'LinkedIn, if you’re hiring' })}</li>
<li><a class="go" href="${c.url('/questions/')}">${t({ ru: 'Вопросы о цене и сроках', en: 'Questions about price and time' })}</a></li>
</ul>
</section>`,
  };
};
