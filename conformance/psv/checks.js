// Conformance checks for the PSV adapter, run inside harness.html.
// These mirror conformance/runner.mjs, but are async because PSV is real.
(async function () {
  const base = new URL('../', location.href); // .../conformance/
  const getJson = async (p) => (await fetch(new URL(p, base))).json();
  const themes = { default: await getJson('themes/default.json'), test: await getJson('themes/test.json') };

  async function loadScene(fixture, file) {
    const dir = new URL(`fixtures/${fixture}/`, base);
    const scene = await (await fetch(new URL(file, dir))).json();
    const media = await Promise.all((scene.media ?? []).map(async (m) => {
      const d = await (await fetch(new URL(m.descriptor, dir))).json();
      const abs = (rel) => new URL(rel, dir).href;
      if (d.tiles) {
        return {
          id: m.id, type: m.type, projection: 'equirectangular', orientation: null,
          delivery: {
            tiles: {
              base: abs(d.tiles.base),
              levels: d.tiles.levels.map((l) => ({ ...l, path: dir.href + l.path })),
            },
          },
        };
      }
      const sources = Object.fromEntries(Object.entries(d.sources).map(([t, rel]) => [t, abs(rel)]));
      return { id: m.id, type: m.type, projection: 'equirectangular', orientation: null, delivery: { sources } };
    }));
    return { scene, media };
  }

  const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
  const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;
  const nearAngle = (a, b, tol = 0.01) => Math.abs(wrap(a - b)) <= tol;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  class Skip extends Error {}
  const assert = (c, m) => { if (!c) throw new Error(m); };

  const mount = (theme) => {
    const a = window.createPsvAdapter(document.getElementById('stage'));
    a.setTheme(theme);
    a.setPreferences({ reducedMotion: false });
    return a;
  };

  const waitFor = (a, name, ms = 4000) => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error(`timed out waiting for ${name}`)), ms);
    a.on(name, (p) => { clearTimeout(t); res(p); });
  });

  const needProbe = (a, key) => {
    if (typeof a.probe?.[key] !== 'function') throw new Skip(`adapter exposes no probe.${key}()`);
    return a.probe;
  };

  const PANO_OBJ = async () => (await loadScene('pano-with-object', 'scene.json')).scene.objects[0];
  const LINK_A = async () => (await loadScene('linked-pair', 'scene-a.json')).scene.objects[0].links[0];

  const CHECKS = [
    {
      name: 'single-pano: loadMedia resolves ready',
      run: async (theme) => {
        const a = mount(theme);
        try {
          const { media } = await loadScene('single-pano', 'scene.json');
          const r = await a.loadMedia(media[0], {});
          assert(r.ready === true && r.mediaId === 'media.main', JSON.stringify(r));
        } finally { a.dispose(); }
      },
    },
    {
      name: 'single-pano: setView then getView round trip (0.01 deg)',
      run: async (theme) => {
        const a = mount(theme);
        try {
          const { media } = await loadScene('single-pano', 'scene.json');
          await a.loadMedia(media[0], {});
          a.setView({ yaw: 45.5, pitch: -10.25, fov: 60 });
          const v = a.getView();
          assert(near(v.yaw, 45.5) && near(v.pitch, -10.25) && near(v.fov, 60), JSON.stringify(v));
        } finally { a.dispose(); }
      },
    },
    {
      name: 'single-pano: view-changed emitted on setView',
      run: async (theme) => {
        const a = mount(theme);
        try {
          const { media } = await loadScene('single-pano', 'scene.json');
          await a.loadMedia(media[0], {});
          const p = waitFor(a, 'view-changed');
          a.setView({ yaw: 10 });
          const payload = await p;
          assert(nearAngle(payload.yaw, 10), JSON.stringify(payload));
        } finally { a.dispose(); }
      },
    },
    {
      name: 'pano-with-object: putObject twice gives one visual',
      run: async (theme) => {
        const a = mount(theme);
        try {
          const { media } = await loadScene('pano-with-object', 'scene.json');
          await a.loadMedia(media[0], {});
          const p = needProbe(a, 'visualCount');
          const obj = await PANO_OBJ();
          a.putObject(obj, { visible: true, highlighted: false });
          a.putObject(obj, { visible: true, highlighted: false });
          assert(p.visualCount(obj.id) === 1, `count ${p.visualCount(obj.id)}`);
        } finally { a.dispose(); }
      },
    },
    {
      name: 'pano-with-object: visible at object yaw, hidden at yaw + 180',
      run: async (theme) => {
        const a = mount(theme);
        try {
          const { media } = await loadScene('pano-with-object', 'scene.json');
          await a.loadMedia(media[0], {});
          const p = needProbe(a, 'isVisible');
          const obj = await PANO_OBJ();
          const { yaw, pitch } = obj.location;
          a.putObject(obj, { visible: true, highlighted: false });
          a.setView({ yaw, pitch });
          await sleep(100);
          assert(p.isVisible(obj.id), 'not visible at own yaw');
          a.setView({ yaw: yaw + 180, pitch });
          await sleep(100);
          assert(!p.isVisible(obj.id), 'visible at yaw + 180');
        } finally { a.dispose(); }
      },
    },
    {
      name: 'pano-with-object: highlight on and off',
      run: async (theme) => {
        const a = mount(theme);
        try {
          const { media } = await loadScene('pano-with-object', 'scene.json');
          await a.loadMedia(media[0], {});
          const p = needProbe(a, 'isHighlighted');
          const obj = await PANO_OBJ();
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
        const a = mount(theme);
        try {
          const { media } = await loadScene('pano-with-object', 'scene.json');
          await a.loadMedia(media[0], {});
          const p = needProbe(a, 'visualCount');
          const obj = await PANO_OBJ();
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
        const a = mount(theme);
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
        const a = mount(theme);
        try {
          const first = (await loadScene('linked-pair', 'scene-a.json')).media[0];
          const second = (await loadScene('linked-pair', 'scene-b.json')).media[0];
          const f = a.loadMedia(first, {}).then(() => null, (e) => e);
          const s = a.loadMedia(second, {});
          const fe = await f;
          assert(fe?.code === 'superseded', `first settled with ${JSON.stringify(fe)}`);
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
        const a = mount(theme);
        try {
          const { media } = await loadScene('linked-pair', 'scene-a.json');
          await a.loadMedia(media[0], {});
          let count = 0;
          a.on('transition-done', () => { count += 1; });
          const done = waitFor(a, 'transition-done', 20000);
          a.arrive(await LINK_A(), { transition: 'arrive' });
          await done;
          await sleep(200);
          assert(nearAngle(a.getView().yaw, 180), JSON.stringify(a.getView()));
          assert(count === 1, `transition-done emitted ${count} times`);
        } finally { a.dispose(); }
      },
    },
    {
      name: 'reducedMotion: arrive finishes without running motion',
      run: async (theme) => {
        const a = mount(theme);
        try {
          const { media } = await loadScene('linked-pair', 'scene-a.json');
          await a.loadMedia(media[0], {});
          a.setPreferences({ reducedMotion: true });
          const done = waitFor(a, 'transition-done');
          const p = needProbe(a, 'animateCount');
          const before = p.animateCount();
          const t0 = performance.now();
          a.arrive(await LINK_A(), { transition: 'arrive' });
          await done;
          const elapsed = performance.now() - t0;
          // Approximation: any motion would take the theme's duration (700 ms+).
          assert(p.animateCount() === before, 'psv.animate ran under reduced motion');
        } finally { a.dispose(); }
      },
    },
    {
      name: 'dispose: twice does not throw, no events afterwards',
      run: async (theme) => {
        const a = mount(theme);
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
        const a = mount(theme);
        try {
          const bad = {
            id: 'media.missing', type: 'panorama', projection: 'equirectangular', orientation: null,
            delivery: { sources: { full: new URL('fixtures/single-pano/media/does-not-exist.jpg', base).href } },
          };
          const failed = waitFor(a, 'load-failed');
          let code = null;
          try { await a.loadMedia(bad, {}); } catch (e) { code = e.code; }
          assert(code, 'no rejection code');
          const ev = await failed;
          assert(ev.code === code, `event code ${ev.code} vs rejection ${code}`);
          const { media } = await loadScene('single-pano', 'scene.json');
          const r = await a.loadMedia(media[0], {});
          assert(r.ready === true, 'adapter unusable after failed load');
        } finally { a.dispose(); }
      },
    },
    {
      name: 'setTheme: swaps styling without reloading media',
      run: async (theme, other) => {
        const a = mount(theme);
        try {
          const p = needProbe(a, 'mediaLoads');
          const { media } = await loadScene('single-pano', 'scene.json');
          await a.loadMedia(media[0], {});
          const before = p.mediaLoads();
          a.setTheme(other);
          assert(p.mediaLoads() === before, 'setTheme triggered a media load');
        } finally { a.dispose(); }
      },
    },
    {
      name: 'tiled fixture: loads and first tile is reachable',
      run: async (theme) => {
        const a = mount(theme);
        try {
          const { media } = await loadScene('tiled', 'scene.json');
          const r = await a.loadMedia(media[0], {});
          assert(r.ready === true, JSON.stringify(r));
          const lvl = media[0].delivery.tiles.levels[0];
          const url = lvl.path.replace('{row}', 0).replace('{col}', 0);
          const res = await fetch(url);
          assert(res.ok, `tile 0_0 HTTP ${res.status}`);
        } finally { a.dispose(); }
      },
    },
    {
      name: 'declared capabilities: tiled fixture',
      run: async () => {
        if (!window.PSV_ADAPTER_INFO.capabilities?.tiles) throw new Skip('tiles not declared by adapter');
      },
    },
  ];

  async function runCheck(c, theme, other) {
    try {
      await c.run(theme, other);
      return { name: c.name, status: 'pass' };
    } catch (e) {
      return { name: c.name, status: e instanceof Skip ? 'skipped' : 'fail', message: e.message };
    }
  }

  async function crossThemeCheck() {
    const name = 'hit area identical under every theme';
    try {
      const values = [];
      for (const t of Object.values(themes)) {
        const a = mount(t);
        try {
          const p = needProbe(a, 'hitArea');
          const { media } = await loadScene('pano-with-object', 'scene.json');
          await a.loadMedia(media[0], {});
          const obj = await PANO_OBJ();
          a.putObject(obj, { visible: true, highlighted: false });
          await sleep(50);
          values.push(p.hitArea(obj.id));
        } finally { a.dispose(); }
      }
      assert(values.every((v) => v === values[0]), `hit areas differ: ${values.join(', ')}`);
      return [{ name, status: 'pass' }];
    } catch (e) {
      return [{ name, status: e instanceof Skip ? 'skipped' : 'fail', message: e.message }];
    }
  }

  try {
    const names = Object.keys(themes);
    const report = { adapter: window.PSV_ADAPTER_INFO, generatedAt: new Date().toISOString(), themes: [] };
    for (const n of names) {
      const other = themes[names.find((x) => x !== n)];
      const results = [];
      for (const c of CHECKS) results.push(await runCheck(c, themes[n], other));
      report.themes.push({ theme: n, themeId: themes[n].id, results });
    }
    report.crossTheme = await crossThemeCheck();
    window.__report = report;
  } catch (e) {
    window.__report = { fatal: e.message, stack: e.stack };
  }
})();
