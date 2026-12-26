/** Главная: фильм по секциям. Весь текст живёт здесь, в HTML; мир за ним только показывает. */
import { about, form, record, questions, services, steps, ui } from '../content/site.ts';
import { works } from '../content/works.ts';
import type { SceneId } from '../world/film.ts';
import { cta, esc, glue, pad, raw, say } from './html.ts';
import { print, tools } from './lab.ts';
import { place } from './layout.ts';
import type { Ctx, Page } from './types.ts';

type Two = readonly [ru: string, en: string];

interface Room {
  id: SceneId;
  slug: string;
  name: string;
  line: Two;
  /** что можно сделать в комнате руками */
  act: Two;
  side: 'l' | 'r';
}

const ROOMS: readonly Room[] = [
  {
    id: 'smile',
    slug: 'smilemax',
    name: 'SmileMax',
    side: 'l',
    line: ['Врач, техник и пациент крутят одну 3D-модель зубов прямо в браузере и заранее договариваются о форме.', 'Dentist, technician and patient turn the same 3D teeth in the browser and agree on the shape before anything is made.'],
    act: ['Покрутите челюсть', 'Spin the jaw'],
  },
  {
    id: 'button',
    slug: 'button-erp',
    name: 'Button ERP',
    side: 'l',
    line: ['Рекламное агентство ведёт в ней сделки, публикации и оплаты. Каждый день, на 154 экранах.', 'An ad agency runs its deals, posts and payments here. Every day, across 154 screens.'],
    act: ['Нажмите на кнопку', 'Press the button'],
  },
  {
    id: 'meeting',
    slug: 'meetingflow',
    name: 'MeetingFlow',
    side: 'l',
    line: ['Встреча сама записывается, становится текстом и приходит отчётом в Telegram.', 'The call records itself, turns into text and lands in Telegram as a short report.'],
    act: ['Качните микрофон', 'Give the mic a swing'],
  },
  {
    id: 'vr',
    slug: 'itpu-vr',
    name: 'ITPU VR',
    side: 'r',
    line: ['Надеваете шлем и чините виртуальный кампус: три ошибки, три перемены вокруг.', 'Put on the headset and repair a virtual campus: three faults, three changes around you.'],
    act: ['Поверните шлем', 'Turn the headset'],
  },
  {
    id: 'softly',
    slug: 'softly',
    name: 'Softly',
    side: 'l',
    line: ['Один вопрос в день на двоих. Ответы и фотографии остаются в дневнике пары.', 'One question a day for two people. Answers and photos stay in the couple’s own diary.'],
    act: ['Нажмите и держите, круги сойдутся', 'Press and hold to join the circles'],
  },
  {
    id: 'klawis',
    slug: 'klawis',
    name: 'Klawis',
    side: 'r',
    line: ['Спрашиваете про закон обычными словами. Под каждым ответом стоит источник.', 'Ask about the law in plain words. Every answer comes with its source.'],
    act: ['Поверните параграф', 'Turn the paragraph sign'],
  },
  {
    id: 'photo',
    slug: 'super-lofi-cam',
    name: 'Super LoFi Cam',
    side: 'l',
    line: ['Камера с характером. Внутри 220 виртуальных камер, RAW и ручной режим.', 'A camera with character. 220 virtual cameras inside, plus RAW and manual mode.'],
    act: ['Нажмите, и сменится плёнка', 'Tap to change the film'],
  },
  {
    id: 'wash',
    slug: 'smartwash',
    name: 'SmartWash',
    side: 'l',
    line: ['Камера видит машину, система собирает визит. Спорное решает человек.', 'The camera sees the car and the system puts the visit together. Unclear cases go to a person.'],
    act: ['Нажмите и держите, щётки раскрутятся', 'Press and hold to spin up the brushes'],
  },
];

export const NUMBERS: readonly (readonly [string, Two])[] = [
  ['45+', ['продуктов', 'products']],
  ['154', ['экрана в одной системе', 'screens in one system']],
  ['220', ['виртуальных камер', 'virtual cameras']],
  ['1', ['человек', 'person']],
];

