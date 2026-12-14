// After upload: downloads each old main photo to <saveDir>, then deletes it from the product.
// Writes <saveDir>/removed.json. After this, "upload.mjs revert" no longer works; re-upload from saveDir instead.
// Usage: node remove-old.mjs <admin/.dev.vars> <dir>/backup.json <saveDir>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { readVars, store } from './lib.mjs';

const [devVars, backupFile, saveDir] = process.argv.slice(2);
const bc = store(readVars(devVars));
const backup = JSON.parse(readFileSync(backupFile, 'utf8'));
mkdirSync(saveDir, { recursive: true });
const removed = {};
for (const [pid, b] of Object.entries(backup)) {
  let img;
  try { ({ data: img } = await bc(`/v3/catalog/products/${pid}/images/${b.oldThumb}`)); } catch { console.log(pid, 'old photo already gone'); continue; }
  const bytes = Buffer.from(await (await fetch(img.url_zoom)).arrayBuffer());
  if (bytes.length < 2000) { console.log(pid, 'download looked wrong, NOT deleted'); continue; }
  const ext = (img.image_file.match(/\.(\w+)$/) || [, 'jpg'])[1];
  writeFileSync(`${saveDir}/${pid}-old-main.${ext}`, bytes);
  await bc(`/v3/catalog/products/${pid}/images/${b.oldThumb}`, { method: 'DELETE' });
  removed[pid] = { oldThumb: b.oldThumb, file: `${pid}-old-main.${ext}`, newMain: b.newId };
  writeFileSync(`${saveDir}/removed.json`, JSON.stringify(removed, null, 1));
  console.log(pid, 'saved and removed', b.oldThumb);
}
