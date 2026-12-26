import type { SceneId } from '../world/film.ts';
import type { Now } from '../world/track.ts';
import type { World } from '../world/world.ts';
import { $, $$ } from './dom.ts';
import { split } from './text.ts';
import type { Where } from './where.ts';

interface Spot {
  id: SceneId;
  el: HTMLElement;
  name: string;
  near: number;
}

/** Связь страницы с миром: какие куски разметки показывают какой кадр и что в них сейчас происходит. */
export class Stage {
  scene: SceneId = 'hero';
  spots: Spot[] = [];
  onScene: (id: SceneId, was: SceneId) => void = () => {};
  onMid: (el: HTMLElement) => void = () => {};
  private readonly world: World;
  private readonly where: Where;
  private readonly seen = new Set<Element>();
  private readonly eye: IntersectionObserver;
  private readonly sheet: IntersectionObserver;
  private readonly mid: IntersectionObserver;
  private readonly size: ResizeObserver;
  private on: HTMLElement | null = null;
  private place = '';
  private h = -1;
  private row = -1;
  private quiet = false;
  /** на типовых страницах текст всегда слева */
  private sided = false;
  private vh = innerHeight;

  constructor(world: World, where: Where) {
    this.world = world;
    this.where = where;
    this.eye = new IntersectionObserver((list) => {
      for (const e of list)
        if (e.isIntersecting) this.seen.add(e.target);
        else this.seen.delete(e.target);
    });
    this.sheet = new IntersectionObserver(
      (list) => {
        for (const e of list)
          if (e.isIntersecting) {
            e.target.classList.add('on');
            this.sheet.unobserve(e.target);
          }
      },
      { rootMargin: '0px 0px -12% 0px' },
    );
    // строка у середины экрана говорит миру, что показать рядом: комнату работы или снимок с ответом
    this.mid = new IntersectionObserver(
      (list) => {
        for (const e of list) {
          if (!e.isIntersecting) continue;
          for (const x of $$('#main .rise.now')) x.classList.remove('now');
          e.target.classList.add('now');
          this.onMid(e.target as HTMLElement);
        }
      },
      { rootMargin: world.ctx.phone ? '-72% 0px -20% 0px' : '-46% 0px -46% 0px' },
    );
    this.size = new ResizeObserver(() => this.measure());
  }

  /** Новая разметка в <main>. */
  setup() {
    this.eye.disconnect();
    this.sheet.disconnect();
    this.mid.disconnect();
    this.size.disconnect();
    this.seen.clear();
    this.on = null;
    this.h = -1;
    this.place = document.body.dataset.place ?? '';
    split($('#main')!);
    const foot = $('.foot')!;
    if (!foot.querySelector('.ch')) split(foot.parentElement!.querySelector('.foot')!);
    this.spots = $$('#main [data-shot]:not(a), footer.foot').map((el) => {
      let id = el.dataset.shot as SceneId;
      if (id === 'server' && this.world.ctx.plan.tall) id = 'vr';
      return { id, el, name: el.dataset.name ?? this.place, near: 'near' in el.dataset ? Number(el.dataset.near || 1) : 0 };
    });
    for (const s of this.spots) this.eye.observe(s.el);
    for (const s of $$('#main :is(.sheet, .rise, .own)')) this.sheet.observe(s);
    for (const s of $$('#main :is([data-room], [data-print], .side [data-track]):not(details)')) this.mid.observe(s);
    this.size.observe($('#main')!);
    this.quiet = $('#main .sheet') !== null;
    document.documentElement.dataset.scene = this.scene;
    this.measure();
  }

  measure() {
    this.vh = innerHeight;
    this.world.track.measure(this.spots, this.vh);
  }

  /** Доля пройденного пути по странице. */
  progress(y: number) {
    return Math.min(1, Math.max(0, y / Math.max(1, document.documentElement.scrollHeight - this.vh)));
  }

  frame(now: Now) {
    const s = this.spots,
      half = now.t < 0.5,
      cur = s[half ? now.i : Math.min(now.i + 1, s.length - 1)];
    if (!cur) return;
    // мир не виден за сплошной страницей: не рисуем его
    this.world.asleep = this.quiet && this.seen.size === 0 && !this.world.busy && this.world.menuK < 0.01;
    if (cur.id !== this.scene) {
      const was = this.scene;
      this.scene = cur.id;
      document.documentElement.dataset.scene = cur.id;
      this.onScene(cur.id, was);
    }
    if (this.quiet !== this.sided) {
      this.sided = this.quiet;
      document.documentElement.toggleAttribute('data-side', this.quiet);
      if (this.quiet) document.documentElement.dataset.side = 'l';
    }
    document.documentElement.toggleAttribute('data-near', cur.el.classList.contains('mine'));
    this.where.set(cur.name);
    // уходящий текст гаснет по настоящей прокрутке, даже если картинка уже вернулась к целому кадру
    const gone = this.world.track.at(this.world.y).t,
      el = gone < 0.13 ? s[now.i]!.el : now.t > 0.62 ? cur.el : null;
    if (el !== this.on) {
      this.on?.classList.remove('on');
      el?.classList.add('on');
      this.on = el;
      this.h = -1;
    }
    // номер строки знает сама сцена: предмет в доке меняет и прокрутка, и рука
    const own = cur.id === 'services' && !now.near ? this.world.dock.item : cur.id === 'steps' && this.world.chain.on ? this.world.chain.mark : -1;
    if (!el || (Math.abs(now.h - this.h) < 0.004 && own === this.row)) return;
    this.h = now.h;
    this.row = own;
    const li = cur.id === 'services' ? $$('.serv li', el) : cur.id === 'steps' ? $$('.marks li', el) : [];
    const k = own < 0 ? Math.round(now.h * (li.length - 1)) : own;
    li.forEach((x, i) => x.classList.toggle('now', i === k));
  }
}
