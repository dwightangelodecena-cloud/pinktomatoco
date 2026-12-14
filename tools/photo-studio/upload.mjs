// Adds each <id>-studio.jpg in a folder as that product's main image. Old images stay.
// Writes <dir>/backup.json (old main image per product) so you can switch back.
// Usage: node upload.mjs <admin/.dev.vars> <dir> <dry | upload | revert>
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { readVars, store } from './lib.mjs';

const [devVars, dir, mode = 'dry'] = process.argv.slice(2);
const bc = store(readVars(devVars));
const backupFile = `${dir}/backup.json`;
const backup = existsSync(backupFile) ? JSON.parse(readFileSync(backupFile, 'utf8')) : {};
const save = () => writeFileSync(backupFile, JSON.stringify(backup, null, 1));

if (mode === 'revert') {
  for (const [pid, b] of Object.entries(backup)) {
    await bc(`/v3/catalog/products/${pid}/images/${b.oldThumb}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ is_thumbnail: true, sort_order: 0 }) });
    await bc(`/v3/catalog/products/${pid}/images/${b.newId}`, { method: 'DELETE' });
    delete backup[pid]; save(); console.log('reverted', pid);
  }
} else {
  const ids = readdirSync(dir).map((f) => f.match(/^(\d+)-studio\.jpg$/)).filter(Boolean).map((m) => m[1]);
  for (const pid of ids) {
    if (backup[pid]) { console.log(pid, 'already done'); continue; }
    const { data: imgs } = await bc(`/v3/catalog/products/${pid}/images`);
    const thumb = imgs.find((i) => i.is_thumbnail) || imgs[0];
    if (mode !== 'upload') { console.log(pid, 'images', imgs.length, 'main', thumb && thumb.id); continue; }
    const fd = new FormData();
    fd.append('image_file', new Blob([readFileSync(`${dir}/${pid}-studio.jpg`)], { type: 'image/jpeg' }), `${pid}-studio.jpg`);
    fd.append('is_thumbnail', 'true');
    fd.append('sort_order', '0');
    const { data: made } = await bc(`/v3/catalog/products/${pid}/images`, { method: 'POST', body: fd });
    backup[pid] = { oldThumb: thumb.id, newId: made.id }; save();
    console.log(pid, 'uploaded', made.id, 'old main kept', thumb.id);
  }
}
