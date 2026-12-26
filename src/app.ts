import { type AnyRoom, type RoomId } from './world/plan.ts';
import { film, type Cut, type SceneId } from './world/film.ts';
import type { Quality } from './world/gl.ts';
import { INNER } from './world/inner.ts';
import { Take } from './world/take.ts';
import { World } from './world/world.ts';
import { Bath } from './ui/bath.ts';
import { Count } from './ui/count.ts';
import { Cursor } from './ui/cursor.ts';
import { deeds } from './ui/deeds.ts';
import { $, $$, calm, fine, live, wait } from './ui/dom.ts';
import { Forms, guest, short } from './ui/forms.ts';
import { Ending } from './ui/ending.ts';
import { bathGrip } from './ui/grips/bath.ts';
import { deckGrip } from './ui/grips/deck.ts';
import { chainGrip } from './ui/grips/chain.ts';
import { dockGrip } from './ui/grips/dock.ts';
import { finaleGrip } from './ui/grips/finale.ts';
import { holoGrip } from './ui/grips/holo.ts';
import { houseGrip } from './ui/grips/house.ts';
import { machineGrip } from './ui/grips/machine.ts';
import { unboxGrip } from './ui/grips/unbox.ts';
import { roomsGrip } from './ui/grips/rooms.ts';
import { Hands } from './ui/hands.ts';
import type { Intro } from './ui/intro.ts';
import { Menu } from './ui/menu.ts';
import { Nav } from './ui/nav.ts';
import { Router } from './ui/router.ts';
import { Sound } from './ui/sound.ts';
import { Sleeve } from './ui/sleeve.ts';
import { Stage } from './ui/stage.ts';
import { Unbox } from './ui/unbox.ts';
import { Desk } from './ui/unboxdesk.ts';
import { Vend } from './ui/vend.ts';
import { Where } from './ui/where.ts';

const root = document.documentElement;
const site = new URL(root.dataset.root ?? './', location.href).href;

const quality = (): Quality => {
  const tall = innerWidth < innerHeight,
    phone = !fine.matches && Math.min(innerWidth, innerHeight) < 700,
    max = phone ? 1.75 : 1.5;
  return { phone, tall, dpr: Math.min(devicePixelRatio, max), samples: 4, mirror: phone ? 512 : 1024, steps: phone ? 14 : 24 };
};

