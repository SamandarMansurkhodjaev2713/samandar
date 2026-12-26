import type { News } from '../world/dark.ts';
import type { World } from '../world/world.ts';
import { $, $$, live } from './dom.ts';
import type { BathWord } from './grips/bath.ts';
import type { Sound } from './sound.ts';

const WORDS: Record<BathWord, readonly [string, string]> = {
  rock: ['Покачать', 'Rock it'],
  hang: ['Повесить', 'Hang it up'],
  ask: ['Спросить', 'Ask'],
  light: ['Белый свет', 'White light'],
  red: ['Красный свет', 'Red light'],
};

/** Тёмная комната со стороны страницы: вопросы, кнопки, слова для диктора и свой вопрос. В мир уходит только короткий ответ. */
export class Bath {
  private readonly world: World;
  private readonly sound: Sound;
  private last = 0;
  private timer = 0;
  private turn = 0;

  constructor(world: World, sound: Sound) {
    this.world = world;
    this.sound = sound;
    world.dark.on = (n) => this.tell(n);
    world.dark.sound = (n, p) => sound.play(n, p);
    document.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-do]') : null;
      if (b && b.getAttribute('aria-disabled') !== 'true') this.act(b.dataset.do!);
    });
    // вопрос открыли: его лист ложится в ванночку
    document.addEventListener(
      'toggle',
      (e) => {
        const d = e.target;
        if (d instanceof HTMLDetailsElement && d.open && d.dataset.print) this.ask(d);
      },
      true,
    );
    document.addEventListener('submit', (e) => {
      const f = e.target as HTMLFormElement;
      if (!('mine' in f.dataset)) return;
      e.preventDefault();
      this.own(f);
    });
  }

  word = (k: BathWord) => WORDS[k][document.documentElement.lang === 'en' ? 1 : 0];

  private ask(el: HTMLElement) {
    this.world.dark.ask(el.dataset.print!, el.dataset.pic, el.dataset.q);
  }

  /** Вошли в тёмную комнату. */
  enter() {
    const d = $('.qa details[open]');
    if (d?.dataset.print) this.ask(d);
    this.paint();
  }

  /** Страницу листают: снимок меняется не чаще раза в 0,8 с, чтобы вода успевала. */
  pass(el: HTMLElement) {
    clearTimeout(this.timer);
    this.timer = window.setTimeout(
      () => {
        this.last = performance.now();
        if (el.isConnected) this.ask(el);
      },
      Math.max(0, 800 - (performance.now() - this.last)),
    );
  }

  /** Коснулись листа со знаком вопроса: комната сама задаёт следующий. */
  pick = () => {
    const d = $$<HTMLDetailsElement>('.qa details'),
      next = d.find((x) => !x.open && !('seen' in x.dataset)) ?? d.find((x) => !x.open);
    if (next) {
      next.open = true;
      return;
    }
    const all = $$('.print[data-print]');
    if (all.length) this.ask(all[this.turn++ % all.length]!);
  };

  private act(what: string) {
    const d = this.world.dark;
    if (what === 'rock') {
      d.rock();
      this.sound.play('splash', 0.5);
    } else if (what === 'light') d.flip();
    else if (d.fogged) d.renew();
    else d.hang();
  }

  private own(f: HTMLFormElement) {
    const i = f.elements.namedItem('own') as HTMLInputElement,
      text = i.value.trim().replace(/\s+/g, ' ');
    if (!text) return i.focus();
    const box = $('.sent', f)!;
    $('.msg', f)!.textContent = text;
    box.hidden = false;
    this.world.dark.ask(text, '', f.dataset.mine);
    live(f.dataset.done!);
  }

  private tell(n: News) {
    const box = $('.tools');
    this.paint();
    if (!box) return;
    if (n === 'ready') live(box.dataset.ready!);
    if (n === 'hung') live(box.dataset.hung!);
    if (n === 'fog') live(box.dataset.fog!);
    for (const d of $$<HTMLDetailsElement>('.qa details[open]')) d.dataset.seen = '';
  }

  /** Кнопки говорят правду: повесить можно только готовый снимок, а засвеченный лист можно заменить. */
  paint() {
    const d = this.world.dark;
    for (const b of $$('.tools [data-do]')) {
      if (b.dataset.do === 'light') b.setAttribute('aria-pressed', String(d.white));
      if (b.dataset.do === 'rock') b.hidden = this.world.still;
      if (b.dataset.do !== 'hang') continue;
      b.setAttribute('aria-disabled', String(!d.can && !d.fogged));
      b.textContent = (d.fogged ? b.dataset.new : b.dataset.hang) ?? '';
    }
    const box = $('.tools'),
      say = box?.parentElement?.querySelector(':scope > p:not(.row)');
    if (box && say && this.world.still && say.textContent !== box.dataset.calm) say.textContent = box.dataset.calm!;
    for (const x of $$('[data-shot=faq]')) x.toggleAttribute('data-fog', d.fogged);
  }
}
