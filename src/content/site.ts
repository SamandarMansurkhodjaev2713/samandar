import type { RoomId } from '../world/plan.ts';
import type { Text } from './text.ts';

/** Общие тексты сайта: кто это, меню, услуги, шаги, вопросы, контакты, форма. */

export const me = {
  name: { ru: 'Самандар', en: 'Samandar' },
  role: { ru: 'Продуктовый инженер', en: 'Product engineer' },
  city: { ru: 'Ташкент', en: 'Tashkent' },
  /** одной фразой, для поиска и ИИ-помощников */
  brief: {
    ru: 'Самандар, продуктовый инженер из Ташкента. Придумывает, рисует, программирует и запускает сайты, приложения и системы для бизнеса.',
    en: 'Samandar is a product engineer in Tashkent. He designs, builds and launches websites, apps and business systems.',
  },
} satisfies Record<string, Text>;

export const links = {
  telegram: 'https://t.me/KillAllOfThem13',
  github: 'https://github.com/SamandarMansurkhodjaev2713',
  linkedin: 'https://www.linkedin.com/in/samandar-mansurkhodjaev/',
  projects: 'https://github.com/SamandarMansurkhodjaev2713/private-projects-showcase',
  quality: 'https://github.com/SamandarMansurkhodjaev2713/qa-engineering-portfolio',
} as const;

/** flip: чем отвечает табло в шапке, до одиннадцати знаков */
export const nav: readonly { path: string; label: Text; hint: Text; flip: Text }[] = [
  { path: '/works/', label: { ru: 'Работы', en: 'Work' }, hint: { ru: 'Пятнадцать штук, все в автомате', en: 'Fifteen of them, all in the machine' }, flip: { ru: '15 штук', en: '15 pieces' } },
  { path: '/services/', label: { ru: 'Услуги', en: 'Services' }, hint: { ru: 'За чем ко мне приходят', en: 'What people come to me for' }, flip: { ru: 'Что умею', en: 'What I do' } },
  { path: '/about/', label: { ru: 'Обо мне', en: 'About' }, hint: { ru: 'Пластинка, сторона А', en: 'The record, side A' }, flip: { ru: 'Пластинка', en: 'The record' } },
  { path: '/questions/', label: { ru: 'Вопросы', en: 'Questions' }, hint: { ru: 'Цена, сроки и остальное', en: 'Price, timing and the rest' }, flip: { ru: 'Сколько?', en: 'How much?' } },
  { path: '/contact/', label: { ru: 'Написать', en: 'Contact' }, hint: { ru: 'Отвечаю сам', en: 'I answer myself' }, flip: { ru: 'Отвечу сам', en: 'Say hi' } },
];

/** Меню: кабина грузового лифта, страницы это этажи. */
export const cabin = {
  home: { ru: 'Павильон и большие буквы', en: 'The set and the big letters' },
  pick: { ru: 'Выберите этаж', en: 'Pick a floor' },
  hover: { ru: 'Наведите, и он приедет', en: 'Point at one and it comes to you' },
  touch: { ru: 'Ведите пальцем по списку', en: 'Slide your finger down the list' },
  works: { ru: 'Пятнадцать работ', en: 'Fifteen projects' },
  find: { ru: 'Номер или слово', en: 'Number or word' },
  findLabel: { ru: 'Найти страницу по номеру или слову', en: 'Find a page by number or word' },
  none: { ru: 'Такого этажа нет', en: 'No such floor' },
  sound: { ru: 'Звук', en: 'Sound' },
} satisfies Record<string, Text>;

