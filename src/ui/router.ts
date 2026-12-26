import type { Cut, SceneId } from '../world/film.ts';
import type { World } from '../world/world.ts';
import { $, $$, calm, live, wait } from './dom.ts';

const SWAP = '[data-swap]';

interface Move {
  y?: number;
  push?: boolean;
  cut?: Cut;
  /** камера уже стоит в комнате: страницу меняем сразу, отъезд столько секунд */
  now?: number;
}

/** Переходы между страницами: мир не гаснет, камера летит или прячет склейку, меняется только текст. */
export class Router {
  busy = false;
  before: () => void = () => {};
  after: (path: string) => void = () => {};
  /** нажатие забрал автомат: работа выпадет коробкой */
  take: (a: HTMLAnchorElement) => boolean = () => false;
  /** какой склейкой закрыть переход */
  cut: (to: SceneId, link: Element | null) => Cut = () => 'flaps';
  /** сцена страницы уже стоит в проёме меню: когда лифт доедет, переход почти закончен */
  meet: (to: SceneId) => Promise<void> | null = () => null;
  private readonly world: World;
  private readonly docs = new Map<string, Promise<Document>>();
  private queue: { url: URL; o: Move } | null = null;
  /** чей текст сейчас на экране: адрес может уйти вперёд, если «Назад» нажали посреди перехода */
  private at = location.pathname;

  constructor(world: World) {
    this.world = world;
    history.scrollRestoration = 'manual';
    // значок сайта задан коротким путём, а адрес страницы меняется без перезагрузки
    for (const l of $$<HTMLLinkElement>('link[rel~=icon]')) l.setAttribute('href', l.href);
    document.addEventListener('click', (e) => {
      const a = this.link(e);
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      const url = new URL(a.href);
      if (url.pathname === location.pathname) {
        e.preventDefault();
        this.before();
        if (url.hash) this.anchor(url.hash);
        else scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
        return;
      }
      e.preventDefault();
      if (this.take(a)) return;
      void this.go(url, a);
    });
    const warm = (e: Event) => {
      const a = this.link(e);
      if (a) void this.load(new URL(a.href)).catch(() => {});
    };
    document.addEventListener('pointerover', warm, { passive: true });
    document.addEventListener('focusin', warm);
    document.addEventListener('touchstart', warm, { passive: true });
    addEventListener('popstate', (e) => {
      const y = (e.state as { y?: number } | null)?.y ?? 0;
      void this.go(new URL(location.href), null, { y, push: false });
    });
    let t = 0;
    addEventListener(
      'scroll',
      () => {
        clearTimeout(t);
        t = window.setTimeout(() => !this.busy && history.replaceState({ y: scrollY }, ''), 160);
      },
      { passive: true },
    );
  }

  private link(e: Event) {
    const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null;
    if (!a || a.target || a.origin !== location.origin || a.hasAttribute('download')) return null;
    return a;
  }

  anchor(hash: string) {
    const el = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (!el) return;
    el.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' });
    if (!el.hasAttribute('tabindex')) el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }

  /** Подтянуть страницу заранее. */
  warm(href: string) {
    void this.load(new URL(href)).catch(() => {});
  }

  private load(url: URL) {
    const key = url.pathname;
    let p = this.docs.get(key);
    if (!p) {
      p = fetch(key).then(async (r) => {
        if (!r.ok && r.status !== 404) throw new Error(String(r.status));
        return new DOMParser().parseFromString(await r.text(), 'text/html');
      });
      this.docs.set(key, p);
      p.catch(() => this.docs.delete(key));
    }
    return p;
  }

  async go(url: URL, link: Element | null = null, o: Move = {}) {
    if (this.busy) {
      this.queue = { url, o };
      return;
    }
    this.busy = true;
    this.before();
    let push = o.push ?? true,
      y = o.y ?? 0;
    const fresh = push,
      root = document.documentElement;
    if (push) history.replaceState({ y: scrollY }, '');
    root.classList.add('leaving');
    let doc: Document;
    try {
      doc = await Promise.race([this.load(url), wait(9000).then(() => Promise.reject(new Error('долго')))]);
    } catch {
      location.href = url.href;
      return;
    }
    const to = (doc.body.dataset.scene ?? 'hero') as SceneId,
      met = o.cut ? null : this.meet(to),
      cut = o.cut ?? (met ? 'none' : this.cut(to, link)),
      w = this.world;
    if (met) await met;
    else if (cut === 'none') await wait(calm.matches || o.now ? 0 : 300);
    else {
      // из коробки: экран уже закрыт её цветом
      const box = cut === 'box';
      // назад человек уже был: возвращаем его вдвое быстрее
      const len = calm.matches ? 0.5 : fresh ? 1.25 : 0.9;
      w.travel(len, calm.matches ? 'print' : cut, true, box ? 0.5 : 0);
      await wait(box ? 60 : len * 530);
    }
    // пока экран закрыт, могли нажать «Назад»: адрес уже другой, поэтому открываем ту страницу
    const back = this.queue as { url: URL; o: Move } | null;
    if (back?.o.push === false) {
      const other = await this.load(back.url).catch(() => null);
      if (!other) {
        location.reload();
        return;
      }
      this.queue = null;
      [url, doc, push, y] = [back.url, other, false, back.o.y ?? 0];
    }
    if (push) history.pushState({ y: 0 }, '', url.href);
    this.swap(doc);
    this.at = url.pathname;
    scrollTo({ top: y, behavior: 'instant' });
    if (!y && url.hash) document.getElementById(decodeURIComponent(url.hash.slice(1)))?.scrollIntoView({ behavior: 'instant' });
    this.after(url.pathname);
    w.scroll(scrollY, true);
    if (cut === 'none') w.travel(calm.matches ? 0.01 : met ? 0.9 : (o.now ?? 1.6));
    else {
      w.snap = true;
      w.release();
    }
    await wait(met ? 160 : cut === 'none' ? 350 : 420);
    root.classList.remove('leaving');
    $('#main')!.focus({ preventScroll: true });
    live(document.title);
    this.busy = false;
    const q = this.queue;
    this.queue = null;
    if (q && q.url.pathname !== this.at) void this.go(q.url, null, q.o);
  }

  private swap(doc: Document) {
    const root = document.documentElement;
    document.title = doc.title;
    root.lang = doc.documentElement.lang;
    root.dataset.root = doc.documentElement.dataset.root ?? './';
    for (const k of ['scene', 'path', 'place']) document.body.dataset[k] = doc.body.dataset[k] ?? '';
    document.body.style.cssText = doc.body.style.cssText;
    for (const q of ['link[rel=canonical]', 'meta[name=description]']) {
      const a = $(q),
        b = $(q, doc);
      if (a && b) for (const n of ['href', 'content']) if (b.hasAttribute(n)) a.setAttribute(n, b.getAttribute(n)!);
    }
    for (const el of $$(SWAP)) {
      const n = $(`[data-swap="${el.dataset.swap!}"]`, doc);
      if (!n) continue;
      const keep = ['class', 'inert', 'aria-pressed', 'aria-expanded'];
      for (const at of [...n.attributes]) if (!keep.includes(at.name)) el.setAttribute(at.name, at.value);
      el.innerHTML = n.innerHTML;
    }
    $('#main')!.innerHTML = $('#main', doc)!.innerHTML;
  }
}
