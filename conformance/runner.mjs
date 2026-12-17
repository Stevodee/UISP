// Runs the RENDERER_CONTRACT 0.2 conformance checks against an adapter.
// Usage: node conformance/runner.mjs [path/to/adapter.mjs]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const adapterPath = resolve(process.argv[2] ?? join(here, 'stub-adapter.mjs'));
const { ADAPTER_INFO, createAdapter } = await import(pathToFileURL(adapterPath).href);

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const themes = Object.fromEntries(
  ['default', 'test'].map((n) => [n, readJson(join(here, 'themes', `${n}.json`))])
);

class Skip extends Error {}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Resolve a fixture scene. Descriptor paths and source paths are both
// relative to the fixture folder, where the scene file sits.
function loadScene(fixture, file) {
  const dir = join(here, 'fixtures', fixture);
  const scene = readJson(join(dir, file));
  const media = (scene.media ?? []).map((m) => {
    const desc = readJson(join(dir, m.descriptor));
    const sources = Object.fromEntries(
      Object.entries(desc.sources).map(([tier, rel]) => [tier, join(dir, rel)])
    );
    return { id: m.id, type: m.type, projection: 'equirectangular', orientation: null, delivery: { sources } };
  });
  return { scene, media };
}

async function mountWith(theme) {
  const a = createAdapter();
  await a.mount({}, {});
  a.setTheme(theme);
  a.setPreferences({ reducedMotion: false });
  return a;
}

