// Render test, not conformance: checks every ImageKit URL in the 8K live descriptor.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const desc = JSON.parse(readFileSync(join(here, '..', 'fixtures', 'panorama-8k', 'descriptors', 'media.live.json'), 'utf8'));
const level = desc.tiles.levels[0];

const urls = [desc.tiles.base];
for (let r = 0; r < level.rows; r++)
  for (let c = 0; c < level.cols; c++)
    urls.push(level.path.replace('{row}', r).replace('{col}', c));

const results = [];
let failed = 0;
for (const url of urls) {
  let status, type, error;
  try {
    const res = await fetch(url);
    status = res.status;
    type = res.headers.get('content-type');
    await res.arrayBuffer();
  } catch (e) { error = e.message; }
  const ok = status === 200 && type?.startsWith('image/');
  if (!ok) failed += 1;
  results.push({ url, status: status ?? null, contentType: type ?? null, ok, error: error ?? null });
}

console.log(`${urls.length - failed}/${urls.length} ok`);
for (const r of results.filter((x) => !x.ok)) console.log(`FAIL ${r.status ?? r.error}  ${r.url}`);

mkdirSync(join(here, '..', 'reports'), { recursive: true });
writeFileSync(join(here, '..', 'reports', 'live-8k.json'),
  JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 2) + '\n');
console.log('Report written to conformance/reports/live-8k.json');
process.exitCode = failed ? 1 : 0;
