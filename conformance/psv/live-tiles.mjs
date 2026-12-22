// Fetches one live tile per tier from the production page's ImageKit URLs.
// A failure here is a finding about production, not a test bug.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const BASE = 'https://ik.imagekit.io/jydzbhzdv/3840x1920/IMG_20260913_233615_00_021_PureShot.jpg';
const TIERS = [
  { tier: 'thumb',  sourceTr: 'w-960,h-480',   tile: 240, col: 0, row: 0 },
  { tier: 'mobile', sourceTr: 'w-1920,h-960',  tile: 240, col: 0, row: 0 },
  { tier: 'full',   sourceTr: null,            tile: 480, col: 0, row: 0 },
];

// Same logic as appendCropTransform in examples/panorama/viewer-panorama.html.
// The tier's source URL is a resize (thumb, mobile) or the original (full).
const tierBase = (t) => (t.sourceTr ? `${BASE}?tr=${t.sourceTr}` : BASE);
const cropUrl = (t) => {
  const x = t.col * t.tile, y = t.row * t.tile;
  const extract = `w-${t.tile},h-${t.tile},cm-extract,x-${x},y-${y}`;
  const base = tierBase(t);
  return base.indexOf('?tr=') !== -1 ? `${base}:${extract}` : `${base}?tr=${extract}`;
};

const results = [];
for (const t of TIERS) {
  const url = cropUrl(t);
  let status, type, error;
  try {
    const res = await fetch(url);
    status = res.status;
    type = res.headers.get('content-type');
    await res.arrayBuffer();
  } catch (e) {
    error = e.message;
  }
  const ok = status === 200 && type?.startsWith('image/');
  results.push({ tier: t.tier, url, status, contentType: type ?? null, ok, error: error ?? null });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${t.tier.padEnd(7)} ${status ?? error}  ${type ?? ''}`);
}

mkdirSync(join(here, '..', 'reports'), { recursive: true });
writeFileSync(join(here, '..', 'reports', 'live-tiles.json'),
  JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 2) + '\n');
console.log('\nReport written to conformance/reports/live-tiles.json');
