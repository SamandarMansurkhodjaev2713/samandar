import type { World } from '../world/world.ts';
import { $, $$, live } from './dom.ts';
import type { Sound } from './sound.ts';

/** Строки о человеке это дорожки пластинки: нажали, и игла едет туда; играет дорожка, и горит её строка. */
export class Sleeve {
  private readonly world: World;
  private rows: { el: HTMLElement; b: HTMLElement | null; dot: HTMLElement | null }[] = [];
  private now = -1;
  /** строка, до которой дочитали: игла поедет за ней, но не чаще раза в секунду */
  private want = -1;
  private rested = 0;
  private hint: HTMLElement | null = null;

  constructor(world: World, sound: Sound) {
    this.world = world;
    const d = world.deck;
    d.sound = (n, p, row) => (n === 'bead' ? sound.note(((row ?? 0) + 0.5) * 0.2056 + 0.4, p) : sound.play(n, p));
    // игла перескочила на странице 404: говорим, куда она попала
    d.onLand = (k) => {
      const li = $$('.jump li')[k];
      if (!li) return;
      for (const x of $$('.jump li')) x.classList.toggle('hit', x === li);
      const say = $('.jump')?.dataset.say ?? '{name}';
      live(say.replace('{name}', li.querySelector('b')?.textContent ?? ''));
    };
    document.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-track] button, [data-leap]') : null;
      if (!b) return;
      if ('leap' in b.dataset) return d.push(-14);
      const k = Number(b.closest<HTMLElement>('[data-track]')!.dataset.track);
      d.drop(k % 3);
      this.want = -1;
    });
  }

  /** Новая страница. */
  setup() {
    this.rows = $$('#main [data-track]').map((el) => ({ el, b: el.querySelector<HTMLElement>('button'), dot: el.querySelector<HTMLElement>('i') }));
    this.now = this.want = -1;
    this.hint = $('.spin');
    this.world.deck.stuck = $('[data-leap]') !== null;
    this.world.deck.words();
  }

  /** Дочитали до строки: игла идёт следом. */
  read(el: HTMLElement) {
    this.want = Number(el.dataset.track);
  }

  frame(dt: number) {
    const d = this.world.deck,
      two = this.rows.length > 3,
      now = this.world.now;
    // к стороне Б пластинку переворачивают по дороге: на телефоне раньше, пока между сторонами пусто
    d.side = two && now.id === 'about' && (now.near === 2 || (now.then === 2 && now.t > (this.world.ctx.phone ? 0.28 : 0.6))) ? 1 : 0;
    if (!d.group.visible || !this.rows.length) return;
    this.rested += dt;
    if (this.want >= 0) {
      const side = this.want > 2 ? 1 : 0;
      d.after180 = this.want % 3;
      if (!d.busy && d.up === side && d.playing && !d.held && this.rested > 0.9) {
        if (d.track !== this.want % 3) d.drop(this.want % 3);
        this.want = -1;
        this.rested = 0;
      }
    }
    const k = d.track + (two ? d.up * 3 : 0);
    if (k !== this.now) {
      for (const [i, r] of this.rows.entries()) {
        r.el.classList.toggle('play', i === k);
        r.b?.setAttribute('aria-pressed', String(i === k));
        if (r.dot) r.dot.style.transform = '';
      }
      this.now = k;
    }
    const dot = this.rows[k]?.dot;
    if (dot && !d.still) dot.style.transform = `scale(${(0.8 + d.beat * 0.9).toFixed(3)})`;
    this.hint?.classList.toggle('done', d.spun);
  }
}
