// Временная серая текстура, пока художник печёт настоящую: node scripts/draft.mjs имя ...
import { encodeToKTX2 } from 'ktx2-encoder';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
for (const n of process.argv.slice(2)) {
  execFileSync('npx', ['gltfpack', '-i', `art/out/${n}.glb`, '-o', `public/world/${n}.glb`, '-cc', '-kn', '-km', '-vp', '14', '-vtf', '-kv', '-vn', '8']);
  for (const s of ['', '.s']) {
    if (fs.existsSync(`public/world/${n}${s}.ktx2`)) continue;
    const d = new Uint8Array(64 * 64 * 4);
    for (let i = 0; i < 4096; i++) d.set([(i % 64) * 2 + 60, 110, ((i / 64) | 0) * 2 + 60, 255], i * 4);
    fs.writeFileSync(`public/world/${n}${s}.ktx2`, await encodeToKTX2(d, { isUASTC: false, isKTX2File: true, generateMipmap: true, imageDecoder: async (x) => ({ data: x, width: 64, height: 64 }) }));
  }
  console.log(n);
}
