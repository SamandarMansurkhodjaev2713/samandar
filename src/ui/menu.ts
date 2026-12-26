import type { SceneId } from '../world/film.ts';
import type { World } from '../world/world.ts';
import { $, $$, fine } from './dom.ts';
import type { Where } from './where.ts';

const FLOOR = '#menu .cab a[data-peek]';

/** Меню: грузовой лифт. Слева панель этажей, справа проём: навели на этаж, и он приехал. Нажали, и вы уже там. */
export class Menu {
  open = false;
  private readonly world: World;
  private readonly where: Where;
  private back: Element | null = null;
  private row: HTMLAnchorElement | null = null;
  private late = 0;
  /** палец ведут по этажам */
  private slide: { id: number; from: HTMLElement } | null = null;
  private drawn = '';
  onToggle: (open: boolean) => void = () => {};
  /** какой этаж выбрали: дом в шапке зажигает то же окно */
  onFloor: (id: SceneId | null) => void = () => {};
  /** подтянуть кусок мира для этажа */
  fetch: (id: SceneId) => void = () => {};

  constructor(world: World, where: Where) {
    this.world = world;
    this.where = where;
    const box = $('#menu')!,
      row = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLAnchorElement>(FLOOR) : null);
    addEventListener('keydown', (e) => this.key(e));
    box.addEventListener('pointerover', (e) => {
      const a = row(e.target);
      if (a && e.pointerType === 'mouse') this.point(a, 90);
    });
    box.addEventListener('focusin', (e) => {
      const a = row(e.target);
      if (a) this.point(a, 0);
    });
    box.addEventListener('pointerdown', (e) => {
      const a = row(e.target);
      if (!a || e.button) return;
      this.point(a, 0);
      if (e.pointerType !== 'mouse') {
        this.slide = { id: e.pointerId, from: a };
        // палец свободен: событие приходит туда, где он сейчас
        if (a.hasPointerCapture(e.pointerId)) a.releasePointerCapture(e.pointerId);
      }
    });
    box.addEventListener('pointermove', (e) => {
      if (this.slide?.id !== e.pointerId) return;
      const a = row(document.elementFromPoint(e.clientX, e.clientY));
      if (a) this.point(a, 0);
    });
    box.addEventListener('pointerup', (e) => {
      const s = this.slide;
      this.slide = null;
      if (s?.id !== e.pointerId) return;
      const a = row(document.elementFromPoint(e.clientX, e.clientY));
      // отпустили на другом этаже: браузер такое нажатием не считает
      if (a && a !== s.from) a.click();
    });
    box.addEventListener('pointercancel', () => (this.slide = null));
    box.addEventListener('dragstart', (e) => e.preventDefault());
    box.addEventListener('contextmenu', (e) => this.slide && e.preventDefault());
    box.addEventListener('click', (e) => {
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a') : null;
      if (!a) return;
      if (a.matches('.port') && !a.href) return this.set(false);
      if (e.metaKey || e.ctrlKey || e.shiftKey || !this.row || a.href !== this.row.href) return;
      const g = this.world.gate;
      g.hold = true;
      // остаётся одно выбранное слово: тексты меню и новой страницы не встречаются
      box.classList.add('gone');
      if (a.pathname !== location.pathname) return;
      // эта страница уже открыта: встаём в её начало прямо из проёма
      e.preventDefault();
      e.stopPropagation();
      void g.arrived().then(() => {
        scrollTo({ top: 0, behavior: 'instant' });
        this.world.scroll(0, true);
        this.set(false);
        this.land();
        this.world.travel(this.world.still ? 0.01 : 0.9);
      });
    });
    box.addEventListener('input', () => this.find());
    addEventListener('resize', () => this.collect());
  }

  private key(e: KeyboardEvent) {
    if (!this.open) return;
    const find = $<HTMLInputElement>('#menu input')!,
      here = document.activeElement as HTMLElement | null;
    if (e.key === 'Escape') {
      if (find.value) {
        find.value = '';
        this.find();
        return;
      }
      this.set(false);
      $('.mb')?.focus();
      return;
    }
    const seen = (l: HTMLElement[]) => l.filter((a) => a.offsetParent !== null),
      rows = seen($$(FLOOR));
    if (e.key === 'Tab') {
      const all = [$('.mb')!, ...seen($$('#menu .cab :is(a, input)'))],
        i = all.indexOf(here!);
      e.preventDefault();
      all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const i = rows.indexOf((here && rows.includes(here as HTMLAnchorElement) ? here : this.row) as HTMLAnchorElement),
        n = i < 0 ? (e.key === 'ArrowDown' ? 0 : rows.length - 1) : (i + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
      e.preventDefault();
      rows[n]?.focus();
    } else if (e.key === 'Enter' && here === find) {
      e.preventDefault();
      if (find.value) this.row?.click();
    } else if (e.key.length === 1 && /[\p{L}\p{N}]/u.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey && find.offsetParent && here !== find) find.focus();
  }

  /** Поиск этажа: по номеру, по названию и по подсказке. */
  private find() {
    const input = $<HTMLInputElement>('#menu input')!,
      q = input.value.trim().toLowerCase(),
      rows = $$<HTMLAnchorElement>(FLOOR),
      hit = (a: HTMLAnchorElement) => (/^\d+$/.test(q) ? (a.dataset.no ?? '').startsWith(q) : `${a.textContent} ${a.dataset.say} ${a.dataset.flip}`.toLowerCase().includes(q));
    let first: HTMLAnchorElement | null = null;
    for (const a of rows) {
      const ok = !q || hit(a);
      a.classList.toggle('off', !ok);
      if (ok && q) first ??= a;
    }
    if (first) this.point(first, 0);
    else if (q) this.say(input.dataset.none!, '');
    else if (this.row) this.caption(this.row);
  }

  private say(name: string, hint: string) {
    const f = $('#menu .floor')!;
    f.firstElementChild!.textContent = name;
    f.lastElementChild!.textContent = hint;
  }
  private caption(a: HTMLElement) {
    this.say(a.querySelector('b')?.textContent ?? a.textContent, a.dataset.say ?? '');
  }

  /** Выбрали этаж. Мельком задетые строки лифт не гоняют. */
  private point(a: HTMLAnchorElement, ms: number) {
    if (!this.open || a === this.row) return clearTimeout(this.late);
    clearTimeout(this.late);
    if (ms) {
      this.late = window.setTimeout(() => this.point(a, 0), ms);
      return;
    }
    const rows = $$(FLOOR),
      id = a.dataset.peek as SceneId,
      down = !this.row || rows.indexOf(a) > rows.indexOf(this.row);
    this.row?.classList.remove('now');
    a.classList.add('now');
    this.row = a;
    $('#menu .cab')!.classList.add('sel');
    $<HTMLAnchorElement>('#menu .port')!.href = a.href;
    this.caption(a);
    this.where.answer(a.dataset.flip ?? null);
    this.fetch(id);
    this.world.gate.go(id, down);
    this.onFloor(id);
  }

  /** Страница этой сцены открывается прямо из проёма: ждём, пока лифт доедет. */
  meet(to: SceneId): Promise<void> | null {
    const g = this.world.gate;
    return g.hold && this.row?.dataset.peek === to ? g.arrived() : null;
  }

  /** Новая страница на месте: проём отдаёт сцену ей. */
  land() {
    const g = this.world.gate;
    if (g.shown === null && !g.hold) return;
    g.land();
    this.world.snap = true;
    this.row = null;
  }

  set(open: boolean) {
    if (open === this.open) return;
    this.open = open;
    const menu = $('#menu')!,
      b = $('.mb')!,
      g = this.world.gate;
    clearTimeout(this.late);
    if (open) {
      menu.classList.remove('gone');
      this.back = document.activeElement;
      this.reset();
      this.collect();
    }
    b.setAttribute('aria-expanded', String(open));
    menu.classList.toggle('open', open);
    menu.inert = !open;
    // страницу под меню закрывают aria-modal и ловушка фокуса: inert на ней пересчитывал бы тысячу элементов в первом же кадре
    if (open) document.documentElement.classList.add('menu');
    this.world.menu = g.open = open;
    this.where.answer(null);
    if (open) g.hold = false;
    else if (!g.hold) {
      g.go(null, false);
      this.row = null;
    }
    if (!open && this.back instanceof HTMLElement && this.back !== b) this.back.focus({ preventScroll: true });
    this.onToggle(open);
  }

  /** Разметка новой страницы или меню открыли заново: ни один этаж не выбран. */
  private reset() {
    const f = $('#menu .floor')!,
      input = $<HTMLInputElement>('#menu input')!;
    for (const a of $$(FLOOR)) a.classList.remove('now', 'off');
    $('#menu .cab')!.classList.remove('sel');
    $('#menu .port')!.removeAttribute('href');
    input.value = '';
    this.row = null;
    this.say(f.dataset.pick!, (fine.matches ? f.dataset.hover : f.dataset.touch) ?? '');
  }

  /** Где на экране проём: его место задаёт вёрстка. */
  collect() {
    const p = $('#menu .port');
    if (p) this.world.gate.fit(p.getBoundingClientRect(), innerWidth, innerHeight);
  }

  frame() {
    const g = this.world.gate,
      on = this.open || g.k > 0,
      key = on ? `${g.k.toFixed(3)}:${g.jolt.toFixed(1)}` : '';
    if (key === this.drawn) return;
    this.drawn = key;
    const menu = $('#menu')!;
    menu.classList.toggle('on', on);
    if (!on) menu.classList.remove('gone');
    // страница возвращается, когда проём снова показывает её сцену
    if (!this.open && g.home) document.documentElement.classList.remove('menu');
    if (!on) return;
    const out = 1 - g.edge,
      tall = this.world.ctx.phone;
    $('#menu .cab')!.style.transform = tall ? `translate3d(0,${(out * (g.port.b + 64 > innerHeight ? 64 : innerHeight + 64 - g.port.b) + g.jolt).toFixed(1)}px,0)` : `translate3d(${(-out * (g.port.l + 64)).toFixed(1)}px,${g.jolt.toFixed(1)}px,0)`;
    $('#menu .floor')!.style.transform = `translate3d(0,${(out * (innerHeight + 64 - g.port.b) + g.jolt).toFixed(1)}px,0)`;
  }
}