/** Навбар, меню, интро, переключатели. */
export const ui = {
  cta: { ru: 'Снять ваш продукт', en: 'Let’s make yours' },
  telegram: { ru: 'Написать в Telegram', en: 'Message me on Telegram' },
  home: { ru: 'На главную', en: 'Home' },
  menuOpen: { ru: 'Меню', en: 'Menu' },
  menuClose: { ru: 'Закрыть', en: 'Close' },
  menuTitle: { ru: 'Выберите окно', en: 'Pick a window' },
  navLabel: { ru: 'Разделы сайта', en: 'Site sections' },
  langSwitch: { ru: 'English', en: 'Русский' },
  langLabel: { ru: 'Switch to English', en: 'Переключить на русский' },
  soundOn: { ru: 'Включить звук', en: 'Turn sound on' },
  soundOff: { ru: 'Выключить звук', en: 'Turn sound off' },
  motionStop: { ru: 'Остановить движение', en: 'Pause motion' },
  motionGo: { ru: 'Вернуть движение', en: 'Resume motion' },
  skip: { ru: 'Сразу к тексту', en: 'Skip to content' },
  introAction: { ru: 'Мотор!', en: 'Action!' },
  no3d: { ru: 'Браузер не показал 3D. Тексты и ссылки на месте.', en: 'Your browser couldn’t show the 3D. All the words and links still work.' },
  scroll: { ru: 'Листайте', en: 'Scroll' },
  openWork: { ru: 'Открыть работу', en: 'Open this one' },
  allWorks: { ru: 'Все работы', en: 'All work' },
  next: { ru: 'Следующая работа', en: 'Next up' },
  newTab: { ru: 'откроется в новой вкладке', en: 'opens in a new tab' },
} satisfies Record<string, Text>;

/** Почему на кнопке слово «снять». Стоит рядом с призывом. */
export const ctaNote: Text = {
  ru: 'Снять, потому что мы в павильоне. А сделаю я сайт, приложение или систему.',
  en: 'A website, an app or a system. Whatever gets the job done.',
};

export interface Service {
  id: 'site' | 'web' | 'app' | 'bot' | 'ai' | 'qa';
  name: Text;
  /** короткая строка для главной */
  short: Text;
  /** что человек говорит себе перед тем, как написать */
  say: Text;
  /** что я делаю */
  how: Text;
  get: readonly Text[];
  room: RoomId;
  /** работы из works.ts */
  proof: readonly string[];
  /** другие открытые примеры */
  more?: readonly { href: string; label: Text }[];
}

const PAGES = 'https://samandarmansurkhodjaev2713.github.io';

