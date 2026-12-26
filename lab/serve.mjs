// node lab/serve.mjs <папка> <порт>: раздаёт готовую сборку только на этом компьютере. Отдельно от Vite, чтобы ссылка жила во время тестов.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
const root = resolve(process.argv[2] ?? 'dist'),
  port = Number(process.argv[3] ?? 4398),
  kinds = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.glb': 'model/gltf-binary' };
createServer((q, r) => {
  let f = normalize(join(root, decodeURIComponent(new URL(q.url ?? '/', 'http://x').pathname)));
  if (f !== root && !f.startsWith(root + '/')) return r.writeHead(403).end();
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  let code = 200;
  if (!existsSync(f)) [f, code] = [join(root, '404.html'), 404];
  r.writeHead(code, { 'content-type': kinds[extname(f)] ?? 'application/octet-stream', 'content-length': statSync(f).size, 'cache-control': 'no-cache' });
  if (q.method === 'HEAD') r.end();
  else createReadStream(f).pipe(r);
}).listen(port, '127.0.0.1');
