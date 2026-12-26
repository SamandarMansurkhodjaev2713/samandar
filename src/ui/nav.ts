import type { SceneId } from '../world/film.ts';
import { $, $$, calm, fine, make } from './dom.ts';
import type { Where } from './where.ts';

/** К какому разделу относится сцена главной страницы: лампа едет туда же, куда вы прокрутили. */
const PART: Partial<Record<SceneId, string>> = { board: 'works', machine: 'works', crew: 'services', services: 'services', steps: 'services', about: 'about', faq: 'questions', yours: 'contact', foot: 'contact' };
const ROOMS: readonly SceneId[] = ['house', 'smile', 'button', 'meeting', 'vr', 'softly', 'klawis', 'photo', 'wash'];

/** Шапка: один прибор на рельсе светит на нужное слово, а табло отвечает на наведение. */
export class Nav {
  private readonly where: Where;
  private readonly lamp = make('div', 'spot', '<i></i><b></b>');
  private hot: HTMLElement | null = null;
  private part: string | null = null;
  private lit: HTMLElement | null = null;
  private x = 0;
  private v = 0;
  private a = 0;
  private w = 0;
  private to = 0;
  private on = false;
  private busy = true;
  private late = 0;
  /** табло занято меню */
  menu = false;

  constructor(where: Where) {
    this.where = where;
    this.lamp.setAttribute('aria-hidden', 'true');
    $('.nav')!.append(this.lamp);
    const link = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>('.nav nav a') : null);
    const point = (a: HTMLElement | null) => {
      if (a === this.hot) return;
      this.hot = a;
      this.aim();
      clearTimeout(this.late);
      this.late = window.setTimeout(() => !this.menu && this.where.answer(this.hot?.dataset.flip ?? null), a ? 80 : 200);
    };
    document.addEventListener('pointerover', (e) => {
      if (e.pointerType === 'mouse') point(link(e));
    });
    document.addEventListener('focusin', (e) => point(link(e)));
    document.addEventListener('focusout', (e) => link(e) && point(null));
    const logo = (e: Event) => {
      const l = e.target instanceof Element ? e.target.closest<HTMLElement>('.logo') : null;
      if (!l || calm.matches || l.classList.contains('sway')) return;
      l.classList.add('sway');
      setTimeout(() => l.classList.remove('sway'), 1200);
    };
    if (fine.matches) document.addEventListener('pointerover', logo);
    addEventListener('resize', () => this.aim());
  }

  /** Новая страница или язык: слова в шапке другие. */
  setup() {
    this.hot = null;
    if (!this.menu) this.where.answer(null);
    const l = $('.logo')!;
    if (!l.firstElementChild) {
      // буквы висят порознь, а читается имя целиком
      const name = l.textContent;
      l.setAttribute('aria-label', name);
      l.innerHTML = [...name].map((ch, i) => `<span aria-hidden="true" style="--i:${i}">${ch}</span>`).join('');
    }
    this.aim();
  }

  /** Сцена под камерой. На типовой странице раздел один и тот же. */
  at(id: SceneId, page: boolean) {
    this.part = page ? null : (PART[id] ?? (ROOMS.includes(id) ? 'works' : null));
    this.aim();
  }

  private aim() {
    const all = $$<HTMLAnchorElement>('.nav nav a'),
      a = this.hot ?? (this.part ? all.find((l) => l.pathname.includes(`/${this.part}/`)) : all.find((l) => l.hasAttribute('aria-current'))) ?? null;
    if (this.lit !== a) {
      this.lit?.classList.remove('lit');
      a?.classList.add('lit');
      this.lit = a;
    }
    // без цели прибор гаснет и ждёт у первого слова
    const rest = (a ?? all[0])?.getBoundingClientRect(),
      on = rest !== undefined && rest.width > 0;
    if (on) {
      const fresh = !this.on;
      if (a || fresh) this.to = rest.left + rest.width / 2;
      if (a) this.lamp.style.setProperty('--w', `${Math.round(rest.width)}`);
      if (fresh) this.x = this.to;
    }
    this.lamp.classList.toggle('on', on);
    this.lamp.classList.toggle('lit', on && a !== null);
    this.on = on;
    this.busy = true;
  }

  frame(dt: number) {
    if (!this.busy) return;
    dt = Math.min(dt, 0.033);
    if (calm.matches) [this.x, this.v, this.a, this.w] = [this.to, 0, 0, 0];
    else {
      // тележка на пружине, а прибор под ней качается как маятник
      const f = (this.to - this.x) * 210 - this.v * 22;
      this.v += f * dt;
      this.x += this.v * dt;
      this.w += (-this.a * 130 - this.w * 7 + f * 0.0016) * dt;
      this.a += this.w * dt;
    }
    this.busy = Math.abs(this.to - this.x) > 0.05 || Math.abs(this.v) > 0.5 || Math.abs(this.a) > 0.002 || Math.abs(this.w) > 0.01;
    this.lamp.style.transform = `translate3d(${this.x.toFixed(2)}px,0,0) rotate(${Math.max(-0.5, Math.min(0.5, this.a)).toFixed(4)}rad)`;
  }
}
