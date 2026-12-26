import { $, calm, fine, make } from './dom.ts';

const HIT = 'a, button, summary, input, textarea, select, label';

/** Курсор это рамка автофокуса: ездит за мышью и сходится на том, что можно нажать. */
export class Cursor {
  readonly el = make('div', '', '<i></i><i></i><i></i><i></i><b></b><span></span>');
  private readonly corners: HTMLElement[];
  private readonly label: HTMLElement;
  private x = -100;
  private y = -100;
  private box = { x: -100, y: -100, w: 34, h: 34 };
  private target: Element | null = null;
  private press = 0;
  private said = '';
  /** над миром есть что нажать */
  hot = false;
  down = false;

  constructor() {
    this.el.id = 'cur';
    this.el.setAttribute('aria-hidden', 'true');
    this.corners = [...this.el.querySelectorAll('i')];
    this.label = this.el.querySelector('span')!;
    if (!fine.matches) return;
    document.body.append(this.el);
    addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType !== 'mouse') return;
        if (!document.documentElement.classList.contains('cur')) {
          document.documentElement.classList.add('cur');
          this.box.x = e.clientX;
          this.box.y = e.clientY;
        }
        this.el.classList.add('on');
        this.x = e.clientX;
        this.y = e.clientY;
        this.target = e.target instanceof Element ? e.target.closest(HIT) : null;
      },
      { passive: true },
    );
    document.documentElement.addEventListener('pointerleave', () => this.el.classList.remove('on'));
    addEventListener('pointerdown', () => (this.down = true));
    addEventListener('pointerup', () => (this.down = false));
  }

  say(text: string) {
    if (text === this.said) return;
    this.said = text;
    if (text) this.label.textContent = text;
    this.el.classList.toggle('say', text !== '');
  }

  frame(dt: number) {
    if (!this.el.isConnected || !this.el.classList.contains('on')) return;
    if (this.target && !this.target.isConnected) this.target = null;
    const t = this.target,
      b = this.box,
      k = calm.matches ? 1 : 1 - Math.exp(-dt * 20);
    this.press += ((this.down ? 1 : 0) - this.press) * (1 - Math.exp(-dt * 30));
    let gx = this.x,
      gy = this.y,
      gw = this.hot ? 54 : 34,
      gh = gw;
    if (t) {
      const r = t.getBoundingClientRect();
      if (r.width < innerWidth * 0.6 && r.height < innerHeight * 0.5) {
        gx = r.left + r.width / 2 + (this.x - r.left - r.width / 2) * 0.05;
        gy = r.top + r.height / 2 + (this.y - r.top - r.height / 2) * 0.08;
        gw = r.width + 16;
        gh = r.height + 12;
      }
    }
    gw -= this.press * 9;
    gh -= this.press * 9;
    const far = t || Math.abs(gw - b.w) > 1;
    b.x += (gx - b.x) * (far ? k : Math.min(1, k * 1.7));
    b.y += (gy - b.y) * (far ? k : Math.min(1, k * 1.7));
    b.w += (gw - b.w) * k;
    b.h += (gh - b.h) * k;
    const x = b.x - this.x,
      y = b.y - this.y,
      w = b.w / 2,
      h = b.h / 2,
      at = [
        [-w, -h],
        [w - 11, -h],
        [w - 11, h - 11],
        [-w, h - 11],
      ] as const;
    this.el.style.transform = `translate3d(${this.x}px,${this.y}px,0)`;
    this.corners.forEach((c, i) => (c.style.transform = `translate3d(${x + at[i]![0]}px,${y + at[i]![1]}px,0)`));
    this.el.classList.toggle('hot', Boolean(t) || this.hot);
  }

  static get enabled() {
    return $('#cur') !== null;
  }
}
