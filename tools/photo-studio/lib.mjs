// Shared helpers. Keys are read from admin/.dev.vars and never printed.
import { readFileSync } from 'node:fs';

export function readVars(file) {
  return Object.fromEntries(readFileSync(file, 'utf8').split(/\r?\n/)
    .map((l) => l.match(/^([A-Za-z_]\w*)=(.*)$/)).filter(Boolean)
    .map((m) => [m[1], m[2].trim().replace(/^["']|["']$/g, '')]));
}

export function store(vars) {
  const api = `https://api.bigcommerce.com/stores/${vars.STORE_HASH || 'v7sdscf7vw'}`;
  const headers = { 'X-Auth-Token': vars.DEV_ACCESS_TOKEN, Accept: 'application/json' };
  return async (path, opt = {}) => {
    const r = await fetch(api + path, { ...opt, headers: { ...headers, ...(opt.headers || {}) } });
    if (!r.ok) throw new Error(`${r.status} ${path}: ${(await r.text()).slice(0, 200)}`);
    return r.status === 204 ? null : r.json();
  };
}
