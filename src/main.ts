import './styles/site.css';
import { Intro } from './ui/intro.ts';

const root = document.documentElement;

/** Без WebGL 2 сайт остаётся обычной страницей с текстом и картинками. */
const plain = () => {
  document.getElementById('intro')?.remove();
  root.classList.add('flat');
  root.classList.remove('js', 'intro');
};

/** Сразу показываем пролог, а сцену и три мегабайта к ней везём следом. */
async function boot() {
  const probe = document.createElement('canvas').getContext('webgl2');
  if (!probe || new URLSearchParams(location.search).has('flat')) return plain();
  probe.getExtension('WEBGL_lose_context')?.loseContext();
  const en = root.lang === 'en',
    intro = new Intro(
      en ? { load: 'Lights warming up', of: '{n} of {all}', skip: 'Skip the intro', flat: 'Open without 3D' } : { load: 'Включаю приборы', of: '{n} из {all}', skip: 'Пропустить вступление', flat: 'Открыть без 3D' },
      document.body.dataset.scene === 'hero',
    );
  scrollTo(0, 0);
  root.classList.add('intro');
  try {
    const { app } = await import('./app.ts');
    await app(intro, plain);
  } catch (e) {
    console.error(e);
    plain();
  }
}

void boot();
