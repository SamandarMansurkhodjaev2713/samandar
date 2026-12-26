// Сжимает запечённые куски: EXR -> KTX2, GLB -> meshopt. node scripts/pack.mjs имя[:сторона] ...
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { encodeToKTX2 } from 'ktx2-encoder';

const root = path.resolve(import.meta.dirname, '..');
const out = `${root}/art/out`;
const dst = `${root}/public/world`;
const py = `${os.homedir()}/Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13`;
fs.mkdirSync(dst, { recursive: true });

async function texture(name, side, file, uastc) {
  const raw = `${out}/${name}.${side}.rgba`;
  execFileSync(py, [`${root}/art/look.py`, `${out}/${name}.exr`, raw, '0', String(side)]);
  const data = new Uint8Array(fs.readFileSync(raw));
  fs.rmSync(raw);
  const ktx = await encodeToKTX2(data, {
    isUASTC: uastc,
    isKTX2File: true,
    generateMipmap: true,
    isPerceptual: true,
    isSetKTX2SRGBTransferFunc: true,
    needSupercompression: true,
    qualityLevel: 235,
    compressionLevel: 3,
    enableRDO: uastc,
    rdoQualityLevel: 1.2,
    imageDecoder: async (d) => ({ data: d, width: side, height: side }),
  });
  fs.writeFileSync(`${dst}/${file}.ktx2`, ktx);
  return ktx.length;
}

for (const arg of process.argv.slice(2)) {
  const [name, side = '2048', mode = 'etc'] = arg.split(':');
  const t = Date.now();
  const mesh = `${dst}/${name}.glb`;
  if (fs.existsSync(`${out}/${name}.glb`)) execFileSync('npx', ['gltfpack', '-i', `${out}/${name}.glb`, '-o', mesh, '-cc', '-kn', '-vp', '14', '-vtf', '-kv', '-vn', '8'], { cwd: root });
  const big = await texture(name, +side, name, mode === 'uastc');
  const small = await texture(name, +side / 2, `${name}.s`, mode === 'uastc');
  console.log(name, 'сетка', fs.statSync(mesh).size >> 10, 'КБ, текстура', big >> 10, '/', small >> 10, 'КБ', ((Date.now() - t) / 1000).toFixed(1), 'с');
}
