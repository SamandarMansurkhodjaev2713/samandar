// Сжимает куски павильона, у которых текстура не свет, а цвет и шероховатость (буквы, пол, метки).
// node art/pav_pack.mjs режим:имя:размер:файл[:uastc|etc][:качество] ...   режимы в pav_tex.py; mesh:имя[:v] пакует сетку (v: положение без сжатия масштаба)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { encodeToKTX2 } from 'ktx2-encoder';

const root = path.resolve(import.meta.dirname, '..'), out = `${root}/art/out`, dst = `${root}/public/world`, py = `${os.homedir()}/Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13`;
fs.mkdirSync(dst, { recursive: true });
const say = console.log; console.log = (...a) => (/slice|Slice|Mode:|basis_/.test(String(a[0])) ? 0 : say(...a));
const four = (v) => Math.max(4, Math.round(v / 4) * 4);

async function tex(mode, name, w, h, file, uastc, q) {
  const raw = `${out}/${file}.${w}.rgba`;
  execFileSync(py, [`${root}/art/pav_tex.py`, mode, name, `${w}x${h}`, raw, ...(file.endsWith('.s') ? [] : [`${out}/${file}`])], { stdio: ['ignore', 'inherit', 'inherit'] });
  const data = new Uint8Array(fs.readFileSync(raw)); fs.rmSync(raw);
  const ktx = await encodeToKTX2(data, { isUASTC: uastc, isKTX2File: true, generateMipmap: true, isPerceptual: mode.startsWith('look'), isSetKTX2SRGBTransferFunc: mode.startsWith('look'), needSupercompression: true, qualityLevel: q, compressionLevel: 3, enableRDO: uastc, rdoQualityLevel: 1.2, imageDecoder: async (d) => ({ data: d, width: w, height: h }) });
  fs.writeFileSync(`${dst}/${file}.ktx2`, ktx); return ktx.length;
}

for (const arg of process.argv.slice(2)) {
  const [mode, name, size, file, kind = 'etc', q = '235'] = arg.split(':'), t = Date.now();
  if (mode === 'mesh') { execFileSync('npx', ['gltfpack', '-i', `${out}/${name}.glb`, '-o', `${dst}/${name}.glb`, '-cc', '-kn', ...(size === 'v' ? ['-vpf', '-vtf'] : ['-vp', '14', '-vtf']), '-kv', '-vn', size === 'v' ? '10' : '8'], { cwd: root }); console.log(name, 'сетка', fs.statSync(`${dst}/${name}.glb`).size >> 10, 'КБ'); continue; }
  const [w, h = w] = size.split('x').map(Number), a = await tex(mode, name, w, h, file, kind === 'uastc', +q), b = await tex(mode, name, four(w / 2), four(h / 2), `${file}.s`, kind === 'uastc', +q);
  console.log(file, a >> 10, '/', b >> 10, 'КБ', ((Date.now() - t) / 1000).toFixed(1), 'с');
}