export const services: readonly Service[] = [
  {
    id: 'site',
    name: { ru: 'Сайт', en: 'Website' },
    short: { ru: 'С движением и 3D, но быстрый и понятный с первого экрана.', en: 'With motion and 3D, yet quick and clear from the first screen.' },
    say: { ru: 'Сайт есть, но показывать его неловко', en: 'We have a website, but I’d rather not show it' },
    how: {
      ru: 'Сначала решаем, что человек должен сделать на вашем сайте. Под это я пишу текст, рисую и собираю страницы, а потом листаю их на телефоне, пока глаз не перестанет цепляться.',
      en: 'First we decide what a visitor should do on your site. I write, draw and build the pages around that, then scroll through them on a phone until nothing snags.',
    },
    get: [
      { ru: 'Страницы на русском, узбекском и английском, если нужны все три', en: 'Pages in Russian, Uzbek and English, if you need all three' },
      { ru: 'Сайт, который понимают поиск и ИИ-помощники', en: 'A site that search engines and AI assistants understand' },
    ],
    room: 'smile',
    proof: ['baburism'],
    more: [
      { href: `${PAGES}/detune/`, label: { ru: 'Detune, синтезатор в браузере', en: 'Detune, a synth in the browser' } },
      { href: `${PAGES}/post-no-bills/`, label: { ru: 'Post No Bills, афиши можно срывать', en: 'Post No Bills, posters you can tear down' } },
      { href: `${PAGES}/couchette/`, label: { ru: 'Couchette, окно ночного поезда', en: 'Couchette, a night train window' } },
    ],
  },
  {
    id: 'web',
    name: { ru: 'Веб-продукт', en: 'Web product' },
    short: { ru: 'Личный кабинет, внутренняя система, сервис с оплатой и ролями.', en: 'A customer account, an internal system, a service with payments and roles.' },
    say: { ru: 'Всё держится на таблицах и на одном человеке, который их понимает', en: 'Everything runs on spreadsheets and the one person who understands them' },
    how: {
      ru: 'Смотрю, как люди работают сейчас, и переношу в систему по одному столу за раз. Работать можно уже с первым куском, остальное добавляем по ходу.',
      en: 'I look at how people work today and move them into the system one desk at a time. The first piece is usable on its own, and the rest follows.',
    },
    get: [
      { ru: 'Права доступа: каждый видит только своё', en: 'Access rights, so people see only what’s theirs' },
      { ru: 'Версия для компьютера и для телефона', en: 'A version for desktop and one for the phone' },
    ],
    room: 'button',
    proof: ['button-erp', 'smilemax'],
  },
  {
    id: 'app',
    name: { ru: 'Приложение', en: 'Mobile app' },
    short: { ru: 'Для iPhone и Android, от первой идеи до значка на экране.', en: 'For iPhone and Android, from the first idea to an icon on the screen.' },
    say: { ru: 'Клиенту нужно это под рукой, а не среди вкладок', en: 'Our customers need it in their pocket, not in a tab' },
    how: {
      ru: 'Сначала проверяем, нужно ли вам приложение: иногда хватает сайта, который ставится на телефон. Если нужно, выбираем одно главное действие и строим всё вокруг него.',
      en: 'We start by checking whether you need an app at all. Sometimes a website that installs on the phone is enough. If you do, we pick one main action and build around it.',
    },
    get: [
      { ru: 'Прототип, который можно открыть на своём телефоне', en: 'A prototype you can open on your own phone' },
      { ru: 'Понятный ответ на вопрос, что будет без интернета', en: 'A plan for what happens when the internet doesn’t' },
    ],
    room: 'photo',
    proof: ['super-lofi-cam', 'softly', 'chat'],
  },
  {
    id: 'bot',
    name: { ru: 'Бот и автоматизация', en: 'Bots and automation' },
    short: { ru: 'Рутина уходит из рук: заявки, отчёты, напоминания.', en: 'Routine off your hands: enquiries, reports, reminders.' },
    say: { ru: 'Каждый вечер кто-то переписывает одно и то же', en: 'Every evening someone retypes the same things' },
    how: {
      ru: 'Прошу показать, что именно вы делаете руками. Потом связываю программы, которые у вас уже есть, чтобы это происходило само.',
      en: 'I ask you to show me what you do by hand. Then I connect the tools you already have so it happens on its own.',
    },
    get: [
      { ru: 'Бот в Telegram, где ваша команда и так сидит', en: 'A bot in Telegram, or wherever your team already chats' },
      { ru: 'Понятное сообщение, если что-то сломалось', en: 'A clear message if something breaks' },
    ],
    room: 'meeting',
    proof: ['meetingflow', 'smartwash'],
  },
  {
    id: 'ai',
    name: { ru: 'ИИ-помощник', en: 'AI assistant' },
    short: { ru: 'Отвечает по вашим данным и показывает, откуда взял ответ.', en: 'Answers from your own data and shows where each answer came from.' },
    say: { ru: 'Клиенты спрашивают то, что давно написано в документах', en: 'Customers keep asking what’s already in our documents' },
    how: {
      ru: 'Собираю ваши тексты в одну базу и учу помощника отвечать только по ней. Если ответа там нет, он так и скажет.',
      en: 'I gather your texts into one place and set the assistant to answer from it. If the answer isn’t there, it says so.',
    },
    get: [
      { ru: 'Ссылка на источник под каждым ответом', en: 'A link to the source under every answer' },
      { ru: 'Набор проверочных вопросов, чтобы ловить ошибки', en: 'A set of test questions to catch mistakes' },
    ],
    room: 'klawis',
    proof: ['klawis'],
  },
  {
    id: 'qa',
    name: { ru: 'Проверка качества', en: 'Quality check' },
    short: { ru: 'Нахожу, где продукт ломается, раньше ваших клиентов.', en: 'I find where your product breaks before your customers do.' },
    say: { ru: 'Выпускаем обновление и ждём, кто пожалуется первым', en: 'We ship an update and wait to see who complains first' },
    how: {
      ru: 'Беру ваш продукт и веду себя как самый нетерпеливый клиент: старый телефон, плохая связь, палец мимо кнопки. Всё, что сломалось, приходит к вам списком.',
      en: 'I take your product and act like its least patient customer: old phone, weak signal, thumb next to the button. You get a list of everything that broke.',
    },
    get: [
      { ru: 'Список поломок, начиная с самых дорогих', en: 'A list of faults, most expensive first' },
      { ru: 'Автоматические проверки, которые останутся у вас', en: 'Automated checks that stay with you' },
    ],
    room: 'server',
    proof: ['chat', 'smilemax'],
    more: [{ href: links.quality, label: { ru: 'Как я проверяю, на GitHub', en: 'How I test, on GitHub' } }],
  },
];

