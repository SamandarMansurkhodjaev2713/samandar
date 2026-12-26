import type { CoverId, RoomId } from '../world/plan.ts';
import type { Text } from './text.ts';

/** Работа, у которой нет комнаты в доме, живёт только на своей обложке. */

export type WorkNo = 11 | 12 | 13 | 14 | 21 | 22 | 23 | 24 | 31 | 33 | 34 | 41 | 42 | 43 | 44;

/** Полка на странице «Работы»: открыть сейчас, посмотреть код, закрытые, ещё собираются. */
export type Shelf = 'open' | 'code' | 'closed' | 'making';

/** Вид рассказа «как устроено». У каждой работы свой, чтобы страницы не были одинаковыми. */
export type HowForm = 'roles' | 'strip' | 'talk' | 'ask' | 'day' | 'fix' | 'two' | 'zoom' | 'desks' | 'quiet' | 'chain' | 'steps' | 'cams' | 'ticket' | 'vault';

export type Block = 'what' | 'how' | 'mine' | 'note' | 'facts';

export interface HowItem {
  h: Text;
  p: Text;
  /** метка слева: время, увеличение, «было» */
  k?: Text;
}

export interface WorkLink {
  href: string;
  label: Text;
}

export interface Work {
  no: WorkNo;
  slug: string;
  name: string;
  /** заголовок страницы после названия */
  hook: Text;
  /** одна фраза: для карточки, автомата и первого экрана */
  line: Text;
  inside: Text;
  who: Text;
  how: { form: HowForm; h: Text; items: readonly HowItem[]; before?: Text; after?: Text };
  mine: Text;
  /** чего продукт не делает или не умеет сейчас */
  note: Text;
  /** зачем это посетителю */
  yours: { h: Text; p: Text };
  stack: readonly string[];
  state: { shelf: Shelf; text: Text };
  link?: WorkLink;
  /** код или техническая карточка на GitHub */
  code?: WorkLink;
  room: { kind: 'house'; id: RoomId } | { kind: 'cover'; id: CoverId };
  /** цвет стен комнаты */
  color: `#${string}`;
  order: readonly Block[];
  seo: { title: Text; description: Text };
}

const GH = 'https://github.com/SamandarMansurkhodjaev2713';
const PAGES = 'https://samandarmansurkhodjaev2713.github.io';
const card = (id: string): WorkLink => ({ href: `${GH}/private-projects-showcase/blob/main/cards/${id}.md`, label: { ru: 'Технические подробности', en: 'Technical details' } });
const repo = (id: string): WorkLink => ({ href: `${GH}/${id}`, label: { ru: 'Код на GitHub', en: 'Code on GitHub' } });

