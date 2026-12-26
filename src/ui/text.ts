import { $$ } from './dom.ts';

/** Заголовок делится на буквы-пластины, фраза на слова. Скринридер читает целую строку. */
const chars = (el: HTMLElement) => {
  const full = el.textContent.replace(/\s+/g, ' ').trim();
  let i = 0;
  const walk = (n: Node) => {
    for (const k of [...n.childNodes]) {
      if (k instanceof HTMLElement) walk(k);
      else if (k.nodeType === Node.TEXT_NODE && k.textContent?.trim()) {
        const f = document.createDocumentFragment();
        for (const part of k.textContent.split(/([ \n\t]+)/)) {
          if (!part) continue;
          if (/^[ \n\t]+$/.test(part)) {
            f.append(' ');
            continue;
          }
          const w = document.createElement('span');
          w.className = 'wd';
          for (const ch of part) {
            const c = document.createElement('span');
            c.className = 'ch';
            c.style.setProperty('--i', String(i++));
            c.textContent = ch;
            w.append(c);
          }
          f.append(w);
        }
        k.replaceWith(f);
      }
    }
  };
  walk(el);
  const box = document.createElement('span');
  box.setAttribute('aria-hidden', 'true');
  box.append(...el.childNodes);
  const say = document.createElement('span');
  say.className = 'sr';
  say.textContent = full;
  el.append(say, box);
  el.classList.add('flip');
};

const words = (el: HTMLElement) => {
  let i = 0;
  for (const k of [...el.childNodes]) {
    if (k.nodeType !== Node.TEXT_NODE || !k.textContent?.trim()) continue;
    const f = document.createDocumentFragment();
    for (const part of k.textContent.split(/( +|\n)/)) {
      if (!part.trim()) {
        f.append(part);
        continue;
      }
      const w = document.createElement('span');
      w.className = 'sb';
      w.style.setProperty('--i', String(i++));
      w.textContent = part;
      f.append(w);
    }
    k.replaceWith(f);
  }
  el.classList.add('subs');
};

export const split = (root: ParentNode) => {
  $$('.tx h1, .tx h2, .job h2, .mine h2, .end h2, .way h2, .pre h2, .sheet h2, .foot .big, .what .big', root).forEach(chars);
  // у длинных секций на сцене заголовок ждёт своей очереди сам
  for (const h of $$('.shelf h2, .side h2, .tray h2, .first h2, .brief h2', root)) {
    chars(h);
    h.classList.add('own');
  }
  $$('.tx > p:not(.row):not(.back):not(.say), .end > p:not(.row):not(.aside), .job > p:not(.say), .mine > p', root).forEach(words);
};