function waitFor(adapter, name, ms = 2000) {
  let timer;
  const p = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out waiting for ${name}`)), ms);
    adapter.on(name, (payload) => { clearTimeout(timer); resolve(payload); });
  });
  p.catch(() => {}); // avoid unhandled rejection if awaited later
  return p;
}

function needProbe(adapter, key) {
  if (typeof adapter.probe?.[key] !== 'function') throw new Skip(`adapter exposes no probe.${key}()`);
  return adapter.probe;
}

const PANO_OBJ = () => loadScene('pano-with-object', 'scene.json').scene.objects[0];
const LINK_A = () => loadScene('linked-pair', 'scene-a.json').scene.objects[0].links[0];

const CHECKS = [
  {
    name: 'single-pano: loadMedia resolves ready',
    run: async (theme) => {
      const a = await mountWith(theme);
      try {
        const r = await a.loadMedia(loadScene('single-pano', 'scene.json').media[0], {});
        assert(r.ready === true && r.mediaId === 'media.main', JSON.stringify(r));
      } finally { a.dispose(); }
    },
  },
  {
    name: 'single-pano: setView then getView round trip (0.01 deg)',
    run: async (theme) => {
      const a = await mountWith(theme);
      try {
        await a.loadMedia(loadScene('single-pano', 'scene.json').media[0], {});
        a.setView({ yaw: 45.5, pitch: -10.25, fov: 60 });
        const v = a.getView();
        assert(near(v.yaw, 45.5) && near(v.pitch, -10.25) && near(v.fov, 60), JSON.stringify(v));
      } finally { a.dispose(); }
    },
  },
  {
    name: 'single-pano: view-changed emitted on setView',
    run: async (theme) => {
      const a = await mountWith(theme);
      try {
        const p = waitFor(a, 'view-changed', 500);
        a.setView({ yaw: 10 });
        const payload = await p;
        assert(near(payload.yaw, 10), JSON.stringify(payload));
      } finally { a.dispose(); }
    },
  },
  {
    name: 'pano-with-object: putObject twice gives one visual',
    run: async (theme) => {
      const a = await mountWith(theme);
      try {
        const p = needProbe(a, 'visualCount');
        const obj = PANO_OBJ();
        a.putObject(obj, { visible: true, highlighted: false });
        a.putObject(obj, { visible: true, highlighted: false });
        assert(p.visualCount(obj.id) === 1, `count ${p.visualCount(obj.id)}`);
      } finally { a.dispose(); }
    },
  },
  {
    name: 'pano-with-object: visible at object yaw, hidden at yaw + 180',
    run: async (theme) => {
      const a = await mountWith(theme);
      try {
        const p = needProbe(a, 'isVisible');
        const obj = PANO_OBJ();
        const { yaw, pitch } = obj.location;
        a.putObject(obj, { visible: true, highlighted: false });
        a.setView({ yaw, pitch });
        assert(p.isVisible(obj.id), 'not visible at own yaw');
        a.setView({ yaw: yaw + 180, pitch });
        assert(!p.isVisible(obj.id), 'visible at yaw + 180');
      } finally { a.dispose(); }
    },
  },
  {
    name: 'pano-with-object: highlight on and off',
    run: async (theme) => {
      const a = await mountWith(theme);
      try {
        const p = needProbe(a, 'isHighlighted');
        const obj = PANO_OBJ();
        a.putObject(obj, { visible: true, highlighted: false });
        a.highlight(obj.id, true);
        assert(p.isHighlighted(obj.id), 'not highlighted');
        a.highlight(obj.id, false);
        assert(!p.isHighlighted(obj.id), 'still highlighted');
      } finally { a.dispose(); }
    },
  },
  {
    name: 'pano-with-object: removeObject is idempotent',
    run: async (theme) => {
      const a = await mountWith(theme);
      try {
        const p = needProbe(a, 'visualCount');
        const obj = PANO_OBJ();
        a.putObject(obj, { visible: true, highlighted: false });
        a.removeObject(obj.id);
        a.removeObject(obj.id);
        a.removeObject('obj.never-existed');
        assert(p.visualCount(obj.id) === 0, 'visual remains after remove');
      } finally { a.dispose(); }
    },
  },
  {
    name: 'pano-with-object: setPanel shows and hides',
    run: async (theme) => {
      const a = await mountWith(theme);
      try {
        const p = needProbe(a, 'panel');
        a.setPanel({ title: 'T', description: 'D', tags: [] });
        assert(p.panel()?.title === 'T', 'panel not shown');
        a.setPanel(null);
        assert(p.panel() === null, 'panel not hidden');
      } finally { a.dispose(); }
    },
  },
  {
    name: 'linked-pair: second loadMedia supersedes the first',
    run: async (theme) => {
      const a = await mountWith(theme);
      try {
        const first = loadScene('linked-pair', 'scene-a.json').media[0];
        const second = loadScene('linked-pair', 'scene-b.json').media[0];
        const f = a.loadMedia(first, {});
        const s = a.loadMedia(second, {});
        let code = null;
        try { await f; } catch (e) { code = e.code; }
        assert(code === 'superseded', `first rejected with ${code}`);
        const r = await s;
        assert(r.mediaId === 'media.b', JSON.stringify(r));
        if (a.probe?.readyEvents) {
          assert(!a.probe.readyEvents().includes('media.a'), 'media-ready emitted for superseded media');
        }
      } finally { a.dispose(); }
    },
  },
  {
    name: 'linked-pair: arrive moves view and emits transition-done once',
    run: async (theme) => {
      const a = await mountWith(theme);
      try {
        let count = 0;
        a.on('transition-done', () => { count += 1; });
        const done = waitFor(a, 'transition-done');
        a.arrive(LINK_A(), { transition: 'arrive' });
        await done;
        await sleep(100);
        assert(near(a.getView().yaw, 180), JSON.stringify(a.getView()));
        assert(count === 1, `transition-done emitted ${count} times`);
      } finally { a.dispose(); }
    },
  },
  {
    name: 'reducedMotion: arrive finishes without running motion',
    run: async (theme) => {
      const a = await mountWith(theme);
      try {
        a.setPreferences({ reducedMotion: true });
        const done = waitFor(a, 'transition-done');
        const t0 = Date.now();
        a.arrive(LINK_A(), { transition: 'arrive' });
        await done;
        const elapsed = Date.now() - t0;
        // Approximation: any motion would take the theme's duration (700+ ms).
        assert(elapsed < 50, `took ${elapsed} ms`);
      } finally { a.dispose(); }
    },
  },
  {
    name: 'dispose: twice does not throw, no events afterwards',
    run: async (theme) => {
      const a = await mountWith(theme);
      let events = 0;
      a.on('view-changed', () => { events += 1; });
      a.dispose();
      a.dispose();
      try { a.setView({ yaw: 30 }); } catch { /* acceptable after dispose */ }
      assert(events === 0, `${events} events after dispose`);
    },
  },
  {
    name: 'loadMedia: bad source rejects with code, emits load-failed, adapter still usable',
    run: async (theme) => {
      const a = await mountWith(theme);
      try {
        const bad = {
          id: 'media.missing', type: 'panorama', projection: 'equirectangular', orientation: null,
          delivery: { sources: { full: join(here, 'fixtures', 'single-pano', 'media', 'does-not-exist.jpg') } },
        };
        const failed = waitFor(a, 'load-failed', 1000);
        let code = null;
        try { await a.loadMedia(bad, {}); } catch (e) { code = e.code; }
        assert(code, 'no rejection code');
        const ev = await failed;
        assert(ev.code === code, `event code ${ev.code} vs rejection ${code}`);
        const r = await a.loadMedia(loadScene('single-pano', 'scene.json').media[0], {});
        assert(r.ready === true, 'adapter unusable after failed load');
      } finally { a.dispose(); }
    },
  },
  {
    name: 'setTheme: swaps styling without reloading media',
    run: async (theme, other) => {
      const a = await mountWith(theme);
      try {
        const p = needProbe(a, 'mediaLoads');
        await a.loadMedia(loadScene('single-pano', 'scene.json').media[0], {});
        const before = p.mediaLoads();
        a.setTheme(other);
        assert(p.mediaLoads() === before, 'setTheme triggered a media load');
      } finally { a.dispose(); }
    },
  },
  {
    name: 'declared capabilities: tiled fixture',
    run: async () => {
      if (!ADAPTER_INFO.capabilities?.tiles) throw new Skip('tiles not declared by adapter');
    },
  },
];

async function runTheme(theme, other) {
  const results = [];
  for (const c of CHECKS) {
    try {
      await c.run(theme, other);
      results.push({ name: c.name, status: 'pass' });
    } catch (e) {
      const status = e instanceof Skip ? 'skipped' : 'fail';
      results.push({ name: c.name, status, message: e.message });
    }
  }
  return results;
}

// Hit areas must not depend on the theme.
async function crossThemeChecks() {
  const name = 'hit area identical under every theme';
  try {
    const values = [];
    for (const t of Object.values(themes)) {
      const a = await mountWith(t);
      try {
        const p = needProbe(a, 'hitArea');
        const obj = PANO_OBJ();
        a.putObject(obj, { visible: true, highlighted: false });
        values.push(p.hitArea(obj.id));
      } finally { a.dispose(); }
    }
    assert(values.every((v) => v === values[0]), `hit areas differ: ${values.join(', ')}`);
    return [{ name, status: 'pass' }];
  } catch (e) {
    return [{ name, status: e instanceof Skip ? 'skipped' : 'fail', message: e.message }];
  }
}

const names = Object.keys(themes);
const report = {
  adapter: ADAPTER_INFO,
  generatedAt: new Date().toISOString(),
  themes: [],
};
for (const n of names) {
  const other = themes[names.find((x) => x !== n)];
  report.themes.push({ theme: n, themeId: themes[n].id, results: await runTheme(themes[n], other) });
}
report.crossTheme = await crossThemeChecks();

const reportsDir = join(here, 'reports');
mkdirSync(reportsDir, { recursive: true });
writeFileSync(join(reportsDir, `${ADAPTER_INFO.name}.json`), JSON.stringify(report, null, 2) + '\n');

let failed = 0;
const print = (results) => {
  for (const r of results) {
    if (r.status === 'fail') failed += 1;
    console.log(`  ${r.status.padEnd(8)} ${r.name}${r.message ? ` (${r.message})` : ''}`);
  }
};
for (const t of report.themes) {
  console.log(`\nTheme: ${t.themeId}`);
  print(t.results);
}
console.log('\nCross-theme');
print(report.crossTheme);
console.log(`\nReport written to conformance/reports/${ADAPTER_INFO.name}.json`);
process.exitCode = failed ? 1 : 0;
