export const $ = <E extends Element = HTMLElement>(q: string, root: ParentNode = document) => root.querySelector<E>(q);
export const $$ = <E extends Element = HTMLElement>(q: string, root: ParentNode = document) => [...root.querySelectorAll<E>(q)];
export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const make = (tag: string, cls = '', html = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};
/** Человек просил меньше движения в настройках системы. */
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const fine = matchMedia('(hover: hover) and (pointer: fine)');

export const out3 = (t: number) => 1 - (1 - t) ** 3;
export const inout = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Число едет от 0 до 1 за ms. Возвращает обещание, которое всегда выполняется. */
export const tween = (ms: number, fn: (t: number) => void, ease: (t: number) => number = out3) =>
  new Promise<void>((done) => {
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - t0) / ms));
      fn(ease(t));
      if (t < 1) requestAnimationFrame(step);
      else done();
    };
    requestAnimationFrame(step);
  });

export const live = (text: string) => {
  const e = $('#live');
  if (e) e.textContent = text;
};
