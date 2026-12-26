import { unbox as words } from '../content/site.ts';
import { EMPTY_NO, works } from '../content/works.ts';
import type { Phase } from '../world/unbox.ts';
import type { World } from '../world/world.ts';
import { $, $$, calm, live, make } from './dom.ts';
import type { Router } from './router.ts';
import type { Sound } from './sound.ts';
import type { Vend } from './vend.ts';

/** то же место в памяти вкладки, что и у вывески на крыше */
const NAME = 'samandar:name';

/** Всё, что вокруг фильма покупки: подпись внизу кадра, «Сразу к проекту», клавиатура, прокрутка и коробка гостя. */
export class Desk {
  private readonly world: World;
  private readonly vend: Vend;
  private readonly router: Router;
  private readonly box = make('div');
  private readonly text = make('p');
  private readonly skip = make('button') as HTMLButtonElement;
  private y0 = 0;
  /** гость пишет название для ячейки 32 */
  private mine = false;

  constructor(world: World, vend: Vend, router: Router, sound: Sound) {
    this.world = world;
    this.vend = vend;
    this.router = router;
    const f = world.vendor.film;
    this.box.id = 'box';
    this.box.setAttribute('aria-live', 'off');
    this.text.setAttribute('aria-hidden', 'true');
    this.skip.type = 'button';
    this.skip.append(make('i'));
    this.box.append(this.text, this.skip);
    this.box.inert = true;
    document.body.append(this.box);
    this.skip.addEventListener('click', () => f.skipNow());
    f.room = (no) => works.find((w) => w.no === no)?.room.id ?? 'empty';
    f.leave = () => {
      if (!world.busy) world.travel(0.7);
      live(this.say('back'));
    };
    f.onPhase = (p) => this.phase(p);
    vend.own = (on) => this.own(on);
    vend.told = (t) => this.note(t);
    router.take = (a) => {
      const no = Number(a.dataset.code);
      if (!vend.near || calm.matches || !no || !a.closest('.codes') || a.closest('.shelf')) return false;
      void vend.drop(no);
      return true;
    };
    addEventListener('keydown', (e) => this.key(e), true);
    addEventListener(
      'scroll',
      () => {
        // прокрутка всегда главнее фильма: листаешь дальше, и коробка улетает на полку
        const lim = innerWidth < innerHeight ? innerHeight * 0.25 : 120;
        if (f.on && f.phase !== 'dive' && f.phase !== 'held' && Math.abs(scrollY - this.y0) > lim) f.cancel();
      },
      { passive: true },
    );
    document.addEventListener('submit', (e) => {
      const el = e.target as HTMLFormElement;
      if (!el.matches('.own32')) return;
      e.preventDefault();
      void this.give(el);
    });
    document.addEventListener('input', (e) => {
      if (!(e.target instanceof HTMLInputElement) || !e.target.closest('.own32')) return;
      sound.play('key', 0.5);
      this.write(e.target.value);
    });
  }

  private say(k: keyof typeof words) {
    return words[k][document.documentElement.lang === 'en' ? 'en' : 'ru'];
  }

  /** Перед покупкой: оборот коробки с составом этой работы. */
  ready(no: number) {
    this.y0 = scrollY;
    const w = works.find((x) => x.no === no),
      en = document.documentElement.lang === 'en';
    this.world.vendor.back.write({
      no,
      stack: w?.stack ?? [this.say('blankInside')],
      state: w ? w.state.text[en ? 'en' : 'ru'] : this.say('blankState'),
      words: [this.say('inside'), this.say('state'), this.say('foot')],
    });
  }

  /** На телефоне под клавишами нет строки для ответа, поэтому «такой ячейки нет» видно внизу кадра. */
  private note(t: string) {
    if (innerWidth > innerHeight || this.world.vendor.film.on) return;
    clearTimeout(this.timer);
    this.text.textContent = t;
    this.box.classList.add('on', 'note');
    this.timer = window.setTimeout(() => this.box.classList.remove('on', 'note'), 2600);
  }
  private timer = 0;

