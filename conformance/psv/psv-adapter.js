// Photo Sphere Viewer 5.7.1 adapter for RENDERER_CONTRACT 0.2.
// Needs the PhotoSphereViewer UMD globals loaded first (see harness.html).
(function (global) {
  'use strict';
  const { Viewer, MarkersPlugin } = global.PhotoSphereViewer;
  const MIN_FOV = 30, MAX_FOV = 90, HIT_PX = 44;
  const R2D = 180 / Math.PI;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // Matches PSV's own zoom mapping (verified from the CDN source).
  const fovToZoom = (f) => ((MAX_FOV - f) / (MAX_FOV - MIN_FOV)) * 100;
  const zoomToFov = (z) => MAX_FOV - (z / 100) * (MAX_FOV - MIN_FOV);

  global.PSV_ADAPTER_INFO = {
    name: 'psv',
    version: '5.7.1-adapter-0.1',
    contractVersion: '0.2',
    capabilities: { tiles: false },
  };

  global.createPsvAdapter = function (parent) {
    const host = document.createElement('div');
    host.style.cssText = 'position:absolute;inset:0';
    parent.appendChild(host);

    const handlers = {};
    const emit = (name, payload) => { if (!disposed) (handlers[name] || []).forEach((h) => h(payload)); };
    let disposed = false;
    let theme = null;
    let prefs = { reducedMotion: false };
    let psv = null, markers = null;
    let seq = 0, loads = 0, cancelPending = null;
    let animateCalls = 0;
    const readyIds = [];
    const objects = new Map(); // id -> { object, state }
    let panelEl = null, panelContent = null;

    const resolveToken = (path) => {
      if (!theme || typeof path !== 'string') return null;
      const v = path.split('.').reduce((o, k) => o?.[k], theme.tokens);
      return typeof v === 'string' ? v : null;
    };

    function markerFor(type) {
      return theme?.markers?.[type] ?? theme?.markers?.default ?? { shape: 'dot', size: 14 };
    }

    function markerHtml(obj, state) {
      const t = markerFor(obj.type);
      const size = Number(t.size) || 14;
      const fill = resolveToken(t.fill) ?? 'transparent';
      const stroke = resolveToken(t.stroke) ?? 'transparent';
      const round = (t.shape === 'dot' || t.shape === 'ring') ? '50%' : '6px';
      // The hit element is a fixed size, so the hit area never depends on the theme.
      // Only the visual inside it changes size.
      return `<div class="uisp-hit" style="width:${HIT_PX}px;height:${HIT_PX}px;display:flex;align-items:center;justify-content:center">`
        + `<div class="uisp-visual" style="width:${size}px;height:${size}px;border-radius:${round};`
        + `background:${fill};border:2px solid ${stroke}"></div></div>`;
    }

    const safeMarker = (id) => { try { return markers?.getMarker(id) ?? null; } catch { return null; } };

    function syncMarker(id) {
      const { object, state } = objects.get(id);
      let m = safeMarker(id);
      if (!m) {
        markers.addMarker({
          id,
          position: { yaw: `${object.location.yaw}deg`, pitch: `${object.location.pitch}deg` },
          html: markerHtml(object, state),
          anchor: 'center center',
          className: 'uisp-marker',
        });
        m = safeMarker(id);
        m.element.addEventListener('click', () => emit('object-select', { id }));
        m.element.addEventListener('mouseenter', () => emit('object-hover', { id }));
        m.element.addEventListener('mouseleave', () => emit('object-hover', { id: null }));
      } else {
        m.element.querySelector('.uisp-hit') && (m.element.innerHTML = markerHtml(object, state));
      }
      m.element.style.display = state.visible === false ? 'none' : '';
      m.element.classList.toggle('is-highlighted', !!state.highlighted);
    }

    function removeMarker(id) {
      try { markers?.removeMarker(id); } catch { /* unknown id: nothing to remove */ }
    }

    function flushObjects() {
      for (const id of objects.keys()) syncMarker(id);
    }

    function ensureViewer(panorama, tiled) {
      if (psv) return psv.setPanorama(panorama);
      const options = {
        container: host,
        panorama,
        navbar: false,
        plugins: [MarkersPlugin],
        defaultZoomLvl: 50,
        minFov: MIN_FOV,
        maxFov: MAX_FOV,
      };
      if (tiled) options.adapter = global.PhotoSphereViewer.EquirectangularTilesAdapter;
      psv = new Viewer(options);
      markers = psv.getPlugin(MarkersPlugin);
      return new Promise((resolve, reject) => {
        psv.addEventListener('ready', () => resolve(), { once: true });
        psv.addEventListener('panorama-error', (e) => reject(e.error || e), { once: true });
      });
    }

    function getView() {
      if (!psv) return { yaw: 0, pitch: 0, fov: zoomToFov(50) };
      const p = psv.getPosition();
      return { yaw: p.yaw * R2D, pitch: p.pitch * R2D, fov: zoomToFov(psv.getZoomLevel()) };
    }

    function setView(v = {}) {
      if (!psv) return;
      const cur = getView();
      const yaw = v.yaw ?? cur.yaw;
      const pitch = clamp(v.pitch ?? cur.pitch, -90, 90);
      const fov = clamp(v.fov ?? cur.fov, MIN_FOV, MAX_FOV);
      psv.rotate({ yaw: `${yaw}deg`, pitch: `${pitch}deg` });
      psv.zoom(fovToZoom(fov));
      emit('view-changed', getView());
    }

    const adapter = {
      on(name, handler) { (handlers[name] = handlers[name] || []).push(handler); },

      async mount() { host.style.display = ''; },
      async unmount() { host.style.display = 'none'; },

      setTheme(t) {
        theme = t;
        if (theme) {
          host.style.setProperty('--uisp-surface', resolveToken('color.surface') ?? '');
          host.style.setProperty('--uisp-text', resolveToken('color.text') ?? '');
        }
        if (psv) flushObjects();
      },

      setPreferences(p) { prefs = { ...prefs, ...p }; },

      async loadMedia(media) {
        if (disposed) throw { code: 'disposed', mediaId: media.id };
        const my = ++seq;
        loads += 1;
        const id = media.id;
        const d = media.delivery ?? {};
        const tiled = !!d.tiles;
        const panorama = tiled
          ? {
              baseUrl: d.tiles.base,
              levels: d.tiles.levels.map(({ zoomRange, width, cols, rows }) => ({ zoomRange, width, cols, rows })),
              tileUrl: (col, row, level) =>
                d.tiles.levels[level].path.replace('{row}', row).replace('{col}', col),
            }
          : d.sources?.full;

        // A newer load cancels this one, even if PSV never settles the older promise.
        if (cancelPending) cancelPending();
        let cancel;
        const cancelled = new Promise((_, reject) => { cancel = () => reject({ code: 'superseded', mediaId: id }); });
        cancelled.catch(() => {});
        cancelPending = cancel;

        try {
          if (!panorama) throw Object.assign(new Error('no full source'), { code: 'unsupported' });
          await Promise.race([ensureViewer(panorama, tiled), cancelled]);
        } catch (e) {
          if (e && e.code === 'superseded') throw e;
          const code = e?.code || 'load-failed';
          emit('load-failed', { mediaId: id, code, message: e?.message ?? String(e) });
          throw { code, mediaId: id };
        } finally {
          if (cancelPending === cancel) cancelPending = null;
        }

        if (my !== seq) throw { code: 'superseded', mediaId: id };
        readyIds.push(id);
        flushObjects();
        emit('media-ready', { mediaId: id });
        return { mediaId: id, ready: true };
      },

      setView,
      getView,

      putObject(object, state = {}) {
        const prev = objects.get(object.id);
        if (prev && prev.object.type !== object.type) removeMarker(object.id);
        objects.set(object.id, { object, state: { visible: true, highlighted: false, ...state } });
        if (psv && readyIds.length) syncMarker(object.id);
      },

      removeObject(id) {
        if (!objects.has(id)) return;
        objects.delete(id);
        removeMarker(id);
      },

      highlight(id, on) {
        const o = objects.get(id);
        if (!o) return;
        o.state.highlighted = !!on;
        if (psv && readyIds.length) syncMarker(id);
      },

      arrive(link, options = {}) {
        const name = options.transition ?? 'arrive';
        const a = link.arrival;
        const instant = prefs.reducedMotion || !(theme?.transitions?.[name]?.duration > 0);
        if (a && psv) {
          if (instant) {
            setView(a);
            setTimeout(() => emit('transition-done', { name, target: link.id }), 0);
          } else {
            const target = { yaw: `${a.yaw}deg`, pitch: `${a.pitch ?? 0}deg` };
            if (a.fov != null) target.zoom = fovToZoom(clamp(a.fov, MIN_FOV, MAX_FOV));
            // PSV animates by speed, not by the theme's duration. The contract's
            // duration is approximated; see the gap notes.
            animateCalls += 1;
            psv.animate({ ...target, speed: '3rpm' })
              .then(() => emit('transition-done', { name, target: link.id }))
              .catch(() => { /* interrupted: no transition-done */ });
          }
        } else {
          setTimeout(() => emit('transition-done', { name, target: link.id }), 0);
        }
      },

      setPanel(content) {
        if (!panelEl) {
          panelEl = document.createElement('div');
          panelEl.className = 'uisp-panel';
          host.appendChild(panelEl);
        }
        panelContent = content ?? null;
        panelEl.style.display = content ? '' : 'none';
        panelEl.textContent = content ? [content.title, content.description].filter(Boolean).join('\n') : '';
      },

      dispose() {
        if (disposed) return;
        disposed = true;
        for (const k of Object.keys(handlers)) delete handlers[k];
        try { psv?.destroy(); } catch { /* already torn down */ }
        host.remove();
      },

      // Conformance hooks. Test-only, not part of the operations surface.
      probe: {
        visualCount: (id) => (safeMarker(id) ? 1 : 0),
        isVisible(id) {
          const o = objects.get(id);
          const m = safeMarker(id);
          if (!m || !o || o.state.visible === false) return false;
          if (typeof m.isVisible === 'function') return !!m.isVisible();
          const r = m.element.getBoundingClientRect();
          const h = host.getBoundingClientRect();
          return r.width > 0 && r.left >= h.left && r.right <= h.right && r.top >= h.top && r.bottom <= h.bottom;
        },
        isHighlighted: (id) => !!objects.get(id)?.state.highlighted,
        hitArea(id) {
          const el = safeMarker(id)?.element.querySelector('.uisp-hit');
          return el ? Math.round(el.getBoundingClientRect().width) : 0;
        },
        panel: () => panelContent,
        mediaLoads: () => loads,
        animateCount: () => animateCalls,
        readyEvents: () => [...readyIds],
      },
    };
    return adapter;
  };
})(window);
