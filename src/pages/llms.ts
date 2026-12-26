/** Сайт простым текстом для ИИ-помощников. Собирается из того же содержания, что и страницы. */
import type { Text } from '../content/text.ts';
import { about, links, me, questions, services, steps } from '../content/site.ts';
import { works } from '../content/works.ts';
import type { Ctx } from './types.ts';

const both = (x: Text) => `${x.ru} / ${x.en}`;

export const llms = (ru: Ctx, en: Ctx): string => `# ${me.name.en} (${me.name.ru})

> ${me.brief.en}
> ${me.brief.ru}

Full text of the site: ${ru.abs('/llms-full.txt')}

## Pages

- [Работы](${ru.abs('/works/')}) · [Work](${en.abs('/works/')})
- [Услуги](${ru.abs('/services/')}) · [Services](${en.abs('/services/')})
- [Обо мне](${ru.abs('/about/')}) · [About](${en.abs('/about/')})
- [Вопросы](${ru.abs('/questions/')}) · [Questions](${en.abs('/questions/')})
- [Написать](${ru.abs('/contact/')}) · [Contact](${en.abs('/contact/')})

## Work

${works.map((w) => `- [${w.name}](${en.abs(`/works/${w.slug}/`)}): ${w.line.en} ${w.state.text.en}.`).join('\n')}

## Services

${services.map((s) => `- ${s.name.en}: ${s.short.en}`).join('\n')}

## Contact

- Telegram: ${links.telegram}
- GitHub: ${links.github}
- LinkedIn: ${links.linkedin}
`;

export const llmsFull = (ru: Ctx, en: Ctx): string => `# ${me.name.en} (${me.name.ru})

> ${me.brief.en}
> ${me.brief.ru}

## About / Обо мне

${about.card.map((x) => `- ${x.h.en}: ${x.p.en}\n- ${x.h.ru}: ${x.p.ru}`).join('\n')}

## Work / Работы

${works
  .map(
    (w) => `### ${w.name}

${w.hook.en}. ${w.line.en} ${w.inside.en} ${w.who.en}
My part: ${w.mine.en}
Limits: ${w.note.en}
Status: ${w.state.text.en}. Built with: ${w.stack.join(', ')}.

${w.hook.ru}. ${w.line.ru} ${w.inside.ru} ${w.who.ru}
Моя часть: ${w.mine.ru}
Ограничения: ${w.note.ru}
Состояние: ${w.state.text.ru}. Сделано на: ${w.stack.join(', ')}.

${en.abs(`/works/${w.slug}/`)}
${ru.abs(`/works/${w.slug}/`)}${w.link ? `\n${w.link.href}` : ''}${w.code ? `\n${w.code.href}` : ''}`,
  )
  .join('\n\n')}

## Services / Услуги

${services.map((s) => `### ${both(s.name)}\n\n${s.short.en} ${s.how.en}\n\n${s.short.ru} ${s.how.ru}`).join('\n\n')}

## How a project goes / Как идёт работа

${steps.map((s, i) => `${i + 1}. ${s.h.en}. ${s.p.en} / ${s.h.ru}. ${s.p.ru}`).join('\n')}

## Questions / Вопросы

${questions.map((q) => `### ${both(q.q)}\n\n${q.a.en}\n\n${q.a.ru}`).join('\n\n')}

## Contact / Контакты

- Telegram: ${links.telegram}
- GitHub: ${links.github}
- LinkedIn: ${links.linkedin}
`;
