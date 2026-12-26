/** Обёртка страницы: шапка, меню и подвал живут всё время, при переходе меняется только <main>. */
import { cabin, credits, links, me, nav, outro, takes, ui } from '../content/site.ts';
import { SCENES } from '../content/scenes.ts';
import type { Text } from '../content/text.ts';
import type { SceneId } from '../world/film.ts';
import { works } from '../content/works.ts';
import { head } from './head.ts';
import { cta, esc, out, raw, say, telegram } from './html.ts';
import type { Ctx, Page, Scene } from './types.ts';

/** Как называется место на табло в шапке. Не длиннее одиннадцати знаков. */
const PLACE: Partial<Record<Scene | string, Text>> = {
  hero: { ru: 'Павильон', en: 'The set' },
  roof: { ru: 'Крыша', en: 'Roof' },
  house: { ru: 'Дом', en: 'House' },
  photo: { ru: 'LoFi Cam', en: 'LoFi Cam' },
  board: { ru: 'Числа', en: 'Numbers' },
  machine: { ru: 'Автомат', en: 'Machine' },
  crew: { ru: 'Группа', en: 'Crew' },
  services: { ru: 'Услуги', en: 'Services' },
  steps: { ru: 'Метки', en: 'Marks' },
  about: { ru: 'Обо мне', en: 'About' },
  faq: { ru: 'Вопросы', en: 'Questions' },
  yours: { ru: 'Ваше имя', en: 'Your name' },
  foot: { ru: 'Титры', en: 'Credits' },
};
export const place = (id: Scene | string, c: Ctx) => {
  const own = PLACE[id];
  if (own) return own[c.lang];
  return (works.find((w) => w.room.id === id)?.name ?? '').replace(/[¡!]/g, '');
};

const light = (hex: string) => {
  const n = parseInt(hex.slice(1), 16),
    f = (v: number) => ((v / 255 + 0.055) / 1.055) ** 2.4;
  return 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
};

/** Дом в кнопке меню: горит окно, у которого вы сейчас. */
const icon = () => {
  const win = (id: string, x: number, y: number, w: number) => `<rect class="w" data-w="${id}" x="${x}" y="${y}" width="${w}" height="7"/>`;
  return `<svg viewBox="0 0 44 40" aria-hidden="true"><path class="roof" d="M5 8V2h4v6zm6 0V2h4v6zm6 0V2h4v6zm6 0V2h4v6zm6 0V2h4v6z"/><path class="b" d="M3 9h34v31H3z"/>${win('klawis', 5, 11, 7)}${win('softly', 13, 11, 7)}${win('vr', 21, 11, 5)}${win('meeting', 27, 11, 8)}${win('smile', 5, 20.5, 10)}${win('empty', 16, 20.5, 9)}${win('button', 26, 20.5, 9)}${win('server', 5, 30, 6)}${win('photo', 12, 30, 9)}${win('wash', 22, 30, 13)}<path class="roof m" data-w="machine" d="M39 28h5v12h-5z"/></svg>`;
};

/** Кадр картинкой: его видит тот, у кого нет WebGL 2, и поиск. Остальным картинка спрятана и не грузится. */
const stills = (body: string, c: Ctx) =>
  body.replace(/<(section|header|div)( [^>]*?)data-shot="([a-z]+)"([^>]*)>(<div class="pin">)?/g, (all: string, _t: string, _a: string, shot: string) => {
    // у секции может быть своя картинка, когда сцена на странице общая
    const id = /data-still="([a-z]+)"/.exec(all)?.[1] ?? shot,
      alt = SCENES[id === 'pick' ? 'klawis' : (id as SceneId)];
    return `${all}<img class="still" src="${c.file(`/still/${id === 'pick' ? 'klawis' : id}.webp`)}" alt="${alt ? raw(c)(alt) : ''}" width="1600" height="900" loading="lazy" decoding="async">`;
  });

/** Куски без своего кадра лежат на сплошном листе и закрывают мир. */
const sheets = (body: string) => body.replace(/<(section|aside|nav) class="([^"]*)"((?:(?!data-shot)[^>])*)>/g, (all, tag: string, cls: string, rest: string) => (/^(sc|shelf)\b/.test(cls) ? all : `<${tag} class="sheet ${cls}"${rest}>`));