  private phase(p: Phase) {
    clearTimeout(this.timer);
    this.box.classList.remove('note');
    // удар о лоток слышно и в руке
    if (p === 'tray' && this.world.pointer.touch) navigator.vibrate?.(18);
    const f = this.world.vendor.film,
      // коробка раскрылась: внизу кадра уже летят буквы названия, подпись уступает им место
      on = p === 'pay' || p === 'coil' || p === 'fall' || p === 'tray' || p === 'hand',
      touch = this.world.pointer.touch;
    document.documentElement.toggleAttribute('data-hand', p === 'hand');
    this.box.inert = !on;
    this.box.classList.toggle('on', on);
    this.skip.firstElementChild!.textContent = this.say('skip');
    const t = p === 'pay' ? this.say('pay') : p === 'hand' && !f.quick ? this.say(touch ? 'handTouch' : 'hand') : '';
    if (on) this.text.textContent = t;
    if (p === 'hand') live(this.say('live'));
    if (!on && this.box.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  }

  private key(e: KeyboardEvent) {
    const f = this.world.vendor.film;
    if (!f.on || e.metaKey || e.ctrlKey || e.altKey) return;
    const at = e.target instanceof Element ? e.target : null;
    if (e.key === 'Escape') f.cancel();
    else if (at?.closest('input, textarea, select, #box, .nav')) return;
    else if (e.key === 'Enter' || e.key === ' ') f.tap();
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') f.turn(e.key === 'ArrowLeft' ? -1 : 1);
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  /** Ячейка 32: появляется поле, а в автомате складывается белая коробка. */
  private own(on: boolean) {
    this.mine = on;
    for (const f of $$<HTMLFormElement>('.vend .own32')) {
      f.hidden = !on;
      f.closest('.vend')!.classList.toggle('blank32', on);
      if (!on) continue;
      const i = $<HTMLInputElement>('input', f)!;
      i.value ||= sessionStorage.getItem(NAME) ?? '';
      // на телефоне клавиатура закрыла бы автомат, поэтому поле ждёт касания
      if (!this.world.pointer.touch) i.focus({ preventScroll: true });
      this.write(i.value);
    }
    if (!on) this.show(false);
  }

  private write(v: string) {
    this.world.vendor.mine(v.trim().replace(/\s+/g, ' ') || this.say('blank'), this.say('foot'));
  }

  /** На странице работ у ячейки свой раздел: коробка складывается, когда до неё долистали. */
  frame() {
    const n = this.world.now,
      close = n.t < 0.5 ? n.id === 'machine' && n.near > 0 : n.next === 'machine' && n.then > 0;
    if (close !== this.close) {
      this.close = close;
      this.show(close);
    }
  }
  private close = false;

  private show(on: boolean) {
    if (on || this.close || this.mine) this.write($<HTMLInputElement>(this.close ? '.cell .own32 input' : '.vend .own32 input')?.value ?? '');
    else this.world.vendor.mine(null);
  }

  /** «Выдать»: коробка с названием гостя падает, внутри пустая комната, а дальше разговор о заказе. */
  private async give(f: HTMLFormElement) {
    const i = $<HTMLInputElement>('input', f)!,
      name = i.value.trim().replace(/\s+/g, ' ');
    if (!name) return i.focus();
    i.blur();
    this.write(name);
    const url = new URL(f.dataset.go!, location.href);
    this.router.warm(url.href);
    void this.world.house.load('empty');
    this.ready(EMPTY_NO);
    this.vend.soon('', EMPTY_NO);
    const how = await this.vend.give(EMPTY_NO);
    if (how === 'back') return;
    sessionStorage.setItem(NAME, name.slice(0, 40));
    this.mine = this.close = false;
    this.world.vendor.mine(null);
    await this.router.go(url, null, how === 'in' ? { cut: 'none', now: 1.9 } : this.world.vendor.film.on ? { cut: 'box' } : {});
    // название уже вписано в поле: просим кран поднять его на крышу
    $('#f-name')?.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  }

  /** Страница сменилась: отмечаем номера, которые гость уже открывал. */
  page() {
    const seen = this.vend.seen;
    this.mine = this.close = false;
    this.world.vendor.mine(null);
    for (const a of $$('.codes a[data-code]')) {
      if (!seen.has(Number(a.dataset.code)) || a.classList.contains('was')) continue;
      a.classList.add('was');
      const s = make('span', 'sr');
      s.textContent = `, ${this.say('was')}`;
      a.append(s);
    }
  }
}
