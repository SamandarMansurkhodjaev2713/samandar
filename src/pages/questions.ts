/** Вопросы: тёмная комната. Ответы лежат в HTML целиком и видны сразу, проявляет их только картинка. */
import { form, questionGroups, questions, type Question } from '../content/site.ts';
import { end, plain, raw, say, telegram, top } from './html.ts';
import { print, tools } from './lab.ts';
import { crumbs, faq } from './schema.ts';
import type { Ctx, Page } from './types.ts';

const ORDER: readonly Question['group'][] = ['money', 'work', 'me'];

export const page = (c: Ctx): Page => {
  const t = say(c),
    r = raw(c),
    name = c.lang === 'ru' ? 'Вопросы' : 'Questions';
  const one = (q: Question) => `<div class="print rise" id="${q.id}" ${print(c, q)}><dt>${t(q.q)}</dt><dd>${t(q.a)}</dd></div>`;
  return {
    path: '/questions/',
    title: plain(c)({ ru: 'Вопросы о цене, сроках и работе | Самандар', en: 'Questions about price, time and work | Samandar' }),
    description: plain(c)({
      ru: 'Сколько стоит, сколько ждать, можно ли прийти без технического задания и что будет после запуска. Самандар отвечает коротко и по делу.',
      en: 'What it costs, how long it takes, whether you need a spec and what happens after launch. Short answers from Samandar.',
    }),
    scene: 'faq',
    jsonld: [
      faq(
        c,
        ORDER.flatMap((g) => questions.filter((q) => q.group === g)),
      ),
      crumbs(c, [name, '/questions/']),
    ],
    body: `${top(c, {
      shot: 'faq',
      h: { ru: 'Неудобные вопросы, короткие ответы', en: 'Awkward questions, short answers' },
      p: { ru: 'Цена, сроки и правда ли я один. Качайте ванночку, пока читаете: снимок с ответом проявится быстрее.', en: 'Price, timing and whether I really work alone. Rock the tray while you read and the print with the answer comes up faster.' },
      row: `<a class="cta" href="#price"><i>${t({ ru: 'Сколько стоит?', en: 'How much is it?' })}</i></a>${telegram(c)}`,
      more: tools(c, { ru: 'Цена, сроки и правда ли я один. Короткий ответ лежит в ванночке на снимке.', en: 'Price, timing and whether I really work alone. The print in the tray shows the short answer.' }),
    })}
${ORDER.map(
  (g) => `<section class="tray ${g}" data-shot="faq" data-near>
<h2>${t(questionGroups[g])}</h2>
<dl>
${questions
  .filter((q) => q.group === g)
  .map(one)
  .join('\n')}
</dl>
</section>`,
).join('\n')}
<section class="tray mine-q" data-shot="faq">
<h2>${t({ ru: 'Нет вашего вопроса?', en: 'Is yours missing?' })}</h2>
<form class="own-q rise" data-mine="${r({ ru: 'Ваш вопрос', en: 'Your question' })}" data-done="${r({ ru: 'Лист с вашим вопросом в ванночке', en: 'The sheet with your question is in the tray' })}" novalidate>
<label for="own">${t({ ru: 'Напишите его здесь', en: 'Type it here' })}</label>
<input id="own" name="own" type="text" maxlength="60" autocomplete="off" enterkeyhint="go" placeholder="${r({ ru: 'А можно сделать это в 3D?', en: 'Could you make it 3D?' })}">
<p class="row"><button class="cta" type="submit"><i>${t({ ru: 'Проявить', en: 'Develop it' })}</i></button></p>
<p class="honest">${t({ ru: 'Сайт его не отправляет. Скопируйте и пришлите мне в Telegram, отвечу сам.', en: 'The site doesn’t send it. Copy it and message me on Telegram, and I’ll answer myself.' })}</p>
<div class="sent" hidden><pre class="msg" tabindex="0"></pre><p class="row"><button class="go" type="button" data-copy data-done="${r(form.copied)}" data-fail="${r(form.copyFail)}"><i>${t(form.copy)}</i></button>${telegram(c)}</p></div>
</form>
</section>
${end(c, { ru: 'Лучше сразу поговорить?', en: 'Rather just talk?' }, { ru: 'Расскажите, что нужно, обычными словами. Разберёмся по ходу.', en: 'Tell me what you need in plain words. We’ll figure out the rest as we go.' })}`,
  };
};
