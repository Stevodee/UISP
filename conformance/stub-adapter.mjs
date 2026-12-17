// A stub that implements the RENDERER_CONTRACT 0.2 operations in memory.
// It draws nothing. It exists to check the conformance runner, not to show
// that any renderer conforms.
import { existsSync } from 'node:fs';

export const ADAPTER_INFO = {
  name: 'stub',
  version: '0.0.1',
  contractVersion: '0.2',
  capabilities: { tiles: false },
};

const wrap180 = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

export function createAdapter() {
  const handlers = new Map();
  const objects = new Map();
  const mediaStarted = [];
  const readyEvents = [];
  let disposed = false;
  let theme = null;
  let prefs = { reducedMotion: false };
  let view = { yaw: 0, pitch: 0, fov: 75 };
  let pending = null;
  let panel = null;

  const emit = (name, payload) => {
    if (disposed) return;
    for (const h of handlers.get(name) ?? []) h(payload);
  };

  function setView(v) {
    const next = { ...view, ...v };
    next.pitch = Math.max(-90, Math.min(90, next.pitch));
    next.fov = Math.max(30, Math.min(120, next.fov));
    view = next;
    emit('view-changed', { ...view });
  }

  function loadMedia(media) {
    const id = media.id;
    mediaStarted.push(id);
    if (pending) pending.reject({ code: 'superseded', mediaId: pending.mediaId });
    return new Promise((resolve, reject) => {
      const entry = { mediaId: id, reject };
      pending = entry;
      setTimeout(() => {
        if (pending !== entry) return;
        pending = null;
        const src = media.delivery?.sources?.full;
        if (!src || !existsSync(src)) {
          emit('load-failed', { mediaId: id, code: 'source-not-found', message: `missing: ${src}` });
          reject({ code: 'source-not-found', mediaId: id });
          return;
        }
        readyEvents.push(id);
        emit('media-ready', { mediaId: id });
        resolve({ mediaId: id, ready: true });
      }, 0);
    });
  }

  function arrive(link, options = {}) {
    if (link.arrival) setView(link.arrival);
    const name = options.transition ?? 'arrive';
    const ms = prefs.reducedMotion ? 0 : (theme?.transitions?.[name]?.duration ?? 0);
    setTimeout(() => emit('transition-done', { name, target: link.id }), ms);
  }

  return {
    on(name, handler) {
      if (!handlers.has(name)) handlers.set(name, []);
      handlers.get(name).push(handler);
    },
    async mount() {},
    async unmount() {},
    setTheme(t) { theme = t; },
    setPreferences(p) { prefs = { ...prefs, ...p }; },
    loadMedia,
    setView,
    getView: () => ({ ...view }),
    putObject(object, state = {}) {
      objects.set(object.id, { object, state: { visible: true, highlighted: false, ...state } });
    },
    removeObject(id) { objects.delete(id); },
    highlight(id, on) {
      const o = objects.get(id);
      if (o) o.state.highlighted = !!on;
    },
    arrive,
    setPanel(content) { panel = content; },
    dispose() {
      disposed = true;
      handlers.clear();
    },
    // Conformance hooks. Not part of the contract yet; see the gap note.
    probe: {
      mediaLoads: () => mediaStarted.length,
      readyEvents: () => [...readyEvents],
      visualCount: (id) => (objects.has(id) ? 1 : 0),
      isVisible(id) {
        const o = objects.get(id);
        if (!o || !o.state.visible) return false;
        const { yaw, pitch } = o.object.location;
        return Math.abs(wrap180(yaw - view.yaw)) <= view.fov / 2
          && Math.abs(pitch - view.pitch) <= view.fov / 2;
      },
      isHighlighted: (id) => objects.get(id)?.state.highlighted ?? false,
      hitArea: (id) => (objects.has(id) ? 44 : 0),
      panel: () => panel,
    },
  };
}
