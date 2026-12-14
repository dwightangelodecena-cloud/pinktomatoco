// Before/after contact sheets (12 products each) for checking a batch by eye.
// Usage: node grid.mjs <outDir>
import { readdirSync } from 'node:fs';
import sharp from 'sharp';

const [dir] = process.argv.slice(2);
const ids = readdirSync(dir).map((f) => f.match(/^(\d+)-studio\.jpg$/)).filter(Boolean).map((m) => m[1]).sort((a, b) => a - b);
const T = 300, cols = 4, per = 12;
for (let s = 0; s * per < ids.length; s++) {
  const part = ids.slice(s * per, s * per + per), comps = [];
  for (const [i, id] of part.entries()) {
    const x = (i % cols) * (T * 2 + 16), y = Math.floor(i / cols) * (T + 40);
    comps.push({ input: await sharp(`${dir}/${id}-before.jpg`).resize(T, T, { fit: 'contain', background: '#fff' }).toBuffer(), left: x, top: y + 30 });
    comps.push({ input: await sharp(`${dir}/${id}-studio.jpg`).resize(T, T).toBuffer(), left: x + T, top: y + 30 });
    comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${T * 2}" height="28"><text x="4" y="21" font-family="Arial" font-size="20" font-weight="bold" fill="#c8474f">#${id}</text></svg>`), left: x, top: y });
  }
  await sharp({ create: { width: cols * (T * 2 + 16), height: Math.ceil(part.length / cols) * (T + 40), channels: 3, background: '#ffffff' } })
    .composite(comps).jpeg({ quality: 82 }).toFile(`${dir}/grid-${s + 1}.jpg`);
  console.log('grid', s + 1, part.join(','));
}