export const works: readonly Work[] = [
  {
    no: 11,
    slug: 'smilemax',
    name: 'SmileMax',
    hook: { ru: 'Форму зубов видно заранее', en: 'See the teeth before anyone makes them' },
    line: {
      ru: 'Лаборатория, врач и пациент смотрят на одну 3D-модель в браузере и заранее договариваются о форме зубов.',
      en: 'The lab, the dentist and the patient look at one 3D model in the browser and settle the shape before work starts.',
    },
    inside: {
      ru: 'Править можно прямо в 3D. А чтобы не спорить, кто что менял, каждое согласование хранится отдельной версией.',
      en: 'You make changes right in 3D. Every agreement is kept as its own version, so nobody argues about who changed what.',
    },
    who: { ru: 'Для зуботехнических лабораторий, врачей и их пациентов.', en: 'For dental labs, dentists and their patients.' },
    how: {
      form: 'roles',
      h: { ru: 'Три человека, одна модель', en: 'Three people, one model' },
      items: [
        { h: { ru: 'Техник', en: 'Technician' }, p: { ru: 'Загружает от двух до четырёх моделей и открывает их остальным.', en: 'Uploads two to four models and opens them to the others.' } },
        { h: { ru: 'Врач', en: 'Dentist' }, p: { ru: 'Поворачивает модель и меняет форму сам. Объяснять на словах, где убрать, больше не нужно.', en: 'Turns the model and changes the shape. No more explaining in words where to take a little off.' } },
        { h: { ru: 'Пациент', en: 'Patient' }, p: { ru: 'Видит ту же модель, что и врач, и может предложить свою правку.', en: 'Sees the same model as the dentist and can suggest a change.' } },
      ],
      after: { ru: 'Вариант, на котором сошлись, уже никто не перепишет.', en: 'Once a version is agreed, nobody can overwrite it.' },
    },
    mine: {
      ru: 'Продумал, как трое людей договариваются в одном окне, и сделал его целиком: экраны, 3D-редактор, сервер. Перед выпуском систему проверяют 55 сценариев в браузере.',
      en: 'I worked out how three people reach an agreement in one window, then built all of it: the screens, the 3D editor, the server. 55 browser scenarios test it before a release.',
    },
    note: { ru: 'SmileMax не заменяет врача и не относится к медицинским программам. Он помогает договориться.', en: 'SmileMax does not replace a dentist and is not medical software. It helps people agree.' },
    yours: {
      h: { ru: 'Делаете вещи на заказ?', en: 'Do you make things to order?' },
      p: { ru: 'Ваш клиент может так же повертеть изделие и поправить его до того, как вы потратите материал.', en: 'Your customer could turn the piece around and adjust it too, before you spend any material.' },
    },
    stack: ['React', 'Three.js', 'NestJS', 'PostgreSQL'],
    state: { shelf: 'making', text: { ru: 'Инженерная бета', en: 'Engineering beta' } },
    code: card('dentforma'),
    room: { kind: 'house', id: 'smile' },
    color: '#5f9e8c',
    order: ['what', 'how', 'mine', 'note', 'facts'],
    seo: {
      title: { ru: 'SmileMax: форма зубов в 3D до работы | Самандар', en: 'SmileMax: agree on teeth in 3D first | Samandar' },
      description: {
        ru: 'Лаборатория, врач и пациент согласуют форму зубов на одной 3D-модели в браузере. Как это устроено и что в проекте сделал Самандар.',
        en: 'A dental lab, a dentist and a patient agree on tooth shape using one 3D model in the browser. How it works and what Samandar built.',
      },
    },
  },
  {
    no: 12,
    slug: 'super-lofi-cam',
    name: 'Super LoFi Cam',
    hook: { ru: 'Один снимок, 220 камер', en: 'One photo, 220 cameras' },
    line: { ru: 'Камера с характером: старая техника внутри нового телефона, RAW и ручной режим.', en: 'A camera with character: old gear inside a new phone, plus RAW and a manual mode.' },
    inside: {
      ru: 'Снимаете кадр и примеряете к нему камеру за камерой. Они разложены по двенадцати коллекциям.',
      en: 'You take a photo and try one camera after another on it. They’re sorted into twelve collections.',
    },
    who: { ru: 'Для тех, кто скучает по плёнке, а снимает на телефон.', en: 'For people who miss film but shoot on a phone.' },
    how: {
      form: 'strip',
      h: { ru: 'Кадр проявляется в телефоне', en: 'The shot develops inside your phone' },
      items: [
        { h: { ru: 'Щёлк', en: 'Click' }, p: { ru: 'Чистый снимок сразу ложится отдельно. Его никто не тронет.', en: 'The clean photo is stored separately straight away. Nothing touches it.' } },
        { h: { ru: 'Камера', en: 'Camera' }, p: { ru: 'Выбираете характер: плёнка, старая мыльница, моментальный снимок или чёрно-белая.', en: 'Pick a character: film, an old point-and-shoot, instant, or black and white.' } },
        { h: { ru: 'Проявка', en: 'Developing' }, p: { ru: 'Рецепт камеры ложится на снимок прямо на телефоне. Интернет не нужен.', en: 'The camera’s recipe is applied right on the phone. No internet involved.' } },
        { h: { ru: 'Передумали', en: 'Second thoughts' }, p: { ru: 'Оригинал цел, поэтому камеру можно сменить и через неделю.', en: 'The original is still there, so you can swap the camera a week later.' } },
      ],
    },
    mine: {
      ru: 'Общая основа одна, а приложений два: для iPhone и для Android, каждое на родном языке своей системы. Дизайн, проявка кадра и ручной режим тоже мои.',
      en: 'One shared core and two apps, for iPhone and Android, each written in its own platform’s language. The design, the developing and the manual mode are mine too.',
    },
    note: { ru: 'Аккаунт не нужен, и приложение ни за кем не следит. Скачать его пока нельзя: обе версии ещё в работе.', en: 'No account and no tracking. Both versions are still being built, so there is nothing to download yet.' },
    yours: {
      h: { ru: 'Открыл и пользуешься', en: 'Open it and go' },
      p: { ru: 'Ваше приложение тоже может работать без регистрации и без интернета. Если вам это подходит, с этого и начнём.', en: 'Your app can skip the sign-up and work offline too. If that suits you, it’s where we’ll start.' },
    },
    stack: ['Kotlin Multiplatform', 'SwiftUI', 'Metal'],
    state: { shelf: 'making', text: { ru: 'Приложение в разработке', en: 'App in development' } },
    code: card('superlofi-cam'),
    room: { kind: 'house', id: 'photo' },
    color: '#d5260a',
    order: ['how', 'what', 'mine', 'facts', 'note'],
    seo: {
      title: { ru: 'Super LoFi Cam: 220 камер в телефоне | Самандар', en: 'Super LoFi Cam: 220 cameras, one phone | Samandar' },
      description: {
        ru: 'Приложение-камера для iPhone и Android: 220 виртуальных камер, RAW и ручной режим. Снимок проявляется прямо на телефоне, без интернета.',
        en: 'A camera app for iPhone and Android with 220 virtual cameras, RAW and a manual mode. Photos develop on the phone itself, no internet needed.',
      },
    },
  },
  {
    no: 13,
    slug: 'meetingflow',
    name: 'MeetingFlow',
    hook: { ru: 'После встречи никто не пишет отчёт', en: 'Nobody writes up the meeting any more' },
    line: { ru: 'Встреча сама записывается, превращается в текст и приходит отчётом в Telegram.', en: 'The meeting records itself, turns into text and lands in Telegram as a report.' },
    inside: {
      ru: 'Команде не нужна ещё одна программа. Всё начинается и заканчивается в Telegram.',
      en: 'The team doesn’t need yet another tool. It all starts and ends in Telegram.',
    },
    who: { ru: 'Для команды, где встреч много, а кто что обещал, помнит один человек.', en: 'For a team with plenty of meetings and only one person who remembers who promised what.' },
    how: {
      form: 'talk',
      h: { ru: 'Один звонок от начала до конца', en: 'One call, start to finish' },
      items: [
        {
          k: { ru: 'До', en: 'Before' },
          h: { ru: 'Сообщение боту', en: 'A message to the bot' },
          p: { ru: 'Сотрудник пишет в Telegram, когда встретиться. Событие встаёт в календарь, ссылка на звонок готова.', en: 'Someone tells the bot when to meet. The event is in the calendar and the call link is ready.' },
        },
        { k: { ru: 'Во время', en: 'During' }, h: { ru: 'Люди разговаривают', en: 'People talk' }, p: { ru: 'Запись идёт сама, никто не стучит по клавишам.', en: 'Recording runs by itself. Nobody is typing along.' } },
        {
          k: { ru: 'После', en: 'After' },
          h: { ru: 'Отчёт в чате', en: 'A report in the chat' },
          p: { ru: 'Разговор на русском или узбекском становится текстом, текст ложится на Google Диск, в группу приходит отчёт.', en: 'Russian or Uzbek speech becomes text, the text goes to Google Drive, the report goes to the group.' },
        },
        {
          k: { ru: 'Если сбой', en: 'If it breaks' },
          h: { ru: 'Система проверит сама', en: 'It checks for itself' },
          p: { ru: 'Запись не пришла? Она сходит за ней ещё раз. Дважды одну встречу не обработает.', en: 'No recording? It goes back for it. The same meeting is never processed twice.' },
        },
      ],
    },
    mine: {
      ru: 'Собрал всю цепочку из готовых сервисов. Отдельный сервер ей не нужен, а раз в день она проверяет себя сама.',
      en: 'I built the whole chain out of ready-made services. It needs no server of its own and runs a self-check every day.',
    },
    note: { ru: 'Встречи и переписка принадлежат клиенту, поэтому живую систему я здесь не показываю.', en: 'The meetings and messages belong to the client, so you won’t find a live version here.' },
    yours: {
      h: { ru: 'Кто у вас переносит всё руками?', en: 'Who copies things by hand at your place?' },
      p: { ru: 'Такую же цепочку можно собрать из ваших программ: для заявок, отчётов или напоминаний.', en: 'The same kind of chain can be built from the tools you have, for enquiries, reports or reminders.' },
    },
    stack: ['Telegram', 'Google Meet', 'Google Apps Script', 'Cloudflare Workers'],
    state: { shelf: 'closed', text: { ru: 'Работает у клиента, доступ закрыт', en: 'Running for a client, private' } },
    code: card('meetingflow'),
    room: { kind: 'house', id: 'meeting' },
    color: '#c97a0e',
    order: ['what', 'how', 'note', 'mine', 'facts'],
    seo: {
      title: { ru: 'MeetingFlow: отчёт о встрече приходит сам | Самандар', en: 'MeetingFlow: meetings write themselves up | Samandar' },
      description: {
        ru: 'Встречу назначают в Telegram, дальше всё идёт само: звонок, запись, текст на русском или узбекском и отчёт в рабочей группе.',
        en: 'Book a meeting in Telegram and the rest follows: the call, the recording, a Russian or Uzbek transcript and a report in the team chat.',
      },
    },
  },
  {
    no: 14,
    slug: 'klawis',
    name: 'Klawis',
    hook: { ru: 'Спросите закон, как спросили бы человека', en: 'Ask the law the way you’d ask a person' },
    line: { ru: 'Помощник по законам Узбекистана. Под каждым ответом стоит источник.', en: 'A guide to the laws of Uzbekistan. Every answer shows its source.' },
    inside: {
      ru: 'Разбирает ситуацию по шагам: куда идти, какие бумаги взять и сколько есть времени.',
      en: 'It takes your situation step by step: where to go, which papers to bring and how much time you have.',
    },
    who: { ru: 'Для человека, которому надо понять свою ситуацию ещё до похода к юристу.', en: 'For anyone who needs to understand their situation before they see a lawyer.' },
    how: {
      form: 'ask',
      h: { ru: 'Что происходит с вопросом', en: 'What happens to your question' },
      before: { ru: 'Меня уволили без причины. Что делать?', en: 'I was fired for no reason. What can I do?' },
      items: [
        { h: { ru: 'Вы пишете как есть', en: 'You write it as it is' }, p: { ru: 'Юридических слов знать не нужно.', en: 'You don’t need to know any legal terms.' } },
        { h: { ru: 'Klawis открывает законы', en: 'Klawis opens the law' }, p: { ru: 'Тексты взяты с lex.uz, официального сайта законодательства.', en: 'The texts come from lex.uz, the official legislation website.' } },
        {
          h: { ru: 'Куда идти, решают правила', en: 'Rules pick the court for you' },
          p: { ru: 'Суд подбирает не нейросеть, а чёткий список условий. Так меньше шансов получить выдуманный совет.', en: 'The AI has no say in it. That leaves less room for made-up advice.' },
        },
        { h: { ru: 'Под ответом стоит статья', en: 'The article is under the answer' }, p: { ru: 'Её можно открыть и перечитать самому.', en: 'Open it and read it for yourself.' } },
      ],
    },
    mine: {
      ru: 'Сделал сайт, сервер и поиск по законам. Отдельные проверки следят, чтобы ответ держался на источнике.',
      en: 'I built the site, the server and the search through the law. Separate tests make sure an answer rests on its source.',
    },
    note: { ru: 'Это справка, она не заменяет юриста. Сложное дело лучше показать ему.', en: 'It’s a reference, not a lawyer. Take a complicated case to a real one.' },
    yours: {
      h: { ru: 'Ваши документы тоже могут отвечать', en: 'Your documents could answer too' },
      p: { ru: 'Помощник прочитает договоры, инструкции или описания товаров и под каждым ответом покажет, откуда он взят.', en: 'An assistant can read your contracts, manuals or product pages and show where each answer came from.' },
    },
    stack: ['Next.js', 'FastAPI', 'PostgreSQL', 'RAG'],
    state: { shelf: 'open', text: { ru: 'Открыт для всех', en: 'Open to everyone' } },
    link: { href: 'https://leg-ai-mu.vercel.app', label: { ru: 'Задать вопрос Klawis', en: 'Ask Klawis a question' } },
    code: card('klawis'),
    room: { kind: 'house', id: 'klawis' },
    color: '#836325',
    order: ['how', 'what', 'mine', 'note', 'facts'],
    seo: {
      title: { ru: 'Klawis: законы Узбекистана простыми словами | Самандар', en: 'Klawis: Uzbek law in plain words | Samandar' },
      description: {
        ru: 'ИИ-помощник по законам Узбекистана: объясняет простыми словами и под каждым ответом показывает статью. Как устроен и что сделал Самандар.',
        en: 'An AI guide to the laws of Uzbekistan that answers in plain words and shows the article behind every answer. Built by Samandar.',
      },
    },
  },
  {
    no: 21,
    slug: 'vamos',
    name: '¡Vamos!',
    hook: { ru: 'Тридцать дней испанского вслух', en: 'Thirty days of Spanish, out loud' },
    line: { ru: 'Испанский для начинающих: уроки, разговор и аудио.', en: 'Spanish for beginners: lessons, conversation and audio.' },
    inside: { ru: 'Короткие разговоры, настоящие голоса, одна цель на день. Объяснения на русском.', en: 'Short conversations, real voices, one goal a day. Explanations are in Russian.' },
    who: { ru: 'Для тех, кто говорит по-русски и начинает испанский с нуля.', en: 'For Russian speakers starting Spanish from zero.' },
    how: {
      form: 'day',
      h: { ru: 'На что уходит полчаса', en: 'Where the half hour goes' },
      items: [
        { k: { ru: '5 минут', en: '5 min' }, h: { ru: 'Вспомнить', en: 'Recall' }, p: { ru: 'Знакомые карточки. Что осталось в голове со вчерашнего дня?', en: 'Familiar cards. What stuck from yesterday?' } },
        { k: { ru: '16 минут', en: '16 min' }, h: { ru: 'Услышать', en: 'Listen' }, p: { ru: 'Три новые фразы, короткая сцена и вопросы к ней.', en: 'Three new phrases, a short scene and a few questions about it.' } },
        {
          k: { ru: '8 минут', en: '8 min' },
          h: { ru: 'Ответить', en: 'Reply' },
          p: { ru: 'Собеседник говорит, вы отвечаете. Потом меняете одну деталь, и разговор идёт иначе.', en: 'Someone speaks, you reply. Then you change one detail and the talk goes another way.' },
        },
        { k: { ru: '6 минут', en: '6 min' }, h: { ru: 'Сказать своё', en: 'Say your own' }, p: { ru: 'Ваша версия, без готового образца.', en: 'Your version, with no model to copy.' } },
      ],
    },
    mine: {
      ru: 'Собрал курс от плана на тридцать дней до плеера с голосами носителей. Вместо сервера у него память вашего браузера.',
      en: 'I made the course end to end, from the thirty-day plan to the player with native voices. Your browser’s memory does the job of a server.',
    },
    note: { ru: 'Регистрации нет. Записи голоса и заметки остаются на вашем устройстве.', en: 'No sign-up. Voice recordings and notes stay on your device.' },
    yours: {
      h: { ru: 'Учите сотрудников или клиентов?', en: 'Training staff or customers?' },
      p: { ru: 'Курс может открываться по ссылке, без установки и паролей.', en: 'A course can open from a link, with nothing to install and no password to forget.' },
    },
    stack: ['JavaScript'],
    state: { shelf: 'open', text: { ru: 'Открыт для всех', en: 'Open to everyone' } },
    link: { href: `${PAGES}/vamos-spanish/`, label: { ru: 'Начать первый день', en: 'Start day one' } },
    code: repo('vamos-spanish'),
    room: { kind: 'cover', id: 'vamos' },
    color: '#e79a2c',
    order: ['what', 'how', 'mine', 'facts', 'note'],
    seo: {
      title: { ru: '¡Vamos!: испанский с нуля за полчаса в день | Самандар', en: '¡Vamos!: spoken Spanish for beginners | Samandar' },
      description: {
        ru: 'Бесплатный курс разговорного испанского для тех, кто говорит по-русски: тридцать дней, живые голоса, без регистрации. Сделал Самандар.',
        en: 'A free spoken Spanish course for Russian speakers: thirty days, native voices, no sign-up. Designed and built by Samandar.',
      },
    },
  },
  {
    no: 22,
    slug: 'itpu-vr',
    name: 'ITPU VR',
    hook: { ru: 'Ошибку в коде можно починить руками', en: 'Fix a bug with your own hands' },
    line: { ru: 'Урок программирования внутри шлема Meta Quest 3.', en: 'A programming lesson inside a Meta Quest 3 headset.' },
    inside: { ru: 'Гость идёт по виртуальному кампусу, чинит то, что сломано, и сразу видит, что изменилось вокруг.', en: 'A guest walks through a virtual campus, repairs what’s broken and sees the change right away.' },
    who: { ru: 'Для гостей университета, которые ни разу не видели код изнутри.', en: 'For university guests who have never seen code from the inside.' },
    how: {
      form: 'fix',
      h: { ru: 'Три поломки', en: 'Three things that are broken' },
      items: [
        {
          h: { ru: 'Кнопка', en: 'The button' },
          k: { ru: 'Её нажимают, и ничего не происходит.', en: 'You press it and nothing happens.' },
          p: { ru: 'Гость подключает кнопку, и в кампусе появляется маршрут.', en: 'The visitor connects it, and a route appears across the campus.' },
        },
        { h: { ru: 'Гид', en: 'The guide' }, k: { ru: 'Уходит, не дождавшись человека.', en: 'Walks off without waiting.' }, p: { ru: 'Гость добавляет одно правило, и гид ждёт.', en: 'The visitor adds one rule, and the guide waits.' } },
        {
          h: { ru: 'Доступ', en: 'Access' },
          k: { ru: 'Проверка стоит не там, где нужно.', en: 'The check is in the wrong place.' },
          p: { ru: 'Теперь сначала проверка, потом действие. Кому нельзя, тот ничего не изменит.', en: 'Now the check comes first. If you’re not allowed, nothing changes.' },
        },
      ],
    },
    mine: {
      ru: 'Придумал задания, написал их логику и собрал проект в Unity: движение, руки, предметы, которые можно взять.',
      en: 'I came up with the tasks, wrote their logic and put the project together in Unity: movement, hands, objects you can pick up.',
    },
    note: { ru: 'Проект ещё в работе. Свежую сборку предстоит проверить на самом шлеме.', en: 'Still in progress. The latest build has yet to be tested on the headset itself.' },
    yours: {
      h: { ru: 'Трудно объяснить, чем вы занимаетесь?', en: 'Hard to explain what you do?' },
      p: { ru: 'Дайте человеку сделать это самому. Восемь минут в шлеме или на экране расскажут больше буклета.', en: 'Let people do it themselves. Eight minutes in a headset or on a screen beat a brochure.' },
    },
    stack: ['Unity', 'C#', 'Meta Quest 3'],
    state: { shelf: 'code', text: { ru: 'Прототип в работе', en: 'Prototype in progress' } },
    code: repo('ITPU_3D_Meta_VR_Game'),
    room: { kind: 'house', id: 'vr' },
    color: '#3c7fb8',
    order: ['what', 'how', 'note', 'mine', 'facts'],
    seo: {
      title: { ru: 'ITPU VR: код, который чинят руками | Самандар', en: 'ITPU VR: fix code with your hands | Samandar' },
      description: {
        ru: 'Опыт для Meta Quest 3: гость университета чинит три ошибки в коде и видит, как от этого меняется виртуальный кампус. Прототип Самандара.',
        en: 'A Meta Quest 3 experience: a university guest fixes three bugs and watches the virtual campus change. A prototype by Samandar.',
      },
    },
  },
  {
    no: 23,
    slug: 'chat',
    name: 'ChAT',
    hook: { ru: 'Связь пропала, сообщение осталось', en: 'The signal drops, the message stays' },
    line: { ru: 'Мессенджер для метро, лифта и других мест, где не ловит.', en: 'A messenger for tunnels, lifts and anywhere else with no signal.' },
    inside: { ru: 'В нём есть личные и групповые чаты, фотографии, голосовые и реакции.', en: 'It has direct and group chats, photos, voice notes and reactions.' },
    who: { ru: 'Сделал для себя: хотел понять, как сообщению пережить плохую связь.', en: 'I made it for myself, to work out how a message survives a bad connection.' },
    how: {
      form: 'two',
      h: { ru: 'До туннеля и после', en: 'In the tunnel and out of it' },
      items: [
        {
          h: { ru: 'Сети нет', en: 'No network' },
          p: { ru: 'Вы пишете как обычно. Сообщение ложится в память телефона и не исчезнет, даже если закрыть приложение.', en: 'You type as usual. The message is stored on the phone and survives even if you close the app.' },
        },
        { h: { ru: 'Сеть есть', en: 'Back online' }, p: { ru: 'Очередь уходит сама. У каждого сообщения свой номер, поэтому второй раз оно не придёт.', en: 'The queue sends itself. Every message carries its own number, so it never arrives twice.' } },
      ],
    },
    mine: {
      ru: 'Приложение целиком, от экранов до правил доступа. За ним следит 171 автоматическая проверка, и ещё 35 пробуют пролезть туда, куда нельзя.',
      en: 'The whole app, from the screens to the access rules. 171 automated tests watch over it, and another 35 check who may see what.',
    },
    note: { ru: 'Проект учебный. Скачать его и переписываться пока нельзя, зато открыт весь код.', en: 'This is a learning project. You can’t download it and chat yet, but all the code is open.' },
    yours: {
      h: { ru: 'Работаете там, где не ловит?', en: 'Working where there’s no signal?' },
      p: { ru: 'Склад, дорога, стройка. Приложение может запомнить всё, что сделал человек, и отправить позже.', en: 'A warehouse, the road, a building site. An app can remember what people did and send it later.' },
    },
    stack: ['React Native', 'Firebase', 'SQLite'],
    state: { shelf: 'code', text: { ru: 'Учебный прототип', en: 'Learning prototype' } },
    code: repo('ChAT-app'),
    room: { kind: 'cover', id: 'chat' },
    color: '#1c9a48',
    order: ['how', 'what', 'mine', 'note', 'facts'],
    seo: {
      title: { ru: 'ChAT: мессенджер, который ждёт связь | Самандар', en: 'ChAT: a messenger that waits for signal | Samandar' },
      description: {
        ru: 'Мессенджер, который хранит сообщения в телефоне без сети и отправляет их, когда связь вернётся. Учебный прототип с открытым кодом.',
        en: 'A messenger that keeps messages on the phone while offline and sends them when the connection returns. A learning prototype with open code.',
      },
    },
  },
  {
    no: 24,
    slug: 'baburism',
    name: 'Baburism',
    hook: { ru: 'Подойдите к картине вплотную', en: 'Step right up to the painting' },
    line: { ru: 'Сайт художника: картину можно приблизить до мазка.', en: 'An artist’s website where you can zoom in to a single brushstroke.' },
    inside: { ru: 'Здесь живут работы Бобура Исмоилова: картины, каталог и журнал о них.', en: 'This is where Bobur Ismoilov’s work lives: the paintings, a catalogue and a journal.' },
    who: { ru: 'Для тех, кто далеко от Ташкента, и для тех, кто хочет спросить художника о работе.', en: 'For people far from Tashkent, and for anyone who wants to ask the artist about a piece.' },
    how: {
      form: 'zoom',
      h: { ru: 'Сначала издалека', en: 'From across the room' },
      items: [
        { k: { ru: 'Целиком', en: 'Whole' }, h: { ru: 'С другого конца зала', en: 'The far end of the hall' }, p: { ru: 'Картина видна вся.', en: 'You see all of it.' } },
        { k: { ru: 'Ближе', en: 'Closer' }, h: { ru: 'Два пальца или колесо', en: 'Two fingers or a wheel' }, p: { ru: 'Маленькая карта в углу подсказывает, где вы сейчас.', en: 'A small map keeps track of where you are.' } },
        { k: { ru: '300%', en: '300%' }, h: { ru: 'Почти носом в холст', en: 'Nose to the canvas' }, p: { ru: 'Видны мазки, а рядом стоит заметка об этом месте.', en: 'You can see the strokes, with a note about this very spot.' } },
      ],
      after: { ru: 'Понравившуюся работу можно отметить. Сайт сам составит сообщение для Telegram, отправить его остаётся вам.', en: 'Mark the piece you like. The site drafts a Telegram message about it, and you decide whether to send it.' },
    },
    mine: { ru: 'Дизайн, сайт и движение. Картины написал художник, все права на них у него.', en: 'Design, website and motion. The paintings are the artist’s own, and so are all rights to them.' },
    note: { ru: 'Сайт говорит на русском, узбекском и английском.', en: 'The site speaks Russian, Uzbek and English.' },
    yours: {
      h: { ru: 'Ваш товар хочется потрогать?', en: 'Do people want to touch what you sell?' },
      p: { ru: 'Дайте рассмотреть его так близко, как в руках. Шов или прожилка камня продают лучше описания.', en: 'Let them look as closely as if it were in their hands. A seam or a vein in the stone sells better than a description.' },
    },
    stack: ['React', 'TypeScript'],
    state: { shelf: 'open', text: { ru: 'Открыт для всех', en: 'Open to everyone' } },
    link: { href: `${PAGES}/baburism-site/`, label: { ru: 'Рассмотреть картины', en: 'Look at the paintings' } },
    code: repo('baburism-site'),
    room: { kind: 'cover', id: 'baburism' },
    color: '#b9ab98',
    order: ['how', 'what', 'mine', 'facts', 'note'],
    seo: {
      title: { ru: 'Baburism: сайт художника вблизи | Самандар', en: 'Baburism: paintings up close | Samandar' },
      description: {
        ru: 'Сайт художника Бобура Исмоилова: картину можно приблизить до мазка и прочитать заметку. Дизайн, сайт и движение сделал Самандар.',
        en: 'The website of artist Bobur Ismoilov: zoom in to a brushstroke and read the note beside it. Design, build and motion by Samandar.',
      },
    },
  },
  {
    no: 31,
    slug: 'button-erp',
    name: 'Button ERP',
    hook: { ru: '154 экрана вместо десятка таблиц', en: '154 screens instead of a dozen spreadsheets' },
    line: { ru: 'Система, в которой рекламное агентство работает каждый день.', en: 'The system an ad agency works in every day.' },
    inside: {
      ru: 'Команда ведёт сделки, планирует публикации и следит за оплатами в одном месте.',
      en: 'The team runs deals, plans posts and keeps an eye on payments in one place.',
    },
    who: { ru: 'Для агентства Button в Ташкенте.', en: 'For Button, an agency in Tashkent.' },
    how: {
      form: 'desks',
      h: { ru: 'У каждого стола свой экран', en: 'Every desk has its screen' },
      items: [
        { h: { ru: 'Продажи', en: 'Sales' }, p: { ru: 'Девять этапов сделки и вся история клиента в одной карточке.', en: 'Nine stages of a deal and the client’s whole history on one card.' } },
        { h: { ru: 'Контент', en: 'Content' }, p: { ru: 'Кто что снимает, пишет и публикует: доска и календарь.', en: 'Who is filming, writing and posting what, on a board and a calendar.' } },
        { h: { ru: 'Команда', en: 'People' }, p: { ru: 'Отделы, посещаемость и зарплатная ведомость.', en: 'Departments, attendance and payroll.' } },
        { h: { ru: 'Деньги', en: 'Money' }, p: { ru: 'Доходы, расходы и платежи, которых ещё ждут.', en: 'What came in, what went out and what is still owed.' } },
      ],
      after: { ru: 'Оклады и финансы открыты только тем, кому положено.', en: 'Salaries and finance open only for those who should see them.' },
    },
    mine: {
      ru: 'Продукт, дизайн, разработка и приёмка. Интерфейс собрал заново, экран за экраном: для компьютера и телефона, в светлой и тёмной теме.',
      en: 'Product, design, engineering and sign-off. I rebuilt the interface screen by screen, for desktop and phone, in light and dark.',
    },
    note: { ru: 'Внутри чужие клиенты и чужие деньги, поэтому дверь закрыта. О том, как всё устроено, расскажу в разговоре.', en: 'There are other people’s clients and money inside, so the door stays shut. I’m happy to talk through how it works.' },
    yours: {
      h: { ru: 'Сколько таблиц открыто у вас сейчас?', en: 'How many spreadsheets do you have open?' },
      p: { ru: 'Начнём с одного экрана, который заменит самую неудобную.', en: 'We’ll start with one screen that replaces the worst of them.' },
    },
    stack: ['Next.js', 'TypeScript', 'PostgreSQL'],
    state: { shelf: 'closed', text: { ru: 'В работе каждый день, доступ закрыт', en: 'In daily use, private' } },
    code: card('button-erp'),
    room: { kind: 'house', id: 'button' },
    color: '#d3c6b4',
    order: ['what', 'how', 'mine', 'facts', 'note'],
    seo: {
      title: { ru: 'Button ERP: агентство в одной системе | Самандар', en: 'Button ERP: an agency in one system | Samandar' },
      description: {
        ru: 'Внутренняя система рекламного агентства: сделки, контент, команда и деньги в одном месте. 154 экрана, продукт и разработка Самандара.',
        en: 'The internal system of an ad agency: deals, content, people and money in one place. 154 screens, designed and built by Samandar.',
      },
    },
  },
  {
    no: 33,
    slug: 'softly',
    name: 'Softly',
    hook: { ru: 'Место, где вас только двое', en: 'A place for just the two of you' },
    line: { ru: 'Приложение для двоих: личное пространство пары в телефоне.', en: 'An app for two: a couple’s own private space on the phone.' },
    inside: { ru: 'Один вопрос в день на двоих. Ответы и фотографии остаются в общем дневнике пары.', en: 'One question a day for the two of you. Answers and photos stay in a diary you share.' },
    who: { ru: 'Для пары, у которой важное тонет между «что купить» и «когда будешь».', en: 'For a couple whose good moments get lost between “what do we need” and “when are you home”.' },
    how: {
      form: 'quiet',
      h: { ru: 'Как проходит день', en: 'How a day goes' },
      items: [
        { h: { ru: 'Приходит вопрос.', en: 'A question arrives.' }, p: { ru: 'Один и тот же для обоих.', en: 'The same one for both of you.' } },
        { h: { ru: 'Каждый отвечает, когда готов.', en: 'You each answer when you’re ready.' }, p: { ru: 'Торопить никто не будет.', en: 'Nobody is going to nag.' } },
        { h: { ru: 'Вечер остаётся.', en: 'The evening stays.' }, p: { ru: 'Слова и снимки не уползают вверх, как в чате. К ним можно вернуться.', en: 'Words and photos don’t scroll away like in a chat. You can come back to them.' } },
        { h: { ru: 'Третьих здесь нет.', en: 'There is no third person.' }, p: { ru: 'Другая пара никогда не увидит ваши данные. За этим следят отдельные проверки.', en: 'No other couple can ever see your data. Separate tests keep watch over that.' } },
      ],
    },
    mine: { ru: 'Всё, от идеи до запуска. Это мой собственный продукт, я его основатель.', en: 'Everything, from the idea to the launch. This one is my own product and I’m its founder.' },
    note: { ru: 'Сейчас открыта версия для браузера. Приложения для iPhone и Android я ещё готовлю.', en: 'The browser version is open now. The iPhone and Android apps are still on the way.' },
    yours: {
      h: { ru: 'Задумали своё?', en: 'Got an idea of your own?' },
      p: { ru: 'Я знаю, каково это: придумать продукт и самому за него отвечать. К вашему отнесусь так же.', en: 'I know what it’s like to invent a product and answer for it yourself. Yours will get the same care.' },
    },
    stack: ['Next.js', 'Supabase', 'PWA'],
    state: { shelf: 'open', text: { ru: 'Открыта версия для браузера', en: 'Browser version is live' } },
    link: { href: 'https://softlylove.uz', label: { ru: 'Открыть softlylove.uz', en: 'Open softlylove.uz' } },
    code: card('coupleos'),
    room: { kind: 'house', id: 'softly' },
    color: '#c6564b',
    order: ['what', 'how', 'note', 'mine', 'facts'],
    seo: {
      title: { ru: 'Softly: личное место для пары | Самандар', en: 'Softly: a private place for couples | Samandar' },
      description: {
        ru: 'Приложение для двоих: один вопрос в день, общий дневник и место, куда не заглянет никто третий. Собственный продукт Самандара.',
        en: 'An app for two: one question a day, a shared diary and a space nobody else can look into. Samandar’s own product.',
      },
    },
  },
  {
    no: 34,
    slug: 'sentinel-edge',
    name: 'Sentinel Edge',
    hook: { ru: 'Комната замечает перемены сама', en: 'The room notices when something changes' },
    line: { ru: 'Датчики следят за светом, звуком и температурой, живая панель показывает всё сразу.', en: 'Sensors watch light, sound and temperature, and a live panel shows it all at once.' },
    inside: { ru: 'Устройство запоминает, что для этой комнаты обычно, и замечает отклонения. Панель показывает их сразу.', en: 'The device learns what is normal for this room and spots anything that isn’t. The panel shows it right away.' },
    who: { ru: 'Для тех, кому надо знать, что происходит в помещении, пока там никого нет.', en: 'For anyone who needs to know what goes on in a room while nobody is there.' },
    how: {
      form: 'chain',
      h: { ru: 'От датчика до экрана', en: 'From the sensor to the screen' },
      items: [
        { h: { ru: 'Датчики', en: 'Sensors' }, p: { ru: 'Слушают, смотрят и меряют температуру.', en: 'They listen, look and take the temperature.' } },
        { h: { ru: 'Плата', en: 'The board' }, p: { ru: 'Привыкает к комнате и решает, что стало необычным. Без облака, прямо на месте.', en: 'It gets used to the room and decides what is unusual. On the spot, no cloud.' } },
        { h: { ru: 'Мост', en: 'The bridge' }, p: { ru: 'Маленькая программа передаёт данные с платы в браузер.', en: 'A small program passes data from the board to the browser.' } },
        { h: { ru: 'Панель', en: 'The panel' }, p: { ru: 'Графики, события и кнопки управления.', en: 'Charts, events and controls.' } },
      ],
    },
    mine: { ru: 'Устройство всей системы: программа для платы, мост и панель, которые понимают друг друга.', en: 'The whole system: the code on the board, the bridge and the panel, all speaking the same language.' },
    note: { ru: 'По ссылке открывается панель. Живые данные появятся в ней, если рядом подключено само устройство.', en: 'The link opens the panel. Live readings appear only when the device itself is plugged in nearby.' },
    yours: {
      h: { ru: 'Узнать раньше, чем случится', en: 'Know before it goes wrong' },
      p: { ru: 'Склад или теплица могут сами сообщить, что стало жарко или шумно. Подберём датчики под ваше место.', en: 'A warehouse or a greenhouse can tell you it’s getting too hot or too loud. We’ll pick sensors that suit your place.' },
    },
    stack: ['Arduino', 'C++', 'Node.js', 'React'],
    state: { shelf: 'code', text: { ru: 'Прототип устройства', en: 'Device prototype' } },
    link: { href: `${PAGES}/sentinel-edge-smart-system/`, label: { ru: 'Открыть панель', en: 'Open the panel' } },
    code: repo('sentinel-edge-smart-system'),
    room: { kind: 'cover', id: 'sentinel' },
    color: '#2c2a8c',
    order: ['what', 'how', 'facts', 'mine', 'note'],
    seo: {
      title: { ru: 'Sentinel Edge: датчики и живая панель | Самандар', en: 'Sentinel Edge: sensors, one live panel | Samandar' },
      description: {
        ru: 'Датчики следят за светом, звуком и температурой, плата замечает необычное, панель показывает это сразу. Прототип с открытым кодом.',
        en: 'Sensors watch light, sound and temperature, a board spots the unusual, a live panel shows it at once. A prototype with open code.',
      },
    },
  },
  {
    no: 41,
    slug: 'wedding-invitations',
    name: 'Wedding Invitations',
    hook: { ru: 'Приглашение, на которое отвечают', en: 'An invitation people answer' },
    line: { ru: 'Конструктор свадебных приглашений на нескольких языках, с ответами гостей.', en: 'A wedding invitation builder in several languages, with replies from guests.' },
    inside: {
      ru: 'Одно приглашение читается на русском и на узбекском, в кириллице и в латинице.',
      en: 'One invitation reads in Russian and in Uzbek, in both Cyrillic and Latin letters.',
    },
    who: { ru: 'Для пары, у которой бабушка читает кириллицу, а друзья латиницу.', en: 'For a couple whose grandmother reads Cyrillic and whose friends read Latin.' },
    how: {
      form: 'steps',
      h: { ru: 'От идеи до списка гостей', en: 'From an idea to a guest list' },
      items: [
        { h: { ru: 'Выбрать настроение', en: 'Choose a mood' }, p: { ru: 'Десять оформлений, и ни одно не похоже на другое.', en: 'Ten designs, no two alike.' } },
        { h: { ru: 'Собрать вдвоём', en: 'Build it together' }, p: { ru: 'Оба правят одно приглашение, черновик не теряется.', en: 'You both edit the same invitation and the draft is always saved.' } },
        { h: { ru: 'Отправить ссылку', en: 'Send the link' }, p: { ru: 'Она закрытая, приглашение увидят те, кому вы её прислали.', en: 'It’s private, for the people you choose.' } },
        { h: { ru: 'Увидеть ответы', en: 'See the replies' }, p: { ru: 'Кто придёт, а кто нет, понятно без обзвона.', en: 'You know who is coming without phoning everyone.' } },
      ],
    },
    mine: { ru: 'Требования и устройство продукта, языки, приватность, план выпуска и проверки.', en: 'The requirements and structure of the product, its languages, privacy, release plan and testing.' },
    note: { ru: 'Пока приглашения живут на моём компьютере: оплата и рассылка ещё не подключены.', en: 'For now it runs on my own machine. Payments and mailings are not connected yet.' },
    yours: {
      h: { ru: 'Собираете людей?', en: 'Bringing people together?' },
      p: { ru: 'Открытие, мастер-класс или юбилей: гость отвечает одним нажатием, а вы видите готовый список.', en: 'A launch, a workshop, an anniversary: guests reply with one tap and you get a finished list.' },
    },
    stack: ['TypeScript', 'PostgreSQL'],
    state: { shelf: 'making', text: { ru: 'В разработке', en: 'In development' } },
    code: card('wedding-invitations-uz'),
    room: { kind: 'cover', id: 'wedding' },
    color: '#dd7f92',
    order: ['how', 'what', 'mine', 'note', 'facts'],
    seo: {
      title: { ru: 'Свадебные приглашения с ответами гостей | Самандар', en: 'Wedding invitations with replies | Samandar' },
      description: {
        ru: 'Конструктор свадебных приглашений: пара собирает его вдвоём, отправляет закрытую ссылку и видит, кто придёт. Русский и узбекский языки.',
        en: 'A wedding invitation builder: the couple designs it together, sends a private link and sees who is coming. In Russian and Uzbek.',
      },
    },
  },
  {
    no: 42,
    slug: 'smartwash',
    name: 'SmartWash',
    hook: { ru: 'Сколько машин помыли сегодня?', en: 'How many cars did we wash today?' },
    line: { ru: 'Камеры на автомойке замечают машины, а спорные случаи решает человек.', en: 'Cameras at a car wash spot the cars, and a person settles the doubtful cases.' },
    inside: { ru: 'Камера видит машину, система складывает её путь в визит и показывает, какие боксы заняты.', en: 'The camera sees a car, the system turns what it saw into a visit and shows which bays are busy.' },
    who: { ru: 'Для владельца мойки, который не может стоять у ворот весь день.', en: 'For a car wash owner who can’t stand at the gate all day.' },
    how: {
      form: 'cams',
      h: { ru: 'Что видит система', en: 'What the system sees' },
      items: [
        { h: { ru: 'Заехала', en: 'In' }, p: { ru: 'Камера замечает машину и ведёт её по мойке.', en: 'The camera spots a car and follows it through.' } },
        { h: { ru: 'Помыли', en: 'Washed' }, p: { ru: 'Несколько наблюдений складываются в один визит.', en: 'Several sightings add up to one visit.' } },
        { h: { ru: 'Непонятно', en: 'Not sure' }, p: { ru: 'Спорный случай уходит оператору. Последнее слово за ним.', en: 'A doubtful case goes to the operator, who has the last word.' } },
        { h: { ru: 'Видно всё', en: 'All in view' }, p: { ru: 'Визиты и загрузка боксов на одной панели, с телефона тоже.', en: 'Visits and busy bays on one panel, on your phone as well.' } },
      ],
    },
    mine: { ru: 'Панель, сервер и обработка видео. Новую версию распознавания можно проверить и, если стало хуже, откатить.', en: 'The panel, the server and the video processing. A new recognition model can be tested, and rolled back if it does worse.' },
    note: { ru: 'Это стенд. Автоматический учёт пока выключен: сначала система должна доказать, что не ошибается на настоящих камерах.', en: 'This is a test bench. Automatic counting is off for now: first the system has to prove itself on real cameras.' },
    yours: {
      h: { ru: 'Камеры у вас уже висят?', en: 'Already have cameras up?' },
      p: { ru: 'Сейчас они только записывают. А могли бы отвечать на вопросы о вашем деле.', en: 'Right now they only record. They could be answering questions about your business.' },
    },
    stack: ['React', 'TypeScript', 'FastAPI', 'ONNX'],
    state: { shelf: 'making', text: { ru: 'Испытательный стенд', en: 'Test bench' } },
    code: card('smartwash'),
    room: { kind: 'house', id: 'wash' },
    color: '#2b4fc4',
    order: ['what', 'how', 'note', 'mine', 'facts'],
    seo: {
      title: { ru: 'SmartWash: камеры на автомойке | Самандар', en: 'SmartWash: cameras at a car wash | Samandar' },
      description: {
        ru: 'Видеоаналитика для автомойки: камеры замечают машины, панель показывает, какие боксы заняты, спорное решает человек. Пока это стенд.',
        en: 'Video analytics for a car wash: cameras piece visits together, a panel shows busy bays, a person settles doubtful cases. A test bench for now.',
      },
    },
  },
  {
    no: 43,
    slug: 'carsuperapp',
    name: 'CarSuperApp',
    hook: { ru: 'Мастер чинит, система помнит', en: 'Mechanics fix, the system remembers' },
    line: { ru: 'Рабочее место автосервиса: запись, работы, клиенты.', en: 'Everything a garage runs on: bookings, jobs, customers.' },
    inside: { ru: 'Всё, что обычно живёт в тетради приёмщика и в телефоне мастера, собрано в одном окне.', en: 'Whatever usually lives in the front desk’s notebook and the mechanic’s phone sits in one window.' },
    who: { ru: 'Для мастерской на два подъёмника и для сети с филиалами.', en: 'For a workshop with two lifts and for a chain with branches.' },
    how: {
      form: 'ticket',
      h: { ru: 'Одна машина, один заказ', en: 'One car, one order' },
      items: [
        { h: { ru: 'Записали', en: 'Booked' }, p: { ru: 'Клиент, машина и время встали в расписание.', en: 'Customer, car and time are on the schedule.' } },
        { h: { ru: 'Приняли', en: 'Checked in' }, p: { ru: 'Открыли заказ-наряд, приложили фото.', en: 'The work order is open, photos attached.' } },
        { h: { ru: 'Сделали', en: 'Done' }, p: { ru: 'Работы, оплата и документы лежат там же.', en: 'Jobs, payment and paperwork sit in the same place.' } },
        { h: { ru: 'Записано навсегда', en: 'On the record' }, p: { ru: 'Журнал действий только пополняется. Задним числом ничего не поправить.', en: 'The log only grows. Nobody can quietly change the past.' } },
      ],
    },
    mine: { ru: 'Устройство системы, сервер и приложение, которое открывается с телефона и не гаснет без интернета.', en: 'The structure of the system, the server, and an app that opens on a phone and copes without internet.' },
    note: { ru: 'Одна мастерская не увидит данные другой. Это проверяют тесты на настоящей базе.', en: 'One garage can’t see another’s data. Tests on a real database confirm it.' },
    yours: {
      h: { ru: 'Запись, заказы, филиалы', en: 'Bookings, orders, branches' },
      p: { ru: 'Если ваш день состоит из этого, похожую систему можно собрать и для салона, и для ремонта техники.', en: 'If that’s your day, I can build something similar for a salon or a repair shop.' },
    },
    stack: ['Next.js', 'NestJS', 'PostgreSQL'],
    state: { shelf: 'making', text: { ru: 'В разработке', en: 'In development' } },
    code: card('carsuperapp'),
    room: { kind: 'cover', id: 'carsuper' },
    color: '#d9620f',
    order: ['what', 'how', 'mine', 'note', 'facts'],
    seo: {
      title: { ru: 'CarSuperApp: автосервис в одном окне | Самандар', en: 'CarSuperApp: run a garage in one window | Samandar' },
      description: {
        ru: 'Система для автосервисов Узбекистана: запись, заказ-наряды, фото, оплата и филиалы в одном окне. Что внутри и что сделал Самандар.',
        en: 'A system for car workshops in Uzbekistan: bookings, work orders, photos, payments and branches in one window. Built by Samandar.',
      },
    },
  },
  {
    no: 44,
    slug: 'ttyl',
    name: 'TTYL',
    hook: { ru: 'Переписка компании остаётся в компании', en: 'What the team says stays with the team' },
    line: { ru: 'Чат и файлы компании на её собственных серверах.', en: 'A company’s chat and files on its own servers.' },
    inside: { ru: 'С виду это обычный рабочий чат с задачами. Только стоит он у самой компании.', en: 'It looks like any work chat with tasks. The difference is that the company hosts it.' },
    who: { ru: 'Для компаний, которым нельзя держать данные у чужих.', en: 'For companies that can’t keep their data with someone else.' },
    how: {
      form: 'vault',
      h: { ru: 'Что лежит в сейфе', en: 'What’s in the safe' },
      items: [
        { h: { ru: 'Сообщения', en: 'Messages' }, p: { ru: 'Приходят сразу, без обновления страницы.', en: 'They arrive at once, no refreshing.' } },
        { h: { ru: 'Проекты', en: 'Projects' }, p: { ru: 'Задачи рядом с разговором о них.', en: 'Tasks sit next to the talk about them.' } },
        { h: { ru: 'Файлы', en: 'Files' }, p: { ru: 'Хранятся отдельно, открываются по правам.', en: 'Stored apart, opened by permission.' } },
        { h: { ru: 'Журнал', en: 'The log' }, p: { ru: 'Видно, кто и что сделал.', en: 'It shows who did what.' } },
      ],
    },
    mine: {
      ru: 'Одиннадцать месяцев вёл продукт и проекты, отвечал за техническую часть, писал модули и принимал выпуски.',
      en: 'For eleven months I ran the product and projects, led the technical side, wrote modules and signed off releases.',
    },
    note: { ru: 'Код закрыт, поэтому рассказываю только об устройстве.', en: 'The code is private, so I only describe how it is built.' },
    yours: {
      h: { ru: 'Где лежат ваши данные?', en: 'Where does your data live?' },
      p: { ru: 'Если ответ важен, решим это до первой строчки кода: свой сервер, облако или то и другое.', en: 'If the answer matters, we’ll settle it before the first line of code: your server, the cloud or both.' },
    },
    stack: ['NestJS', 'Next.js', 'PostgreSQL', 'Redis'],
    state: { shelf: 'closed', text: { ru: 'Закрытая платформа', en: 'Private platform' } },
    code: card('ttyl-platform'),
    room: { kind: 'cover', id: 'ttyl' },
    color: '#2f93a1',
    order: ['how', 'what', 'mine', 'facts', 'note'],
    seo: {
      title: { ru: 'TTYL: чат и файлы на своих серверах | Самандар', en: 'TTYL: team chat on your own servers | Samandar' },
      description: {
        ru: 'Платформа для команды: чаты, задачи и файлы на собственных серверах компании. Самандар одиннадцать месяцев вёл продукт и разработку.',
        en: 'A team platform: chat, tasks and files on the company’s own servers. Samandar led product and engineering for eleven months.',
      },
    },
  },
];

/** Пустая ячейка автомата. Она ждёт дело посетителя. */
export const EMPTY_NO = 32;

export const work = (slug: string): Work => {
  const w = works.find((x) => x.slug === slug);
  if (!w) throw new Error(`Нет такой работы: ${slug}`);
  return w;
};

export const nextWork = (w: Work): Work => works[(works.indexOf(w) + 1) % works.length] ?? w;
