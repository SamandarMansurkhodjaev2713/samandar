import type { World } from '../world/world.ts';
import { deeds, type Deed } from './deeds.ts';
import { $, $$, calm, live } from './dom.ts';
import { guest } from './forms.ts';
import type { Sound } from './sound.ts';

/** Разметка финала: титры по делам гостя, заголовок по номеру дубля, кнопки «Толкнуть» и «Ещё дубль». */
export class Ending {
  private readonly world: World;
  private readonly sound: Sound;
  private buzzed = false;

  constructor(world: World, sound: Sound, again: () => void) {
    this.world = world;
    this.sound = sound;
    document.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-act]') : null;
      if (!b) return;
      if (b.dataset.act === 'again') again();
      if (b.dataset.act === 'push') this.toggle();
    });
  }

  /** Мир готов: буквы собираем заранее, чтобы первый показ не дёрнул. */
  link() {
    const f = this.world.finale;
    if (!f) return;
    f.sound = (n, p) => this.sound.play(n, p);
    // камера ушла от букв: кнопки под ними больше не нужны
    this.world.onFrame.push(({ now }) => $('.foot')?.toggleAttribute('data-roll', now.id === 'foot' && now.h > 0.2));
    f.onHit = (n) => {
      if (n === 1 && !this.buzzed && this.world.pointer.touch) navigator.vibrate(12);
      this.buzzed = n > 0;
    };
    f.onState = (s) => {
      this.label();
      if (s === 'fall') this.buzzed = false;
      if (s === 'lie') live($('.foot')?.dataset.fell ?? '');
      if (s === 'stand' && document.documentElement.dataset.scene === 'foot') live($('.foot')?.dataset.stood ?? '');
    };
  }

  private toggle() {
    const f = this.world.finale;
    if (!f) return;
    if (f.state !== 'stand') return f.raise();
    if (f.push(0)) this.did('push');
  }

  /** Гость что-то сделал: строка появляется в титрах. */
  did(d: Deed) {
    if (deeds.list().has(d)) return;
    deeds.add(d);
    this.fill();
  }

  private label() {
    const f = this.world.finale;
    for (const b of $$('[data-act=push]')) b.textContent = (f && f.state !== 'stand' ? b.dataset.back : calm.matches ? b.dataset.calm : b.dataset.push) ?? '';
  }

  fill() {
    const foot = $('.foot');
    if (!foot) return;
    const all = deeds.list(),
      name = guest(),
      n = deeds.take(),
      list = (foot.dataset.takes ?? '').split('|'),
      title = (list[Math.min(n, list.length) - 1] ?? '').replace('{n}', String(n));
    if (name) all.add('name');
    for (const r of $$('[data-deed]', foot)) {
      r.hidden = !all.has(r.dataset.deed as Deed);
      if (r.dataset.deed === 'name' && name) r.lastElementChild!.textContent = name;
    }
    for (const e of $$('[data-own]', foot)) e.textContent = (name ? e.dataset.guest!.replace('{name}', () => name) : e.dataset.own) ?? '';
    const big = $('.big', foot);
    // заголовок уже разрезан на буквы: пишем заново, скринридер прочтёт целую строку
    if (big && title) big.textContent = title;
    this.world.finale?.set(title);
    this.label();
  }
}
