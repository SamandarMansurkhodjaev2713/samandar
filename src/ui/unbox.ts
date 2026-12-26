import { $, $$, calm, make } from './dom.ts';

/** Название вылетает из коробки буквами, собирается в строку и на новой странице садится на своё место в заголовке. */
export class Unbox {
  private el: HTMLElement | null = null;
  private letters: HTMLElement[] = [];
  private up: Promise<unknown> = Promise.resolve();
  private timer = 0;

  /** Коробка раскрылась. x, y: где она на экране, в точках. light: внутри светлый картон, буквам нужен цвет. */
  pop(name: string, x: number, y: number, light: boolean) {
    this.clear();
    if (calm.matches) return;
    const el = (this.el = make('div', light ? 'unbox lit' : 'unbox'));
    el.setAttribute('aria-hidden', 'true');
    for (const w of name.split(' ')) {
      const word = make('span', 'wd');
      for (const ch of w) {
        const s = make('span', 'ch');
        s.textContent = ch;
        word.append(s);
        this.letters.push(s);
      }
      el.append(word);
    }
    document.body.append(el);
    const n = this.letters.length;
    this.up = Promise.allSettled(
      this.letters.map((s, i) => {
        const r = s.getBoundingClientRect(),
          dx = x - (r.left + r.width / 2),
          dy = y - (r.top + r.height / 2),
          side = n > 1 ? (i / (n - 1)) * 2 - 1 : 0,
          spin = side * 70 + (i % 2 ? 28 : -28);
        return s.animate(
          [
            { transform: `translate(${dx}px,${dy}px) rotate(${-spin}deg) scale(.08)`, opacity: 0, easing: 'cubic-bezier(.15,.7,.3,1)' },
            { opacity: 1, offset: 0.08 },
            { transform: `translate(${dx * 0.18 + side * 40}px,${-innerHeight * (0.16 + 0.07 * ((i * 7) % 3))}px) rotate(${spin * 0.5}deg) scale(1.08)`, offset: 0.56, easing: 'cubic-bezier(.5,0,.75,.4)' },
            { transform: 'translate(0,0) rotate(0deg) scale(1.06,.88)', offset: 0.86, easing: 'cubic-bezier(.2,.8,.3,1)' },
            { transform: 'none', opacity: 1 },
          ],
          { duration: 760, delay: i * 26, fill: 'both' },
        ).finished;
      }),
    );
    // страница так и не открылась: не оставляем буквы висеть
    this.timer = window.setTimeout(() => this.clear(), 9000);
  }

  /** Новая страница на месте: буквы летят каждая на своё место в заголовке. */
  async land() {
    const el = this.el;
    if (!el) return;
    const head = $('#main .top .nm'),
      goal = head ? $$('.ch', head) : [];
    if (!head || goal.length !== this.letters.length) return this.clear();
    head.classList.add('held');
    await this.up;
    if (this.el !== el) return head.classList.remove('held');
    // буквы заголовка до своего выхода лежат плашмя, поэтому меряем их коробки без поворота
    const size = parseFloat(getComputedStyle(head).fontSize) / parseFloat(getComputedStyle(el).fontSize),
      to = getComputedStyle(head).color;
    head.classList.add('flat');
    const spots = goal.map((g) => g.getBoundingClientRect());
    head.classList.remove('flat');
    await Promise.allSettled(
      this.letters.map((s, i) => {
        const a = s.getBoundingClientRect(),
          b = spots[i]!;
        return s.animate([{ transform: 'none' }, { transform: `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${size})`, color: to, textShadow: '0 0 0 transparent' }], {
          duration: 720,
          delay: i * 18,
          easing: 'cubic-bezier(.6,0,.1,1)',
          fill: 'both',
        }).finished;
      }),
    );
    head.classList.remove('held');
    head.classList.add('here');
    this.clear();
  }

  clear() {
    clearTimeout(this.timer);
    this.el?.remove();
    this.el = null;
    this.letters = [];
  }
}
