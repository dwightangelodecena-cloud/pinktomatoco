// Makes a studio-style photo from each product's main image:
// cut out, colour-corrected, sharpened, centred on a warm backdrop with a soft shadow.
// Usage: node studio.mjs <admin/.dev.vars> <outDir> <all | id,id,...> [--hang]
//   --hang  for hanging car diffusers: bigger, centred, no floor shadow (the cord would make it float)
import { writeFileSync, mkdirSync } from 'node:fs';
import { removeBackground } from '@imgly/background-removal-node';
import sharp from 'sharp';
import { readVars, store } from './lib.mjs';

const [devVars, outDir, only = 'all', flag] = process.argv.slice(2);
const hang = flag === '--hang';
const bc = store(readVars(devVars));
const ids = only === 'all' ? null : only.split(',').map(Number);
const products = [];
for (let page = 1; ; page++) {
  const { data, meta } = await bc(`/v3/catalog/products?is_visible=true&limit=250&page=${page}&include=images&include_fields=id,name`);
  products.push(...data);
  if (page >= meta.pagination.total_pages) break;
}
const todo = products.filter((p) => (!ids || ids.includes(p.id)) && p.images.length);
mkdirSync(outDir, { recursive: true });

const S = 1600;
const backdrop = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">
<defs><radialGradient id="g" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="#fdf8f5"/><stop offset=".6" stop-color="#f6ebe4"/><stop offset="1" stop-color="#ead8cd"/></radialGradient>
<linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#efe0d6" stop-opacity="0"/><stop offset="1" stop-color="#e4cfc2" stop-opacity=".7"/></linearGradient></defs>
<rect width="100%" height="100%" fill="url(#g)"/><rect y="${S * 0.72}" width="100%" height="${S * 0.28}" fill="url(#f)"/></svg>`);

for (const p of todo) {
  try {
    const main = p.images.find((i) => i.is_thumbnail) || p.images[0];
    const input = Buffer.from(await (await fetch(main.url_zoom)).arrayBuffer());
    writeFileSync(`${outDir}/${p.id}-before.jpg`, await sharp(input).rotate().resize(800, 800, { fit: 'contain', background: '#fff' }).jpeg().toBuffer());
    const jpg = await sharp(input).rotate().resize({ width: 1600, height: 1600, fit: 'inside' }).jpeg({ quality: 95 }).toBuffer();
    const blob = await removeBackground(new Blob([jpg], { type: 'image/jpeg' }), { model: 'medium', output: { format: 'image/png' } });
    let cut = await sharp(Buffer.from(await blob.arrayBuffer())).trim({ threshold: 10 }).png().toBuffer();
    const alpha = await sharp(cut).extractChannel(3).toBuffer();
    const rgb = await sharp(cut).removeAlpha().normalise({ lower: 1, upper: 99 }).modulate({ brightness: 1.04, saturation: 1.08 })
      .linear(1.04, -4).sharpen({ sigma: 1.1, m1: 0.6, m2: 2 }).toBuffer();
    cut = await sharp(rgb).joinChannel(alpha).png().toBuffer();
    const sized = await sharp(cut).resize({ width: Math.round(S * (hang ? 0.78 : 0.7)), height: Math.round(S * (hang ? 0.8 : 0.66)), fit: 'inside' }).png().toBuffer();
    const { width: w, height: h } = await sharp(sized).metadata();
    const left = Math.round((S - w) / 2);
    const floor = hang ? Math.round((S + h) / 2) : Math.round(S * 0.86);
    const shadow = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}"><defs><filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="30"/></filter><filter id="c" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="10"/></filter></defs>
<ellipse cx="${S / 2}" cy="${floor - w * 0.05}" rx="${w * 0.5}" ry="${w * 0.075}" fill="#5a3a30" opacity=".30" filter="url(#b)"/>
<ellipse cx="${S / 2}" cy="${floor - w * 0.03}" rx="${w * 0.42}" ry="${w * 0.04}" fill="#3b2420" opacity=".45" filter="url(#c)"/></svg>`);
    const layers = hang ? [] : [{ input: shadow }];
    layers.push({ input: sized, left, top: floor - h });
    const out = await sharp(backdrop).composite(layers).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
    writeFileSync(`${outDir}/${p.id}-studio.jpg`, out);
    console.log(p.id, p.name, Math.round(out.length / 1024) + 'KB');
  } catch (e) { console.log(p.id, p.name, 'FAILED', e.message.slice(0, 100)); }
}
