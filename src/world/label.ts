import * as T from 'three';

/** Этикетка стороны Б: кремовая бумага, та же вёрстка. Рисуется один раз. */
export const labelB = (like: T.Texture) => {
  const c = document.createElement('canvas'),
    n = (c.width = c.height = 512),
    g = c.getContext('2d')!,
    t = new T.CanvasTexture(c);
  const draw = () => {
    const en = document.documentElement.lang === 'en';
    g.setTransform(1, 0, 0, 1, 0, 0);
    // свет такой же, как на запечённой этикетке: слева теплее и ярче
    const lit = g.createLinearGradient(0, 0, n, n);
    lit.addColorStop(0, '#f3e6c8');
    lit.addColorStop(1, '#c9b993');
    g.fillStyle = lit;
    g.fillRect(0, 0, n, n);
    g.translate(n / 2, n / 2);
    g.strokeStyle = 'rgba(30,22,14,.34)';
    g.lineWidth = 2;
    for (const r of [246, 238, 92]) {
      g.beginPath();
      g.arc(0, 0, r, 0, 7);
      g.stroke();
    }
    g.fillStyle = '#17130f';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const face = getComputedStyle(document.documentElement).getPropertyValue('--head');
    g.font = `800 128px ${face}`;
    g.fillText(en ? 'B' : 'Б', 0, -150);
    g.font = `800 74px ${face}`;
    g.fillText(en ? 'What I love' : 'Что я люблю', 0, 138);
    g.font = `600 24px ${face}`;
    g.fillText(en ? '1 Cameras   2 Sound   3 Games' : '1 Камеры   2 Звук   3 Игры', 0, 196);
    t.needsUpdate = true;
  };
  draw();
  void document.fonts.load('800 74px Sofia', 'Что я люблю What I love').then(draw);
  t.colorSpace = like.colorSpace;
  t.anisotropy = 8;
  t.flipY = false;
  return { t, draw };
};