export const steps: readonly { h: Text; p: Text }[] = [
  { h: { ru: 'Разговор', en: 'Talk' }, p: { ru: 'Вы рассказываете, что мешает. Я задаю вопросы.', en: 'You tell me what’s in the way. I ask questions.' } },
  { h: { ru: 'Прототип', en: 'Prototype' }, p: { ru: 'Его можно открыть и потрогать, пока менять ещё легко.', en: 'You can open it and poke at it while changes are still easy.' } },
  { h: { ru: 'Сборка', en: 'Build' }, p: { ru: 'Показываю по частям. Вы видите, как растёт продукт.', en: 'I show it piece by piece. You watch the product grow.' } },
  { h: { ru: 'Проверка', en: 'Test' }, p: { ru: 'Телефоны, слабый интернет, странные действия людей.', en: 'Phones, slow internet, the odd things people do.' } },
  { h: { ru: 'Запуск', en: 'Launch' }, p: { ru: 'Код и доступы остаются у вас.', en: 'The code and the keys stay with you.' } },
];

export interface Question {
  id: string;
  group: 'money' | 'work' | 'me';
  q: Text;
  a: Text;
  /** короткий ответ на снимке в тёмной комнате */
  print: Text;
  /** кадр над ним, имя файла из public/still */
  pic: string;
  /** пять вопросов для главной */
  home: boolean;
  /** true: владелец ещё не подтвердил обещание */
  draft: boolean;
}

export const questionGroups: Record<Question['group'], Text> = {
  money: { ru: 'Деньги и сроки', en: 'Money and time' },
  work: { ru: 'Как идёт работа', en: 'How we’d work' },
  me: { ru: 'Про меня и работы', en: 'Me and my work' },
};

