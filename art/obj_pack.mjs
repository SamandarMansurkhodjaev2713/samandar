// Сжимает предметы: EXR -> KTX2 (полный и половинный), GLB -> meshopt. node art/obj_pack.mjs имя[:сторона] ...
// Вид и экспозиция каждого предмета записаны здесь: автомат и коробки утверждены в «нейтральном» виде, остальное в AgX.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { encodeToKTX2 } from 'ktx2-encoder';

const root = path.resolve(import.meta.dirname, '..');
const out = `${root}/art/out`;
const dst = `${root}/public/world`;
const py = `${os.homedir()}/Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13`;
const LOOK = [
  [/^obj_(machine|shelf|pult)$/, 'neutral', -0.5],
  [/^obj_box/, 'neutral', 0],
  [/^obj_label$/, 'agx', 0.2],
  [/./, 'agx', 0],
];
fs.mkdirSync(dst, { recursive: true });

async function texture(name, side, file) {
  const raw = `${out}/${name}.${side}.rgba`;
  const [, view, ev] = LOOK.find(([re]) => re.test(name));
  execFileSync(py, [`${root}/art/obj_look.py`, `${out}/${name}.exr`, raw, view, String(ev), String(side)]);
  const data = new Uint8Array(fs.readFileSync(raw));
  const height = data.length / 4 / side;
  fs.rmSync(raw);
  const ktx = await encodeToKTX2(data, {
    isUASTC: false,
    isKTX2File: true,
    generateMipmap: true,
    isPerceptual: true,
    isSetKTX2SRGBTransferFunc: true,
    needSupercompression: true,
    qualityLevel: 235,
    compressionLevel: 3,
    imageDecoder: async (d) => ({ data: d, width: side, height }),
  });
  fs.writeFileSync(`${dst}/${file}.ktx2`, ktx);
  return ktx.length;
}

for (const arg of process.argv.slice(2)) {
  const [name, side = '2048'] = arg.split(':');
  const t = Date.now();
  const mesh = `${dst}/${name}.glb`;
  if (fs.existsSync(`${out}/${name}.glb`)) execFileSync('npx', ['gltfpack', '-i', `${out}/${name}.glb`, '-o', mesh, '-cc', '-kn', '-km', '-vp', '14', '-vtf', '-kv', '-vn', '8'], { cwd: root });
  let line = `${name} сетка ${fs.existsSync(mesh) ? fs.statSync(mesh).size >> 10 : 0} КБ`;
  if (fs.existsSync(`${out}/${name}.exr`)) line += `, текстура ${(await texture(name, +side, name)) >> 10} / ${(await texture(name, +side / 2, `${name}.s`)) >> 10} КБ`;
  console.log(line, `${((Date.now() - t) / 1000).toFixed(1)} с`);
}
