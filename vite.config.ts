import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig } from 'vite';

const here = import.meta.dirname,
  web = resolve(here, 'web');
const pages = readdirSync(web, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.html'))
  .map((f) => join(web, f));

/** Страницы собирает scripts/pages.mjs в web/, поэтому корень там, а код и файлы лежат рядом. */
export default defineConfig({
  root: web,
  base: './',
  publicDir: resolve(here, 'public'),
  resolve: { alias: { '/src': resolve(here, 'src') } },
  server: { fs: { allow: [here] } },
  build: {
    target: 'es2022',
    outDir: resolve(here, 'dist'),
    emptyOutDir: true,
    modulePreload: { polyfill: false },
    rollupOptions: { input: pages },
  },
});