export const questions: readonly Question[] = [
  {
    id: 'price',
    group: 'money',
    q: { ru: 'Сколько стоит?', en: 'How much does it cost?' },
    a: {
      ru: 'Зависит от задачи, поэтому сначала разговор. После него я называю цену и делю её на части: прототип, сборка, запуск. Вы заранее знаете, за что платите.',
      en: 'It depends on the job, so we talk first. After that I name a price and split it into parts: prototype, build, launch. You know what you’re paying for before we start.',
    },
    print: { ru: 'Сначала разговор', en: 'Talk first' },
    pic: 'meeting',
    home: true,
    draft: true,
  },
  {
    id: 'time',
    group: 'money',
    q: { ru: 'Сколько ждать?', en: 'How long does it take?' },
    a: {
      ru: 'Первым приходит прототип, его можно открыть и понажимать. Общий срок обычно понятен после разговора: одна страница и система для всей компании делаются с разной скоростью.',
      en: 'The prototype comes first, and you can click around in it. The full timeline is usually clear once we’ve talked. One page and a system for a whole company run on different clocks.',
    },
    print: { ru: 'Сначала прототип', en: 'Prototype first' },
    pic: 'steps',
    home: true,
    draft: true,
  },
  {
    id: 'alone',
    group: 'me',
    q: { ru: 'Вы правда делаете всё один?', en: 'Do you really do it all yourself?' },
    a: { ru: 'Да: дизайн, 3D, код, сервер и проверку. Если задаче нужен ещё человек, скажу сразу.', en: 'Yes: design, 3D, code, servers and testing. If a job needs another person, I’ll tell you straight away.' },
    print: { ru: 'Да, один', en: 'Yes, just me' },
    pic: 'crew',
    home: true,
    draft: true,
  },
  {
    id: 'brief',
    group: 'work',
    q: { ru: 'Можно прийти без технического задания?', en: 'Can I come without a spec?' },
    a: { ru: 'Можно. Расскажите, что мешает, а задание напишем вместе.', en: 'Please do. Tell me what’s in the way and we’ll write the spec together.' },
    print: { ru: 'Можно', en: 'Please do' },
    pic: 'softly',
    home: true,
    draft: false,
  },
  {
    id: 'after',
    group: 'work',
    q: { ru: 'Что будет после запуска?', en: 'What happens after launch?' },
    a: { ru: 'Код, доступы и инструкция остаются у вас. О поддержке можно договориться отдельно.', en: 'You keep the code, the logins and a guide. We can agree on support separately.' },
    print: { ru: 'Всё у вас', en: 'Yours to keep' },
    pic: 'house',
    home: true,
    draft: true,
  },
  {
    id: 'part',
    group: 'work',
    q: { ru: 'Можно отдать вам только часть?', en: 'Can you take just one part?' },
    a: {
      ru: 'Да. Например, 3D-сцену для вашего сайта, экран приложения или проверку перед выпуском. Студиям так бывает удобнее всего.',
      en: 'Yes. A 3D scene for your site, say, or one app screen, or testing before a release. Studios often find that easiest.',
    },
    print: { ru: 'Можно и часть', en: 'One part is fine' },
    pic: 'button',
    home: false,
    draft: true,
  },
  {
    id: 'closed',
    group: 'me',
    q: { ru: 'Почему некоторые работы закрыты?', en: 'Why are some projects private?' },
    a: {
      ru: 'Они принадлежат компаниям, внутри чужие клиенты и переписка. Как устроена такая система, расскажу словами. А открытые работы можно потрогать прямо сейчас.',
      en: 'They belong to companies and hold other people’s customers and messages. I can describe how such a system works, and the open projects are there to try right now.',
    },
    print: { ru: 'Там чужие данные', en: 'Not mine to show' },
    pic: 'server',
    home: false,
    draft: false,
  },
  {
    id: 'team',
    group: 'me',
    q: { ru: 'Вы берёте только проекты или идёте и в команду?', en: 'Projects only, or would you join a team?' },
    a: {
      ru: 'Открыт и к тому, и к другому. Если вы нанимаете, начните со страницы «Обо мне»: там есть короткая справка.',
      en: 'I’m open to both. If you’re hiring, start with the About page. There’s a short summary on it.',
    },
    print: { ru: 'И так, и так', en: 'Either way' },
    pic: 'yours',
    home: false,
    draft: true,
  },
];

