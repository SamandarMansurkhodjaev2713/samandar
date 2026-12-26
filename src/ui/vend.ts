import { EMPTY_NO, works } from '../content/works.ts';
import type { End } from '../world/unbox.ts';
import { $, $$, calm, live, wait } from './dom.ts';
import type { Sound } from './sound.ts';

/** То, что умеет настоящий автомат в мире. Пока его нет, клавиатура работает и без него. */
export interface Machine {
  press: (key: string) => void;
  point: (no: number | null) => void;
  /** огонёк бежит по ячейкам, рука гостя в это время ничего не выбирает */
  roll: (no: number | null) => void;
  vend: (no: number, quick?: boolean) => Promise<End>;
  show: (text: string) => void;
  /** такого номера нет или место пустое */
  nope: (no: number) => void;
}

const SEEN = 'samandar:seen',
  COUNT = 'samandar:box';

/** Набор номера: клавиши на странице, цифры на клавиатуре и кнопки самого автомата делают одно и то же. */
export class Vend {
  machine: Machine | null = null;
  open: (slug: string, no: number, how: End) => void = () => {};
  /** номер набран: страницу можно тянуть, пока коробка падает */
  soon: (slug: string, no: number) => void = () => {};
  /** выбрали пустую ячейку или, наоборот, занялись другой */
  own: (on: boolean) => void = () => {};
  /** ответ автомата, который гость должен увидеть */
  told: (text: string) => void = () => {};
  near = false;
  private typed = '';
  private busy = false;
  private timer = 0;
  private readonly sound: Sound;

  constructor(sound: Sound) {
    this.sound = sound;
    document.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest<HTMLElement>('.pad [data-key]') : null;
      if (b) void this.key(b.dataset.key!);
    });
    addEventListener('keydown', (e) => {
      if (!this.near || e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof Element && e.target.closest('input, textarea, select'))) return;
      if (/^\d$/.test(e.key)) void this.key(e.key);
      else if (e.key === 'Backspace' && this.typed) void this.key('x');
      else if (e.key === 'Enter' && this.typed && !(e.target instanceof Element && e.target.closest('a, button, summary'))) void this.key('ok');
    });
    const point = (e: Event) => {
      if (this.busy) return;
      const a = e.target instanceof Element ? e.target.closest<HTMLElement>('main a[data-code]') : null;
      this.machine?.point(a ? Number(a.dataset.code) : null);
    };
    document.addEventListener('pointerover', point);
    document.addEventListener('focusin', point);
  }

  name(no: number) {
    return works.find((x) => x.no === no)?.name ?? '';
  }

  /** номера, которые гость уже открывал в этот визит */
  get seen() {
    return new Set((sessionStorage.getItem(SEEN) ?? '').split(',').filter(Boolean).map(Number));
  }

  /** первую покупку показываем не спеша, следующие вдвое быстрее */
  get quick() {
    return Number(sessionStorage.getItem(COUNT) ?? 0) > 0;
  }

  private show(t: string) {
    for (const o of $$('.pad output')) o.textContent = t || '--';
    this.machine?.show(t || '--');
  }

  private say(key: 'falls' | 'empty' | 'wrong' | 'half', name = '') {
    const pad = $('.pad'),
      text = (pad?.dataset[key] ?? '').replace('{name}', name);
    for (const h of $$('.pad .help')) h.textContent = text;
    live(text);
    if (key === 'wrong' || key === 'half') this.told(text);
  }

  async key(k: string) {
    if (this.busy) return;
    const b = $(`.pad [data-key="${k}"]`);
    b?.classList.add('dn');
    setTimeout(() => b?.classList.remove('dn'), 130);
    this.sound.play('key');
    if (k === 'any') return this.any();
    this.machine?.press(k);
    clearTimeout(this.timer);
    if (k === 'x') {
      this.typed = '';
      this.own(false);
      return this.show('');
    }
    if (k !== 'ok') {
      this.typed = this.typed.length > 1 ? k : this.typed + k;
      this.show(this.typed.padEnd(2, '-'));
      if (this.typed.length < 2) return;
      this.busy = true;
      await wait(this.quick ? 200 : 380);
      this.busy = false;
    }
    if (this.typed.length < 2) return this.say('half');
    await this.drop(Number(this.typed));
  }

  /** «Удивите меня»: огонёк бежит по полкам, замедляется и встаёт на том, чего гость ещё не видел. */
  private async any() {
    const all = works.map((w) => w.no as number),
      seen = this.seen,
      left = all.filter((n) => !seen.has(n)),
      pool = left.length ? left : all,
      goal = pool[Math.floor(Math.random() * pool.length)]!;
    this.own(false);
    if (!calm.matches && this.machine) {
      this.busy = true;
      const n = this.quick ? 8 : 14;
      let at = 0;
      for (let i = 0; i < n; i++) {
        const free = all.filter((x) => x !== at && x !== goal);
        at = i === n - 1 ? goal : free[Math.floor(Math.random() * free.length)]!;
        this.machine.roll(at);
        for (const o of $$('.pad output')) o.textContent = String(at);
        this.sound.play('tick', 1.6);
        await wait(34 + 4.6 * i ** 1.62);
      }
      this.sound.play('lamp', 0.5);
      await wait(320);
      this.busy = false;
    }
    await this.drop(goal);
    this.machine?.roll(null);
  }

  /** Коробка падает, и мы в неё входим. */
  async drop(no: number) {
    if (this.busy) return;
    const w = works.find((x) => x.no === no);
    this.typed = '';
    if (!w) {
      this.say(no === EMPTY_NO ? 'empty' : 'wrong');
      this.machine?.nope(no);
      this.own(no === EMPTY_NO);
      this.timer = window.setTimeout(() => this.show(''), 1600);
      return;
    }
    this.own(false);
    this.soon(w.slug, no);
    this.show(String(no));
    this.say('falls', w.name);
    const how = await this.give(no);
    if (how === 'back') return;
    sessionStorage.setItem(SEEN, [...this.seen.add(no)].join());
    this.open(w.slug, no, how);
  }

  /** Сам фильм. Им же автомат выдаёт белую коробку гостя. */
  async give(no: number): Promise<End> {
    if (this.busy) return 'back';
    this.busy = true;
    let how: End = 'skip';
    try {
      if (calm.matches || !this.machine) await wait(420);
      else how = await this.machine.vend(no, this.quick);
    } finally {
      this.busy = false;
    }
    this.show('');
    if (how === 'in') sessionStorage.setItem(COUNT, String(Number(sessionStorage.getItem(COUNT) ?? 0) + 1));
    return how;
  }
}
