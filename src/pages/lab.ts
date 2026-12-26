/** Кнопки и подписи тёмной комнаты: одинаковые на главной и на странице вопросов. */
import type { Question } from '../content/site.ts';
import type { Text } from '../content/text.ts';
import { raw, say } from './html.ts';
import type { Ctx } from './types.ts';

const HANG = { ru: 'Повесить', en: 'Hang it up' };
const FOG = { ru: 'Засветили. На свету непроявленный лист чернеет.', en: 'Fogged. Undeveloped paper turns black in the light.' };

/** Что напечатать на снимке: короткий ответ, кадр и сам вопрос. */
export const print = (c: Ctx, q: Question) => {
  const r = raw(c);
  return `data-print="${r(q.print)}" data-pic="${q.pic}" data-q="${r(q.q)}"`;
};

/** calm: что сказать вместо вводной фразы тому, кто просил меньше движения, у него ванночка стоит. */
export const tools = (c: Ctx, calm: Text) => {
  const t = say(c),
    r = raw(c);
  return `<div class="tools" role="group" aria-label="${r({ ru: 'Тёмная комната', en: 'Darkroom' })}" data-calm="${r(calm)}" data-ready="${r({ ru: 'Снимок готов', en: 'The print is ready' })}" data-hung="${r({ ru: 'Снимок на верёвке', en: 'The print is on the line' })}" data-fog="${r(FOG)}">
<button type="button" data-do="rock">${t({ ru: 'Покачать', en: 'Rock the tray' })}</button><button type="button" data-do="hang" aria-disabled="true" data-hang="${r(HANG)}" data-new="${r({ ru: 'Новый лист', en: 'New sheet' })}">${t(HANG)}</button><button type="button" data-do="light" aria-pressed="false">${t({ ru: 'Белый свет', en: 'White light' })}</button>
<p class="fog" aria-hidden="true">${t(FOG)}</p>
</div>`;
};