export const page = (c: Ctx): Page => {
  const n = c.lang === 'ru' ? 0 : 1,
    w = say(c),
    r = raw(c);
  const t = (ru: string, en: string) => esc(glue(n ? en : ru, c.lang)),
    two = (x: Two) => t(x[0], x[1]);
  const go = (path: string, label: string) => `<a class="go" href="${c.url(path)}">${label}</a>`;
  /** Секция держит экран len экранов, потом камера едет к следующей. */
  const scene = (id: SceneId, len: number, body: string, cls = '') => `<section class="sc${cls ? ` ${cls}` : ''}" id="${id}" data-shot="${id}" data-name="${esc(place(id, c))}" style="--len:${len}"><div class="pin">${body}</div></section>`;

  const room = (x: Room) =>
    scene(
      x.id,
      0.55,
      `<div class="tx ${x.side}">
<h2>${esc(x.name)}</h2>
<p>${two(x.line)}</p>
<p class="row">${go(`/works/${x.slug}/`, w(ui.openWork))}<span class="act">${two(x.act)}</span></p>
</div>`,
      'room',
    );

  const code = works.map((k) => `<li><a href="${c.url(`/works/${k.slug}/`)}" data-code="${k.no}"><b>${k.no}</b> ${esc(k.name)}</a></li>`).join('');
  const jobs = services.map((k) => `<li><a href="${c.url('/services/')}#${k.id}"><b>${w(k.name)}</b><span>${w(k.short)}</span></a></li>`).join('');
  const marks = steps.map((k) => `<li><b>${w(k.h)}</b><span>${w(k.p)}</span></li>`).join('');
  const asks = questions
    .filter((k) => k.home)
    .map((k, i) => `<details name="qa" data-n="${i}" ${print(c, k)}><summary>${w(k.q)}</summary><p>${w(k.a)}</p></details>`)
    .join('');
  const short = about.short
    .slice(0, 3)
    .map((k, i) => `<div data-track="${i}"><dt><button type="button" aria-pressed="false"><i></i>${w(k.h)}</button></dt><dd>${w(k.p)}</dd></div>`)
    .join('');

  const body = [
    scene(
      'hero',
      0.7,
      `<div class="tx">
<h1><span class="ln">${t('Самандар,', 'Samandar,')}</span> <span class="ln">${t('продуктовый инженер', 'product engineer')}</span></h1>
<p>${t('Сайты, приложения и системы для бизнеса. Придумываю, рисую, программирую и запускаю сам.', 'Websites, apps and systems for business. I think them up, draw, code and launch them myself.')}</p>
${cta(c, 'big')}
</div>`,
    ),
    scene(
      'roof',
      0.45,
      `<div class="tx l">
<h2>${t('Имя станет крышей', 'The name becomes a roof')}</h2>
<p>${t('Под ней дом. В каждой комнате живёт продукт, который я сделал.', 'Under it stands a house. Every room holds a product I made.')}</p>
</div>`,
    ),
    scene(
      'house',
      0.6,
      `<div class="tx l">
<h2>${t('Заходите', 'Come in')}</h2>
<p class="fine">${t('Наведите на комнату, и в ней включится свет. Нажмите, и мы войдём.', 'Point at a room and its light comes on. Click and we walk in.')}</p>
<p class="touch">${t('Коснитесь комнаты, и мы войдём.', 'Tap a room and we walk in.')}</p>
</div>`,
    ),
    ...ROOMS.map(room),
    scene('board', 1.3, `<div class="tx sr"><h2>${t('Коротко в числах', 'In numbers')}</h2><ul>${NUMBERS.map(([a, b]) => `<li data-num="${a}" data-what="${esc(b[n])}">${a} ${two(b)}</li>`).join('')}</ul></div>`),
    scene(
      'machine',
      1.2,
      `<div class="tx l wide">
<h2>${t('Остальное в автомате', 'The rest is in the machine')}</h2>
<div class="vend">${pad(c)}<ol class="codes">${code}</ol></div>
</div>`,
    ),
    scene(
      'crew',
      0.7,
      `<div class="tx hi">
<h2>${t('Вся группа это я', 'The whole crew is me')}</h2>
<p class="who">${t('[Осветитель], [оператор], [режиссёр], [инженер] и [художник]. Вы говорите сразу с тем, кто делает, и идея не теряется по дороге.', '[Lights], [camera], [director], [engineer] and [artist]. You talk straight to the person who builds, so the idea never gets lost on the way.').replace(/\[(.+?)\]([,.]?)/g, '<span><button type="button">$1</button>$2</span>')}</p>
</div>`,
    ),
    scene(
      'services',
      3,
      `<div class="tx l wide">
<h2>${t('Что можно заказать', 'What I can make for you')}</h2>
<ol class="serv">${jobs}</ol>
<p class="row"><button class="go smash" type="button">${t('Сломать', 'Break it')}</button><span class="act">${t('Соберу обратно', 'I’ll put it back together')}</span></p>
</div>`,
    ),
    scene(
      'steps',
      3,
      `<div class="tx low">
<h2>${t('Один толчок, пять меток', 'One push, five marks')}</h2>
<p>${t('Толчок даёте вы. На каждой метке стою я.', 'You give the push. I stand on every mark.')}</p>
<p class="row"><button class="go push" type="button" data-again="${r({ ru: 'Ещё раз', en: 'Again' })}">${t('Толкнуть шар', 'Push the ball')}</button><span class="act">${t('Или оттяните красный шар', 'Or pull the red ball back')}</span></p>
<ol class="marks">${marks}</ol>
</div>`,
    ),
    scene(
      'about',
      0.9,
      `<div class="tx l">
<h2>${t('Люблю, когда у продукта есть звук', 'I like a product with a sound')}</h2>
<p>${t('Кино, камеры и музыка. Поэтому в моих работах появляются свет, ритм и движение.', 'Film, cameras and music. That is why my work has light, rhythm and motion.')}</p>
<dl class="short">${short}</dl>
<p class="act spin">${w(record.spin)}</p>
<p class="row"><button class="cta sound" type="button" aria-pressed="false" data-on="${r(ui.soundOff)}" data-off="${r(ui.soundOn)}"><i>${w(ui.soundOn)}</i></button>${go('/about/', t('Обо мне', 'About me'))}</p>
</div>`,
    ),
    scene(
      'faq',
      1,
      `<div class="tx l wide">
<h2>${t('Ответ проявится', 'The answer will develop')}</h2>
<p>${t('Нажмите на вопрос и покачайте ванночку. Где вода движется, снимок проступает быстрее.', 'Press a question and rock the tray. The print comes up faster where the water moves.')}</p>
<div class="qa">${asks}</div>
${tools(c, { ru: 'Нажмите на вопрос, и на снимке появится короткий ответ.', en: 'Press a question and the print shows a short answer.' })}
</div>`,
    ),
    scene(
      'yours',
      0.9,
      `<div class="tx l">
<h2>${t('Как называется ваше дело?', 'What is your business called?')}</h2>
<form class="ask" data-form="sign" data-wait="${r(form.signWait)}" data-done="${r(form.signDone)}" data-long="${r(form.signLong)}" data-chars="${r(form.signChars)}" data-send="${r(form.signSubmit)}" data-back="${r(form.signBack)}" novalidate>
<label><span>${t('Печатайте, буквы сразу летят на крышу', 'Start typing and the letters land on the roof')}</span><input name="name" type="text" maxlength="24" autocomplete="organization" enterkeyhint="go" placeholder="${t('Пекарня', 'Bakery')}"></label>
<p class="say" role="status"></p>
<p class="row"><button class="cta" type="submit"><i>${w(form.signSubmit)}</i></button>${go('/contact/', t('Обсудить проект', 'Talk about a project'))}</p>
</form>
</div>`,
    ),
  ].join('\n');

  return {
    path: '/',
    title: n ? 'Samandar, product engineer: websites, apps and 3D' : 'Самандар, продуктовый инженер: сайты, приложения и 3D',
    description: n
      ? 'I build digital products end to end: design, 3D, code, launch and testing. A house with one of my projects in every room.'
      : 'Делаю цифровые продукты целиком: дизайн, 3D, код, запуск и проверка. Дом, где в каждой комнате живёт одна из работ.',
    body,
    scene: 'hero',
    jsonld: [],
  };
};
