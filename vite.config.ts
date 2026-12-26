import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const here = import.meta.dirname,
  web = resolve(here, 'web');
const pages = readdirSync(web, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.html'))
  .map((f) => join(web, f));

/** 404 хостинг отдаёт с любого адреса, поэтому её файлам нужны полные пути, а не относительные. */
const lost = (): Plugin => ({
  name: 'lost',
  apply: 'build',
  writeBundle({ dir }) {
    const at = new URL(process.env.SITE_URL || 'http://localhost').pathname.replace(/\/$/, ''),
      file = join(dir!, '404.html');
    writeFileSync(file, readFileSync(file, 'utf8').replace(/(href|src)="\.\//g, `$1="${at}/`));
  },
});

/** Страницы собирает scripts/pages.mjs в web/, поэтому корень там, а код и файлы лежат рядом. */
export default defineConfig({
  root: web,
  base: './',
  plugins: [lost()],
  define: Object.fromEntries(['METRIKA_ID', 'GA_ID', 'CF_BEACON'].map((k) => [`import.meta.env.${k}`, JSON.stringify(process.env[k] ?? '')])),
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