export const layout = (page: Page, c: Ctx): string => {
  const t = say(c),
    r = raw(c),
    color = /data-color="(#[0-9a-f]{6})"/i.exec(page.body)?.[1];
  const here = (path: string) => (page.path.startsWith(path) ? ' aria-current="page"' : '');
  const other = c.lang === 'ru' ? 'en' : 'ru',
    flat = (s: Text) => esc(s[c.lang]);
  const items = nav.map((n, i) => `<a href="${c.url(n.path)}"${here(n.path)} data-flip="${r(n.flip)}"${i === nav.length - 1 ? ' class="slate-s"' : ''}>${t(n.label)}</a>`);
  const lang = `<a class="lang" href="${c.swap}" lang="${other}" hreflang="${other}" aria-label="${r(ui.langLabel)}">${t(ui.langSwitch)}</a>`;
  // этаж в меню: peek это сцена, которую покажет проём
  const PEEK: Record<string, SceneId> = { '/works/': 'machine', '/services/': 'crew', '/about/': 'about', '/questions/': 'faq', '/contact/': 'yours' };
  const floor = (path: string, label: Text, hint: Text, flip: Text, peek: SceneId) =>
    `<li><a href="${c.url(path)}"${path === '/' ? (page.path === '/' ? ' aria-current="page"' : '') : here(path)} data-peek="${peek}" data-flip="${r(flip)}" data-say="${r(hint)}"${peek === 'machine' ? ` data-room="machine" data-name="${r(ui.allWorks)}"` : ''}><i></i><b>${t(label)}</b><span aria-hidden="true">${t(hint)}</span></a></li>`;
  return `<!doctype html>
<html lang="${c.lang}" data-root="${c.file('/')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0a0a0c">
${head(page, c)}
<link rel="icon" href="${c.file('/favicon.svg')}" type="image/svg+xml">
<link rel="apple-touch-icon" href="${c.file('/icon-180.png')}">
<link rel="manifest" href="${c.file('/site.webmanifest')}">
<script>document.documentElement.className='js'</script>
<link rel="stylesheet" href="/src/styles/site.css">
<script type="module" src="/src/main.ts"></script>
</head>
<body data-scene="${page.scene}" data-path="${page.path}" data-place="${esc(page.path === '/' ? '' : place(page.scene, c))}"${color ? ` style="--wall:${color};--on:${light(color) > 0.18 ? '#0a0a0c' : '#f4f1ea'}"` : ''}>
<a class="skip" href="#main" data-swap="skip">${t(ui.skip)}</a>
<div id="stage" aria-hidden="true"></div>
<div id="scrim" aria-hidden="true"><i></i><i></i><i></i></div>
<header class="nav">
<a class="logo" data-swap="logo" href="${c.url('/')}">${t(me.name)}</a>
<p class="where" aria-hidden="true"></p>
<nav data-swap="nav" aria-label="${r(ui.navLabel)}">${items.join('')}</nav>
<button class="snd" type="button" aria-pressed="false" data-swap="snd" data-on="${flat(ui.soundOff)}" data-off="${flat(ui.soundOn)}" aria-label="${flat(ui.soundOn)}"><i></i><i></i><i></i><i></i><b>${t(cabin.sound)}</b></button>
<span class="lg" data-swap="lang">${lang}</span>
<button class="mb" type="button" aria-expanded="false" aria-controls="menu">${icon()}<span class="x" data-swap="mb"><span>${t(ui.menuOpen)}</span><span>${t(ui.menuClose)}</span></span></button>
</header>
<div class="lift" aria-hidden="true"><i></i></div>
<div id="menu" data-swap="menu" role="dialog" aria-modal="true" aria-label="${r(ui.navLabel)}" inert>
<a class="port" tabindex="-1" aria-hidden="true"></a>
<p class="floor" aria-hidden="true" data-pick="${r(cabin.pick)}" data-hover="${r(cabin.hover)}" data-touch="${r(cabin.touch)}"><b></b><span></span></p>
<div class="cab"><ul>${floor('/', ui.home, cabin.home, PLACE.hero!, 'hero')}${nav.map((n) => floor(n.path, n.label, n.hint, n.flip, PEEK[n.path]!)).join('')}</ul>
<div class="stock" role="group" aria-labelledby="stock"><p id="stock">${t(cabin.works)}</p><div class="pins">${works.map((w) => `<a href="${c.url(`/works/${w.slug}/`)}"${here(`/works/${w.slug}/`)} data-peek="${w.room.id}" data-room="${w.room.id}" data-no="${w.no}" data-flip="${esc(place(w.room.id, c))}" data-say="${r(w.hook)}">${esc(w.name)}</a>`).join('')}</div></div>
<p class="desk"><label class="find"><span class="sr">${t(cabin.findLabel)}</span><input type="search" autocomplete="off" spellcheck="false" enterkeyhint="go" placeholder="${r(cabin.find)}" data-none="${r(cabin.none)}"></label>${telegram(c, 'tg')}${lang}</p></div>
</div>
<main id="main" tabindex="-1">
${stills(sheets(page.body), c)}
</main>
<footer class="foot" data-shot="foot" data-swap="foot" data-name="${esc(place('foot', c))}" data-takes="${r({ ru: takes.map((x) => x.ru).join('|'), en: takes.map((x) => x.en).join('|') })}" data-over="${r(outro.over)}" data-fell="${r(outro.fell)}" data-stood="${r(outro.stood)}">
<div class="f1"><div class="fs"><p class="big">${t(takes[0]!)}</p>
<div class="fr"><p class="hint">${t(outro.hint)}</p><button class="ghost" type="button" data-act="push" data-push="${r(outro.push)}" data-calm="${r(outro.calm)}" data-back="${r(outro.back)}">${t(outro.push)}</button>${cta(c)}</div></div></div>
${page.path === '/' ? `<dl class="roll">${credits.map((x) => `<div${x.deed ? ` data-deed="${x.deed}" hidden` : ''}><dt>${t(x.role)}</dt><dd>${t(x.name)}</dd></div>`).join('')}</dl>\n` : ''}<div class="f3"><div class="fx">
<h2 data-own="${r(outro.h)}" data-guest="${r(outro.hName)}">${t(outro.h)}</h2>
<p class="fp" data-own="${r(outro.p)}" data-guest="${r(outro.pName)}">${t(outro.p)}</p>
<p class="row">${cta(c, 'big')}<button class="ghost" type="button" data-act="again">${t(outro.again)}</button></p>
<p class="fl">${telegram(c, 'l')}${out(c, links.github, { ru: 'GitHub', en: 'GitHub' }, 'l')}${out(c, links.linkedin, { ru: 'LinkedIn', en: 'LinkedIn' }, 'l')}</p>
<p class="fl">${nav.map((n) => `<a href="${c.url(n.path)}">${t(n.label)}</a>`).join('')}<a href="${c.url('/privacy/')}">${t({ ru: 'Данные', en: 'Privacy' })}</a></p>
<p class="fm">${t(me.name)}, ${t(me.role).toLowerCase()}. ${t(me.city)}</p>
</div></div></footer>
<p class="sr" role="status" id="live"></p>
<noscript><p class="nojs">${t(ui.no3d)}</p></noscript>
</body>
</html>
`;
};