export const about = {
  /** пять строк для главной */
  short: [
    { h: { ru: 'Чем занимаюсь', en: 'What I do' }, p: { ru: 'Продукты целиком: дизайн, код, автоматизация с ИИ, проверка качества', en: 'Whole products: design, code, AI automation, quality' } },
    { h: { ru: 'На чём пишу', en: 'What I write in' }, p: { ru: 'TypeScript, React, Next.js, Python, FastAPI, PostgreSQL', en: 'TypeScript, React, Next.js, Python, FastAPI, PostgreSQL' } },
    { h: { ru: 'Что люблю', en: 'What I love' }, p: { ru: 'Кино и камеры, музыку и звук, немного игры', en: 'Film and cameras, music and sound, a bit of play' } },
    { h: { ru: 'Где посмотреть', en: 'Where to look' }, p: { ru: 'GitHub, короткая справка на странице «Обо мне», Telegram', en: 'GitHub, a short summary on the About page, Telegram' } },
  ],
  /** справка для того, кто нанимает */
  card: [
    { h: { ru: 'Где живу', en: 'Based in' }, p: { ru: 'Ташкент, Узбекистан', en: 'Tashkent, Uzbekistan' } },
    { h: { ru: 'Чем занимаюсь', en: 'What I do' }, p: { ru: 'Продукты целиком: дизайн, код, автоматизация с ИИ, проверка качества', en: 'Whole products: design, code, AI automation, quality' } },
    {
      h: { ru: 'Где работал', en: 'Experience' },
      p: { ru: 'TTYL, 11 месяцев: продукт, проекты и техническая часть. BOMOND, 2 месяца: автоматизация с ИИ. Softly: основатель', en: 'TTYL, 11 months: product, projects and the technical side. BOMOND, 2 months: AI automation. Softly: founder' },
    },
    { h: { ru: 'На чём пишу', en: 'What I write in' }, p: { ru: 'TypeScript, React, Next.js, Three.js, Python, FastAPI, NestJS, PostgreSQL', en: 'TypeScript, React, Next.js, Three.js, Python, FastAPI, NestJS, PostgreSQL' } },
    { h: { ru: 'Учусь', en: 'Studying' }, p: { ru: 'IT Park University, программная инженерия, бакалавриат', en: 'IT Park University, bachelor’s in Software Engineering' } },
    { h: { ru: 'Языки', en: 'Languages' }, p: { ru: 'Русский, узбекский, английский B1', en: 'Russian, Uzbek, English B1' } },
    { h: { ru: 'Как работаю', en: 'Open to' }, p: { ru: 'Беру проекты, открыт к работе в команде', en: 'Projects, and joining a product team' } },
  ],
} satisfies Record<string, readonly { h: Text; p: Text }[]>;

/** Пластинка: главная, «Обо мне» и страница 404. */
export const record = {
  spin: { ru: 'Крутите пластинку рукой', en: 'Spin the record by hand' },
  put: { ru: 'Поставить иглу на дорожку', en: 'Drop the needle on this track' },
  push: { ru: 'Толкнуть', en: 'Push it' },
  hit: { ru: 'Игла попала на {name}', en: 'The needle landed on {name}' },
} satisfies Record<string, Text>;

/** Автомат на странице работ и на главной. */
export const automat = {
  title: { ru: 'Номер ячейки', en: 'Cell number' },
  help: { ru: 'От 11 до 44, две цифры', en: 'Two digits, 11 to 44' },
  ok: { ru: 'Выдать', en: 'Vend' },
  clear: { ru: 'Сбросить', en: 'Clear' },
  falls: { ru: 'Коробка падает: {name}', en: 'Coming down: {name}' },
  empty: { ru: 'Ячейка 32 пустая. Напишите название, и коробка станет вашей', en: 'Cell 32 is empty. Type a name and the box is yours' },
  wrong: { ru: 'Такой ячейки нет. Попробуйте от 11 до 44, без пятёрок и нулей.', en: 'No such cell. Try 11 to 44, no zeros or fives.' },
  half: { ru: 'Ещё одну цифру', en: 'One more digit' },
  any: { ru: 'Удивите меня', en: 'Surprise me' },
  own: { ru: 'Как назвать ваш продукт?', en: 'What shall we call yours?' },
  ownPlace: { ru: 'Пекарня на углу', en: 'The Corner Bakery' },
  ownGive: { ru: 'Выдать', en: 'Vend it' },
} satisfies Record<string, Text>;

