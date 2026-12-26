import { $, $$, make } from './dom.ts';
import type { Deed } from './deeds.ts';

/*
 * Счётчики посещений. Пока номер не задан при сборке, код ничего не грузит и не спрашивает.
 * Cloudflare считает без cookie, поэтому включается сразу. Метрика и Google Analytics только после «Можно».
 */

const METRIKA = Number(import.meta.env.METRIKA_ID) || 0,
  GA = import.meta.env.GA_ID,
  CF = import.meta.env.CF_BEACON,
  KEY = 'samandar:count';

type Goal = 'telegram' | 'github' | 'linkedin' | 'work_link' | 'language' | 'sound' | 'question' | 'brief_ready' | 'brief_copied' | 'scene' | `did_${Deed}`;
type Queue = ((...a: unknown[]) => void) & { a?: unknown[][]; l?: number };

declare global {
  interface Window {
    ym?: Queue;
    dataLayer?: unknown[];
  }
}

const script = (src: string, data: Record<string, string> = {}) => {
  const s = document.createElement('script');
  s.src = src;
  s.async = true;
  Object.assign(s.dataset, data);
  document.head.append(s);
};

/** gtag отличает команды только по объекту arguments, обычный массив он не поймёт. */
const gtag: (...a: unknown[]) => void = function () {
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer?.push(arguments);
};

/** Гость уже ответил? Хранилище бывает закрыто, тогда спрашиваем каждый раз. */
const answer = {
  get: () => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  set: (v: 'yes' | 'no') => {
    try {
      localStorage.setItem(KEY, v);
    } catch {
      /* не запомнили, спросим в другой раз */
    }
  },
};

export class Count {
  private live = false;
  private last = '';
  private readonly seen = new Set<string>();

  constructor() {
    if (CF) script('https://static.cloudflareinsights.com/beacon.min.js', { cfBeacon: JSON.stringify({ token: CF, spa: true }) });
    if (answer.get() === 'yes') this.start();
    document.addEventListener('click', (e) => this.click(e), { capture: true, passive: true });
    document.addEventListener('deed', (e) => this.goal(`did_${(e as CustomEvent<Deed>).detail}`));
    document.addEventListener('brief', () => this.goal('brief_ready'));
  }

  private click(e: Event) {
    const el = e.target instanceof Element ? e.target.closest<HTMLElement>('a[href], button') : null;
    if (!el) return;
    if (el instanceof HTMLAnchorElement) {
      if (el.host === 't.me') this.goal('telegram', { from: this.where(el) });
      else if (el.host === 'github.com') this.goal('github');
      else if (el.host === 'www.linkedin.com') this.goal('linkedin');
      else if (el.origin !== location.origin) this.goal('work_link', { to: el.host + el.pathname });
      else if (el.classList.contains('lang')) this.goal('language', { to: el.lang });
      return;
    }
    if (el.matches('.snd, .sound')) this.goal('sound');
    else if (el.dataset.print) this.goal('question', { id: el.dataset.print });
    else if (el.hasAttribute('data-copy')) this.goal('brief_copied');
    else if (el.dataset.count) this.set(el.dataset.count === 'yes');
  }

  private where(el: Element) {
    return el.closest('#menu') ? 'меню' : el.closest('.foot') ? 'титры' : (el.closest<HTMLElement>('[data-shot]')?.dataset.shot ?? 'страница');
  }

  /** Ответ гостя: с карточки или со страницы «Что сайт о вас знает». */
  set(yes: boolean) {
    answer.set(yes ? 'yes' : 'no');
    $('.count')?.remove();
    if (yes) {
      this.start();
      this.page();
    } else if (this.live) location.reload();
    this.paint();
  }

  private paint() {
    const now = answer.get();
    for (const b of $$('[data-count]')) b.setAttribute('aria-pressed', String(b.dataset.count === now));
    // пока считать нечем, кнопок выбора на странице нет
    for (const x of $$('[data-count-row]')) x.hidden = !(METRIKA || GA);
  }

  private start() {
    if (this.live || !(METRIKA || GA)) return;
    this.live = true;
    if (METRIKA) {
      const q: Queue = (...a) => void (q.a ??= []).push(a);
      q.l = Date.now();
      window.ym ??= q;
      script('https://mc.yandex.ru/metrika/tag.js');
      window.ym(METRIKA, 'init', { defer: true, webvisor: true, clickmap: true, trackLinks: true, accurateTrackBounce: true });
    }
    if (GA) {
      window.dataLayer = [];
      script(`https://www.googletagmanager.com/gtag/js?id=${GA}`);
      gtag('js', new Date());
      gtag('config', GA, { anonymize_ip: true });
    }
  }

  /** Открылась страница: первая или следующая без перезагрузки. */
  page() {
    // что гость печатает в поля, счётчик не записывает
    for (const f of $$('input, textarea')) f.classList.add('ym-disable-keys');
    this.paint();
    if (!this.live || this.last === location.pathname) return;
    if (METRIKA) window.ym?.(METRIKA, 'hit', location.href, { title: document.title, ...(this.last ? { referer: location.origin + this.last } : {}) });
    this.last = location.pathname;
  }

  /** До какой сцены дошли: каждая один раз за посещение. */
  scene(id: string) {
    if (this.seen.has(id)) return;
    this.seen.add(id);
    this.goal('scene', { id });
  }

  goal(name: Goal, params: Record<string, string> = {}) {
    if (!this.live) return;
    if (METRIKA) window.ym?.(METRIKA, 'reachGoal', name, params);
    if (GA) gtag('event', name, params);
  }

  /** Спросить, можно ли считать. Карточка не закрывает страницу и не забирает фокус. */
  ask() {
    if (!(METRIKA || GA) || answer.get() || $('.count')) return;
    const en = document.documentElement.lang === 'en',
      box = make(
        'aside',
        'count',
        en
          ? '<p>May I count this visit? I’d see what gets opened and where people get bored. No names, no typing.</p><p><button type="button" data-count="yes">Go ahead</button><button type="button" data-count="no">Please don’t</button></p>'
          : '<p>Можно посчитать ваш визит? Увижу, что открывают и где становится скучно. Без имён и без того, что вы печатаете.</p><p><button type="button" data-count="yes">Можно</button><button type="button" data-count="no">Не надо</button></p>',
      );
    box.setAttribute('aria-label', en ? 'Visit counter' : 'Счётчик посещений');
    document.body.append(box);
  }
}
