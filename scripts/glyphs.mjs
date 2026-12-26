// Контуры букв для вывески гостя: Sofia Sans Extra Condensed (OFL) -> public/world/glyphs.json
import fs from 'node:fs';
import * as fontkit from 'fontkit';

const dir = 'node_modules/@fontsource-variable/sofia-sans-extra-condensed/files/sofia-sans-extra-condensed';
const open = (s) => fontkit.create(fs.readFileSync(`${dir}-${s}-wght-normal.woff2`)).getVariation({ wght: 800 });
const sets = [
  ['latin', "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&.,!?'+-"],
  ['latin-ext', 'ĞŞŻŁ'],
  ['cyrillic', 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'],
  ['cyrillic-ext', 'ЎҚҒҲ'],
];
const out = {};
for (const [set, chars] of sets) {
  const f = open(set);
  const cap = f.capHeight;
  for (const ch of chars) {
    const g = f.glyphForCodePoint(ch.codePointAt(0));
    if (!g || g.id === 0) {
      console.log('нет', ch);
      continue;
    }
    const r = (v) => Math.round((v / cap) * 1000) / 1000;
    out[ch] = { w: r(g.advanceWidth), d: g.path.commands.map((c) => ({ moveTo: 'M', lineTo: 'L', quadraticCurveTo: 'Q', bezierCurveTo: 'C', closePath: 'Z' })[c.command] + c.args.map(r).join(' ')).join('') };
  }
}
fs.writeFileSync('public/world/glyphs.json', JSON.stringify(out));
console.log(Object.keys(out).length, 'букв', fs.statSync('public/world/glyphs.json').size >> 10, 'КБ');