/** Подписи фильма: коробка падает, лежит в руках и раскрывается. */
export const unbox = {
  pay: { ru: 'Угощаю, платить не нужно', en: 'It’s on me, no coins needed' },
  hand: { ru: 'Покрутите: состав на обороте. Нажмите, и откроется', en: 'Turn it around: the ingredients are on the back. Click to open' },
  handTouch: { ru: 'Покрутите пальцем: состав на обороте. Нажмите, и откроется', en: 'Spin it with a finger: the ingredients are on the back. Tap to open' },
  open: { ru: 'Открыть', en: 'Open' },
  skip: { ru: 'Сразу к проекту', en: 'Skip to the project' },
  live: { ru: 'Коробка у вас. Enter откроет её, стрелки повернут, Escape вернёт на полку', en: 'The box is yours. Enter opens it, arrows turn it, Escape puts it back' },
  back: { ru: 'Коробка снова на полке', en: 'The box is back on the shelf' },
  /** оборот коробки */
  inside: { ru: 'Состав', en: 'Ingredients' },
  state: { ru: 'Состояние', en: 'Status' },
  foot: { ru: 'Самандар, автомат 32', en: 'Samandar, machine 32' },
  /** белая коробка гостя */
  blank: { ru: 'Ваш продукт', en: 'Your product' },
  blankInside: { ru: 'Пока только название', en: 'Just a name so far' },
  blankState: { ru: 'Ждёт первого разговора', en: 'Waiting for our first talk' },
  was: { ru: 'уже открывали', en: 'already opened' },
} satisfies Record<string, Text>;

/** Форма ничего не отправляет: складывает ответы в сообщение, которое человек пришлёт сам. */
export const form = {
  honest: {
    ru: 'Это демонстрационная форма. Она ничего не отправляет и не хранит, только складывает ваши ответы в одно сообщение. Пришлёте его вы сами.',
    en: 'This is a demo form. It doesn’t send or store anything. It only turns your answers into one message, and you send it yourself.',
  },
  name: { ru: 'Как называется ваше дело?', en: 'What’s your business called?' },
  namePlace: { ru: 'Например, Пекарня на углу', en: 'The Corner Bakery, for example' },
  kind: { ru: 'Что нужно?', en: 'What do you need?' },
  kindUnsure: { ru: 'Пока не знаю', en: 'Not sure yet' },
  pain: { ru: 'Что сейчас мешает?', en: 'What’s in the way right now?' },
  painPlace: { ru: 'Заказы приходят в три чата, и мы их теряем', en: 'Orders come in through three chats and we lose some' },
  submit: { ru: 'Собрать сообщение', en: 'Put the message together' },
  ready: { ru: 'Готово. Скопируйте и пришлите мне в Telegram.', en: 'Done. Copy it and send it to me on Telegram.' },
  copy: { ru: 'Скопировать', en: 'Copy' },
  copied: { ru: 'Скопировано', en: 'Copied' },
  copyFail: { ru: 'Не скопировалось. Выделите текст и скопируйте сами.', en: 'That didn’t copy. Select the text and copy it by hand.' },
  message: {
    ru: 'Здравствуйте, Самандар!\nНаше дело: {name}\nЧто нужно: {kind}\nЧто мешает: {pain}',
    en: 'Hi Samandar!\nOur business: {name}\nWhat we need: {kind}\nWhat’s in the way: {pain}',
  },
  noName: { ru: 'Впишите название, можно рабочее', en: 'Add a name. A working title is fine' },
  noPain: { ru: 'Хватит одной фразы: что неудобно прямо сейчас?', en: 'One sentence is enough: what’s awkward right now?' },
  /** вывеска на крыше */
  signSubmit: { ru: 'Зажечь вывеску', en: 'Light the sign' },
  signWait: { ru: 'Включаю', en: 'Switching it on' },
  signDone: { ru: 'Хорошо смотрится. Осталось сделать то, что будет под вывеской.', en: 'Looks good up there. Now let’s build what goes under the sign.' },
  signBack: { ru: 'Вернуть моё имя', en: 'Put my name back' },
  signLong: { ru: 'На крышу помещается {max} букв. Есть вариант короче?', en: 'The roof fits {max} letters. Got a shorter one?' },
  signChars: { ru: 'Таких букв на складе нет. Подойдут кириллица, латиница и цифры.', en: 'We don’t have those letters in stock. Latin, Cyrillic and digits all work.' },
} satisfies Record<string, Text>;