/** Весь живой сайт. plain: вернуться к обычной странице, если сцена не завелась. */
export async function app(intro: Intro, plain: () => void) {
  const canvas = document.createElement('canvas');
  $('#stage')!.append(canvas);
  let world: World;
  const q = quality();
  try {
    world = new World(canvas, site, q);
  } catch {
    $('#intro')?.remove();
    return plain();
  }
  Object.assign(window, { world });
  world.still = world.deck.still = calm.matches;

  const sound = new Sound(),
    where = new Where(),
    navbar = new Nav(where),
    cursor = new Cursor(),
    menu = new Menu(world, where),
    stage = new Stage(world, where),
    hands = new Hands(world, cursor),
    names = new Map<string, string>(),
    vend = new Vend(sound),
    unbox = new Unbox(),
    router = new Router(world),
    count = new Count();
  const sleeve = new Sleeve(world, sound);
  const ending = new Ending(world, sound, () => void again());
  const bath = new Bath(world, sound);
  const forms = new Forms(world, sound),
    box = world.vendor;
  where.onFlip = () => sound.play('flap', 0.6);

  // шапка: окно в доме, лифт, звук
  const wins = $$('.mb .w, .mb .m'),
    lift = $('.lift i')!,
    bar = $('.lift')!;
  const paint = (id: SceneId) => {
    const all = id === 'house' || id === 'yours' || id === 'foot';
    for (const w of wins) w.classList.toggle('on', all || w.dataset.w === id);
  };
  const place = (id: SceneId, was: SceneId) => {
    hands.scene = id;
    vend.near = id === 'machine';
    paint(id);
    navbar.at(id, document.body.dataset.path !== '/');
    if (id === 'faq') bath.enter();
    count.scene(id);
    sound.at(id);
    if (film[id].lit !== 'none' && film[id].lit !== 'all' && Array.isArray(film[id].lit)) sound.play('lamp', 0.6);
    const cut = film[was].cut;
    if (cut === 'brush') sound.play('brush');
    if (id === 'board' || was === 'board') sound.play('flap', 2);
  };
  stage.onScene = place;
  const point = (el: HTMLElement) => {
    if (el.dataset.room) world.choose(el.dataset.room as AnyRoom);
    if (el.dataset.print) bath.pass(el);
    if (el.dataset.track) sleeve.read(el);
  };
  stage.onMid = point;
  document.addEventListener('pointerover', (e) => {
    const row = e.pointerType === 'mouse' && e.target instanceof Element ? e.target.closest<HTMLElement>('.pick [data-room]') : null;
    if (!row || row.classList.contains('now')) return;
    for (const x of $$('.pick .now')) x.classList.remove('now');
    row.classList.add('now');
    point(row);
  });
  menu.onToggle = (open) => {
    navbar.menu = open;
    sound.play(open ? 'motor' : 'tick');
    paint(stage.scene);
  };
  menu.onFloor = (id) => paint(id ?? stage.scene);
  world.gate.sound = (n) => sound.play(n);
  world.gate.still = calm.matches;
  const speak = () => {
    for (const b of $$('.snd, .sound')) {
      b.setAttribute('aria-pressed', String(sound.on));
      const t = (sound.on ? b.dataset.on : b.dataset.off) ?? '';
      if (b.classList.contains('snd')) b.setAttribute('aria-label', t);
      else b.firstElementChild!.textContent = t;
    }
  };
  sound.watch.push(speak);
  document.addEventListener('click', (e) => {
    const b = e.target instanceof Element ? e.target.closest('button, .cta') : null;
    if (!b) return;
    if (b.matches('.mb')) menu.set(!menu.open);
    if (b.matches('.who button')) world.crew.craft($$('.who button').indexOf(b as HTMLElement));
    if (b.matches('.snd, .sound')) void sound.toggle();
    if (b.matches('.smash')) world.dock.smash(null, null);
    if (b.matches('.push')) world.chain.push();
    if (b.matches('.cta') && !b.matches('.sound')) {
      b.classList.add('clap');
      setTimeout(() => b.classList.remove('clap'), 260);
      sound.play('clap');
    }
  });
  document.addEventListener('visibilitychange', () => sound.hush(document.hidden));

  // страницы
  const label = () => {
    names.clear();
    box.words = root.lang === 'en' ? ['Your product', 'Give it a knock'] : ['Ваш продукт', 'Стукнуть'];
    box.tag(root.lang === 'en' ? 'Your product' : null);
    for (const a of $$('#menu [data-room]')) names.set(a.dataset.room!, a.dataset.name ?? a.textContent);
  };
  const board = () => world.flaps.text($$('#board [data-num]').map((l) => [l.dataset.num!, l.dataset.what!]));
  const page = () => {
    label();
    world.dock.word();
    board();
    world.flaps.resize(innerWidth, innerHeight);
    world.ctx.page = document.body.dataset.path !== '/';
    stage.setup();
    speak();
    forms.fill();
    bath.paint();
    sleeve.setup();
    ending.fill();
    desk.page();
    if (menu.open) menu.collect();
    navbar.setup();
    navbar.at(stage.scene, world.ctx.page);
  };
  router.before = () => {
    menu.set(false);
    // «Назад» или меню посреди фильма: коробка сама улетает на полку
    if (box.film.on && box.film.phase !== 'held' && !box.film.skipped) box.film.cancel();
  };
  router.meet = (to) => menu.meet(to);
  router.after = () => {
    menu.land();
    page();
    count.page();
    head();
    void unbox.land();
  };
  const HOME: Partial<Record<SceneId, true>> = { crew: true, services: true, steps: true, about: true, faq: true };
  const far = (id: SceneId) => HOME[id] === true;
  router.cut = (to: SceneId): Cut => {
    if (to === 'about') return 'label';
    if (to === 'faq') return 'print';
    if (to === 'crew') return 'flash';
    if (to === 'hero') return 'flaps';
    if (far(stage.scene) || far(to) || far(world.gate.shown ?? to)) return 'flaps';
    return 'none';
  };
  // автомат: клавиши страницы, цифры на клавиатуре и рука прямо в сцене делают одно и то же
  vend.machine = box;
  box.key = (k) => void vend.key(k);
  box.take = (no) => void vend.drop(no);
  box.sound = (n, p) => sound.play(n, p);
  const desk = new Desk(world, vend, router, sound);
  box.still = calm.matches;
  box.name = (no) => vend.name(no);
  // коробка раскрылась: из неё вылетает название, а на новой странице встаёт в заголовок
  box.opened = (no) => unbox.pop(vend.name(no), innerWidth / 2, innerHeight * 0.62, INNER[no] === '#f3e8d0');
  // услуги: навели на строку или дошли клавишей, и на складе собирается её предмет
  world.dock.sound = (n, p, y) => (n === 'seat' ? sound.seat(y ?? 1) : sound.play(n, p));
  let broke = false;
  world.dock.onState = (whole) => {
    const en = root.lang === 'en';
    if (!whole) live(en ? 'Broken, putting it back together' : 'Сломано, собираю обратно');
    else if (broke) live(en ? 'Back together' : 'Собрано');
    broke = !whole;
  };
  const row = (e: Event) => {
    const li = e.target instanceof Element ? e.target.closest('.serv li') : null;
    if (li) world.dock.choose($$('.serv li').indexOf(li as HTMLElement));
  };
  document.addEventListener('pointerover', (e) => e.pointerType === 'mouse' && row(e));
  document.addEventListener('focusin', row);
  world.chain.sound = (n, p, i) => sound.chain(n, p, i);
  world.chain.onDone = () => {
    const en = root.lang === 'en';
    for (const b of $$('.push')) b.textContent = b.dataset.again ?? '';
    live(en ? 'The light is on, the room is ready' : 'Свет включён, комната готова');
  };
  // группа: хлопок слышно, а слово того, у кого сейчас мысль, загорается в тексте
  world.crew.sound = (n) => sound.play(n);
  world.crew.still = calm.matches;
  world.crew.onTurn = (i) => $$('.who button').forEach((s, k) => s.classList.toggle('on', k === i));
  // слова это кнопки: навели или дошли клавишей, и человек загорается; нажали, и он делает своё дело
  const who = (e: Event) => (e.target instanceof Element ? $$('.who button').indexOf(e.target.closest('.who button') as HTMLElement) : -1);
  for (const n of ['pointerover', 'focusin']) document.addEventListener(n, (e) => (world.crew.word = who(e)));
  document.addEventListener('focusout', () => (world.crew.word = -1));
  const walk = (href: string) => void router.go(new URL(href, location.href));
  const enter = (id: RoomId | 'machine') => {
    const spot = stage.spots.find((s) => s.id === id),
      a = $<HTMLAnchorElement>(`#menu [data-room="${id}"]`);
    if (!spot) return a ? walk(a.href) : undefined;
    // на главной входим в саму комнату: камера летит, страница встаёт на её место
    const st = world.track.stops[stage.spots.indexOf(spot)]!;
    sound.play('motor', 0.6);
    scrollTo({ top: st.a + (st.b - st.a) * 0.35, behavior: 'instant' });
    world.scroll(scrollY, true);
    world.travel(calm.matches ? 0.01 : 1.5);
  };
  // кто первым отвечает на руку: предмет сцены, потом герой, потом комната или дом
  hands.grips.push(
    unboxGrip(world, () => (root.lang === 'en' ? 'Open' : 'Открыть')),
    finaleGrip(world, () => ending.did('push')),
    machineGrip(world),
    dockGrip(world),
    chainGrip(world),
    holoGrip(world, sound),
    houseGrip(world, names, enter),
    deckGrip(world, sound),
    bathGrip(world, sound, bath.word, bath.pick),
    roomsGrip(world, sound),
  );
  // титры помнят, что гость сделал сам
  const pop = box.opened;
  box.opened = (no) => {
    ending.did('box');
    pop(no);
  };
  world.onFrame.push(() => {
    if (world.house.rooms.get('button')?.held) ending.did('button');
  });
  /** «Ещё дубль»: склейка, и фильм начинается сначала. */
  const again = async () => {
    deeds.next();
    if (document.body.dataset.path !== '/') return router.go(new URL(`${site}${root.lang === 'en' ? 'en/' : ''}`));
    const len = calm.matches ? 0.5 : 1.25;
    world.travel(len, calm.matches ? 'print' : 'flaps', true);
    await wait(len * 530);
    scrollTo({ top: 0, behavior: 'instant' });
    world.scroll(0, true);
    world.snap = true;
    ending.fill();
    world.release();
    if (calm.matches) return;
    // за закрытыми пластинами гасим павильон и поднимаем буквы, открылось: мотор
    take.arm();
    await wait(420);
    await take.run();
  };
  const work = (slug: string) => `${site}${root.lang === 'en' ? 'en/' : ''}works/${slug}/`;
  vend.soon = (slug, no) => {
    world.veil.paint(INNER[no] ?? '#f3e8d0');
    if (!slug) return;
    box.fetch(no);
    router.warm(work(slug));
    desk.ready(no);
    void world.house.load(box.film.room(no));
  };
  // камера уже в комнате: страница меняется в неподвижном кадре. Если гость пропустил фильм, экран закрыт картоном
  vend.open = (slug, _no, how) => void router.go(new URL(work(slug)), null, how === 'in' ? { cut: 'none', now: 1.25 } : box.film.on ? { cut: 'box' } : {});

  // на типовых страницах шапка уходит, пока читают, и возвращается, когда листают назад
  const nav = $('.nav')!;
  let turn = 0,
    gone = false;
  const head = () => {
    const y = scrollY,
      deep = world.ctx.page && y > innerHeight * 0.6;
    // turn: где человек последний раз повернул; мелкое дрожание прокрутки шапку не дёргает
    turn = gone ? Math.max(turn, y) : Math.min(turn, y);
    if (Math.abs(y - turn) > 40) [gone, turn] = [!gone, y];
    nav.classList.toggle('up', deep && gone && !menu.open && !nav.contains(document.activeElement));
    root.toggleAttribute('data-solid', deep);
  };
  addEventListener(
    'scroll',
    () => {
      world.scroll(scrollY);
      head();
    },
    { passive: true },
  );
  let vw = innerWidth,
    vh = innerHeight;
  addEventListener('resize', () => {
    // на телефоне адресная строка меняет только высоту: сцену из-за неё не пересобираем
    if (q.phone && innerWidth === vw && Math.abs(innerHeight - vh) < 140) return stage.measure();
    if (innerWidth < innerHeight !== q.tall) return location.reload();
    vw = innerWidth;
    vh = innerHeight;
    world.resize(vw, vh);
    stage.measure();
  });

  // загрузка: сначала то, что видно на первом кадре
  const first = document.body.dataset.scene as SceneId;
  let got = 0;
  const people = world.people();
  // имя гостя на стене пустой комнаты, которая загорается в конце цепочки
  const wall = () => world.chain.write(guest() || (root.lang === 'en' ? 'Yours goes here' : 'Здесь будет ваш'));
  // крупные куски мира: каждый грузим один раз, а тот, что нужен первой странице, раньше остальных
  const big = {
      machine: () => world.vendor.load(),
      crew: () => people.then(() => world.crew.load(world.holos)),
      services: () => Promise.all([people, world.dock.load(world.assets)]),
      steps: () => Promise.all([world.chain.load().then(wall), world.house.load('empty')]),
      about: () => world.deck.load(),
      faq: () => world.dark.load(),
    },
    asked = new Map<string, Promise<unknown>>(),
    piece = (k: keyof typeof big) => asked.get(k) ?? asked.set(k, big[k]()).get(k)!;
  // меню просит сцену, которой ещё нет: везём её первой, а кабина едет мимо этажей, пока она не готова
  const floors = new Set<SceneId>(['hero', 'yours']);
  menu.fetch = (id) => {
    if (floors.has(id)) return;
    const got = id in big ? piece(id as keyof typeof big).then(() => world.prepare()) : world.house.load(id as AnyRoom);
    got.then(() => floors.add(id)).catch(() => {});
  };
  world.gate.ready = (id) => floors.has(id);
  const jobs = [
    world.start(short(guest()).toUpperCase() || 'SAMANDAR'),
    world.pavilion.house(),
    world.pavilion.set(),
    world.ground(),
    people,
    document.fonts.ready,
    ...(world.house.rooms.has(first as AnyRoom) ? [world.house.load(first as AnyRoom)] : []),
    ...(first in big ? [piece(first as keyof typeof big)] : []),
  ];
  // последняя работа: собрать шейдеры и снять два кадра в темноте, чтобы первый показ шёл ровно
  jobs.forEach((j) => void j.then(() => intro.progress(++got / (jobs.length + 1))));
  const pump = setInterval(() => world.assets.pump(), 8),
    take = new Take(world);
  take.sound = (n, k) => sound.play(n, k);
  void jobs[0]!.then(() => {
    if (world.typist) world.typist.sound = (n, k) => sound.play(n, k);
  });
  const warm = Promise.allSettled(jobs).then(async () => {
    world.resize(innerWidth, innerHeight);
    ending.link();
    page();
    world.scroll(0, true);
    clearInterval(pump);
    if (first === 'hero' && !calm.matches) take[intro.short ? 'stay' : 'arm']();
    world.frame(0.016);
    await world.prepare();
    world.frame(0.016);
  });
  await intro.count(warm);

  // круг кадра
  let last = performance.now(),
    near = false;
  const loop = (t: number) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, Math.max(0.001, (t - last) / 1000));
    last = t;
    hands.frame(dt);
    world.frame(dt);
    stage.frame(world.now);
    desk.frame();
    sleeve.frame(dt);
    sound.spin(stage.scene === 'about' && world.deck.group.visible, world.deck.pos, world.deck.rate, world.deck.track, world.deck.held);
    if (box.close !== near) root.toggleAttribute('data-box', (near = box.close));
    menu.frame();
    navbar.frame(dt);
    cursor.frame(dt);
    const beat = sound.beats();
    world.holos.beat = beat === null ? 0 : Math.exp(-4 * (beat - Math.floor(beat)));
    lift.style.transform = `translate3d(0,${stage.progress(world.y) * (bar.clientHeight - 22)}px,0)`;
    if (sound.on) for (const [i, b] of $$('.snd i').entries()) b.style.transform = `scaleY(${0.25 + sound.level() * (0.5 + 0.5 * Math.sin(t / 90 + i * 2))})`;
  };
  requestAnimationFrame((t) => loop((last = t)));
  await intro.play(world, take, () => sound.play('lamp'));
  root.classList.remove('intro');
  root.classList.add('ready');
  count.page();
  // спрашиваем, когда человек уже осмотрелся
  setTimeout(() => count.ask(), 15000);
  if (location.hash) {
    router.anchor(location.hash);
    // браузер мог прыгнуть к якорю раньше нас, тогда события прокрутки уже не будет
    world.scroll(scrollY, true);
  } else {
    // обновили страницу или вернулись с чужого сайта: стоим там же, где стояли
    const how = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined,
      y = (history.state as { y?: number } | null)?.y;
    if (y && how?.type !== 'navigate') scrollTo({ top: y, behavior: 'instant' });
  }
  // остальное догружаем, пока человек смотрит: сначала то, что сейчас в кадре, дальше по пути камеры
  const path: (RoomId | keyof typeof big)[] = ['smile', 'klawis', 'button', 'machine', 'softly', 'wash', 'photo', 'crew', 'services', 'meeting', 'steps', 'vr', 'about', 'empty', 'server', 'faq'],
    here = world.track.at(scrollY).id as RoomId;
  if (path.includes(here)) path.unshift(here);
  for (const id of path) await (id in big ? piece(id as keyof typeof big) : world.house.load(id as RoomId)).then(() => (id in big ? world.prepare() : undefined)).catch(() => {});
}
