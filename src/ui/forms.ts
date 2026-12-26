import type { World } from '../world/world.ts';
import { $, live, wait } from './dom.ts';
import type { Sound } from './sound.ts';

const KEY = 'samandar:name',
  OWN = 'SAMANDAR',
  MAX = 12;
export const guest = () => sessionStorage.getItem(KEY) ?? '';
const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
/** Что из длинного названия встанет на крышу: всё, а если не помещается, первое подходящее слово. */
export const short = (raw: string) => {
  const t = clean(raw);
  return t.length <= MAX ? t : (t.split(' ').find((w) => w.length <= MAX && w.length > 2) ?? '');
};

/** Название гостя на крыше и сборка сообщения. Наружу ничего не уходит. */
export class Forms {
  private readonly world: World;
  private readonly sound: Sound;
  private glyphs: Set<string> | null = null;

  constructor(world: World, sound: Sound) {
    this.world = world;
    this.sound = sound;
    document.addEventListener('submit', (e) => {
      const f = e.target as HTMLFormElement;
      if (!f.dataset.form) return;
      e.preventDefault();
      if (f.dataset.form === 'sign') void this.sign(f);
      else this.brief(f);
    });
    document.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-copy]') : null;
      if (b) void this.copy(b);
    });
    // поле названия на главной и в форме письма: печатают здесь, буквы садятся на крышу
    const field = (e: Event) => (e.target instanceof HTMLInputElement && (e.target.id === 'f-name' || e.target.form?.dataset.form === 'sign') ? e.target : null);
    document.addEventListener('focusin', (e) => {
      if (!field(e)) return;
      this.world.typist?.look(true);
      void this.stock().catch(() => {});
    });
    document.addEventListener('focusout', (e) => {
      const i = field(e);
      if (!i) return;
      this.world.typist?.look(false);
      if (i.id === 'f-name' && i.value.trim()) void this.raise(i.value);
    });
    document.addEventListener('input', (e) => {
      const i = field(e);
      if (i) void this.type(i);
    });
    // клавиатура телефона сдвигает экран вниз: вывеска едет следом
    const v = visualViewport,
      slide = () => {
        if (v && this.world.typist) this.world.typist.lift = v.scale > 1.01 ? 0 : v.offsetTop / innerHeight;
      };
    v?.addEventListener('resize', slide);
    v?.addEventListener('scroll', slide);
  }

  /** Страница сменилась: подставляем уже вписанное название. */
  fill() {
    const f = $<HTMLInputElement>('#f-name');
    if (f && !f.value) f.value = guest();
    const s = $<HTMLFormElement>('[data-form=sign]');
    if (s && guest()) this.done(s);
  }

  /** Какие буквы есть на складе. */
  private async stock() {
    return (this.glyphs ??= new Set(Object.keys((await fetch(`${this.world.assets.base}world/glyphs.json`).then((r) => r.json())) as object)));
  }

  private async fits(text: string) {
    const all = await this.stock();
    return [...text.toUpperCase()].every((c) => c === ' ' || all.has(c));
  }

  /** Буква в поле: она же на крыше. Чего нет на складе или не помещается, говорим словами. */
  private async type(i: HTMLInputElement) {
    const f = i.form!,
      own = f.dataset.form === 'sign';
    if (f.dataset.state === 'busy') return;
    const raw = i.value,
      ok = await this.fits(raw).catch(() => true);
    if (i.value !== raw || !i.isConnected || f.dataset.state === 'busy') return;
    if (own) {
      if (f.dataset.state === 'done' && clean(raw) !== guest()) {
        f.dataset.state = '';
        $('button', f)!.firstElementChild!.textContent = f.dataset.send ?? '';
      }
      if (f.dataset.state !== 'done') $('.say', f)!.textContent = !ok ? f.dataset.chars! : clean(raw).length > MAX ? f.dataset.long!.replace('{max}', String(MAX)) : '';
    }
    const word = own ? clean(raw).slice(0, MAX) : short(raw);
    this.world.typist?.type(
      [...word.toUpperCase()]
        .filter((c) => c === ' ' || (this.glyphs?.has(c) ?? true))
        .join('')
        .trim(),
    );
  }

  /** Название остаётся на крыше: его помнят и другие страницы. */
  private async raise(raw: string) {
    const word = short(raw);
    if (!word || !(await this.fits(word))) return false;
    sessionStorage.setItem(KEY, clean(raw).slice(0, 40));
    this.world.typist?.type(word.toUpperCase());
    this.world.typist?.stay();
    return true;
  }

  private async sign(f: HTMLFormElement) {
    const i = f.elements.namedItem('name') as HTMLInputElement,
      say = $('.say', f)!,
      b = $('button', f)!,
      t = clean(i.value);
    if (f.dataset.state === 'busy') return;
    if (f.dataset.state === 'done' && (t === guest() || !t)) {
      f.dataset.state = 'busy';
      sessionStorage.removeItem(KEY);
      say.textContent = '';
      i.readOnly = true;
      this.sound.play('motor');
      this.world.typist?.keep(OWN);
      await this.world.rename(OWN);
      this.sound.play('thud', 0.6);
      i.readOnly = false;
      i.value = '';
      f.dataset.state = '';
      b.firstElementChild!.textContent = f.dataset.send ?? '';
      return;
    }
    if (!t) return i.focus();
    if (t.length > MAX) return void (say.textContent = f.dataset.long!.replace('{max}', String(MAX)));
    if (!(await this.fits(t))) return void (say.textContent = f.dataset.chars!);
    f.dataset.state = 'busy';
    say.textContent = f.dataset.wait!;
    i.blur();
    await this.raise(t);
    await this.world.typist?.light();
    if (f.isConnected) this.done(f);
  }

  private done(f: HTMLFormElement) {
    f.dataset.state = 'done';
    (f.elements.namedItem('name') as HTMLInputElement).value = guest();
    $('.say', f)!.textContent = f.dataset.done!;
    $('button', f)!.firstElementChild!.textContent = f.dataset.back!;
  }

  private brief(f: HTMLFormElement) {
    const get = (n: string) => (f.elements.namedItem(n) as HTMLInputElement).value.trim();
    let bad: HTMLElement | null = null;
    for (const n of ['pain', 'name']) {
      const e = $(`#e-${n}`)!,
        i = f.elements.namedItem(n) as HTMLInputElement,
        empty = !get(n);
      e.hidden = !empty;
      i.setAttribute('aria-invalid', String(empty));
      if (empty) bad = i;
    }
    if (bad) return bad.focus();
    const text = f.dataset
        .message!.replace('{name}', () => get('name'))
        .replace('{kind}', () => get('kind'))
        .replace('{pain}', () => get('pain')),
      box = $('.ready')!;
    $('.msg', box)!.textContent = text;
    box.hidden = false;
    document.dispatchEvent(new Event('brief'));
    this.sound.play('clap');
    box.scrollIntoView({ block: 'center', behavior: 'smooth' });
    $<HTMLElement>('[data-copy]', box)?.focus({ preventScroll: true });
  }

  private async copy(b: HTMLElement) {
    const label = b.firstElementChild!,
      was = label.textContent;
    let ok = true;
    try {
      await navigator.clipboard.writeText($('.msg')!.textContent);
    } catch {
      ok = false;
    }
    label.textContent = (ok ? b.dataset.done : b.dataset.fail) ?? '';
    live(label.textContent);
    if (ok) this.sound.play('clap');
    await wait(2400);
    label.textContent = was;
  }
}