/** Финал: буквы на полу, титры и последний экран. {name} это название гостя, {n} номер дубля. */
export const outro = {
  hint: { ru: 'Толкните любую букву. Последняя погасит свет.', en: 'Push any letter. The last one turns off the lights.' },
  over: { ru: 'Толкните', en: 'Push it' },
  push: { ru: 'Толкнуть буквы', en: 'Push the letters' },
  calm: { ru: 'Погасить свет', en: 'Turn off the lights' },
  back: { ru: 'Поставить обратно', en: 'Stand them back up' },
  again: { ru: 'Ещё дубль', en: 'One more take' },
  fell: { ru: 'Буквы упали, свет погас. Одна комната свободна.', en: 'The letters fell and the lights went out. One room is still free.' },
  stood: { ru: 'Буквы снова стоят', en: 'The letters are standing again' },
  h: { ru: 'Одна комната свободна', en: 'One room is still free' },
  p: { ru: 'Расскажите, что в ней построить. Отвечу сам.', en: 'Tell me what to build in it. I’ll answer myself.' },
  hName: { ru: '{name} уже на крыше', en: '{name} is already on the roof' },
  pName: { ru: 'И одна комната под вывеской свободна. Расскажите, что в ней построить.', en: 'And there’s a free room right under the sign. Tell me what to build in it.' },
} satisfies Record<string, Text>;

/** Заголовок финала по номеру дубля: первый, второй, третий, четвёртый, все следующие. */
export const takes: readonly Text[] = [
  { ru: 'Снято одним дублем', en: 'Shot in one take' },
  { ru: 'Снято за два дубля', en: 'Shot in two takes' },
  { ru: 'Снято за три дубля', en: 'Shot in three takes' },
  { ru: 'Снято за четыре дубля', en: 'Shot in four takes' },
  { ru: 'Снято за {n} дублей', en: 'Shot in {n} takes' },
];

/** Титры: роль и имя. Строки с меткой deed видит только тот, кто это сделал. */
export const credits: readonly { role: Text; name: Text; deed?: 'push' | 'button' | 'name' | 'box' }[] = [
  { role: { ru: 'Придумал', en: 'Idea' }, name: { ru: 'Самандар', en: 'Samandar' } },
  { role: { ru: 'Нарисовал', en: 'Design' }, name: { ru: 'Самандар', en: 'Samandar' } },
  { role: { ru: 'Построил дом в 3D', en: 'Built the house in 3D' }, name: { ru: 'Самандар', en: 'Samandar' } },
  { role: { ru: 'Написал код', en: 'Wrote the code' }, name: { ru: 'Самандар', en: 'Samandar' } },
  { role: { ru: 'Запустил и проверил', en: 'Launched and tested it' }, name: { ru: 'Тоже он', en: 'Him again' } },
  { role: { ru: 'Нажали красную кнопку', en: 'Pressed the red button' }, name: { ru: 'Вы', en: 'You' }, deed: 'button' },
  { role: { ru: 'Купили коробку в автомате', en: 'Bought a box from the machine' }, name: { ru: 'Вы', en: 'You' }, deed: 'box' },
  { role: { ru: 'Поставили вывеску', en: 'Put up the sign' }, name: { ru: '{name}', en: '{name}' }, deed: 'name' },
  { role: { ru: 'Уронили буквы', en: 'Dropped the letters' }, name: { ru: 'Вы', en: 'You' }, deed: 'push' },
  { role: { ru: 'В главной роли', en: 'Starring' }, name: { ru: 'Ваш продукт', en: 'Your product' } },
];
