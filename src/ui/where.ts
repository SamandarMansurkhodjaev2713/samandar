import { $, calm } from './dom.ts';

const N = 11;
const NOISE = 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЭЮЯ';

/** Табло в шапке: место на сайте набирается перекидными буквами. */
export class Where {
  private readonly cells: HTMLElement[] = [];
  private now = '';
  private text = '';
  /** чем табло отвечает на наведение; null: показывает место */
  private over: string | null = null;
  onFlip: () => void = () => {};

  constructor() {
    const box = $('.where');
    for (let i = 0; i < N; i++) {
      const s = document.createElement('span');
      s.className = 'sp';
      box?.append(s);
      this.cells.push(s);
    }
  }

  set(text: string) {
    this.text = text;
    this.flip(this.over ?? text);
  }

  answer(over: string | null) {
    this.over = over;
    this.flip(over ?? this.text);
  }

  private flip(text: string) {
    if (text === this.now) return;
    this.now = text;
    // не влезло целиком: оставляем столько слов, сколько помещается
    let fit = text;
    while (fit.length > N && fit.includes(' ')) fit = fit.slice(0, fit.lastIndexOf(' '));
    const next = fit.slice(0, N).padEnd(N, ' ');
    let any = false;
    this.cells.forEach((c, i) => {
      const ch = next[i]!,
        old = c.textContent || ' ';
      if (ch === old) return;
      any = true;
      const put = (v: string) => {
        c.textContent = v.trim();
        c.classList.toggle('sp', v === ' ');
      };
      if (calm.matches) return put(ch);
      const turns = ch === ' ' ? 1 : 2 + (i % 2);
      for (const a of c.getAnimations()) a.cancel();
      const a = c.animate([{ transform: 'rotateX(0)' }, { transform: 'rotateX(-88deg)' }], { duration: 62, iterations: turns * 2, direction: 'alternate', delay: i * 24, easing: 'ease-in' });
      for (let k = 0; k < turns; k++) setTimeout(() => this.now === text && put(k === turns - 1 ? ch : NOISE[(i * 7 + k * 5 + text.length) % NOISE.length]!), i * 24 + 62 * (2 * k + 1));
      a.id = 'flip';
    });
    if (any) this.onFlip();
  }
}
