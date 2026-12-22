# RENDERER_CONTRACT.md

# Renderer Contract, Version 0.2

**Status:** Draft. Written before the second renderer exists, so expect
revision once the Photo Sphere Viewer and three.js adapters have both been
built against it.

**Changes from 0.1:** adds `setTheme`, named transitions on `loadMedia`,
`putObject` and `arrive`, reduced motion as a core-supplied input, a
`setPanel` operation for info text, and conformance checks that themes cannot
alter hit areas. Existing operations keep their signatures.

## Purpose

A renderer presents a Scene. It does not define what a Scene is, and it does
not define how a Scene looks.

This document defines the only interface between the platform core (which
understands Scene data, navigation, history and the Scene API) and any renderer
adapter (Photo Sphere Viewer, three.js, WebXR, or a future engine). It
implements Principles 4 (Renderer Independence) and 11 (Modularity) in code.

Scene data is governed by `SCENE_SPEC.md`. Presentation data is governed by
`THEME_SPEC.md`. This contract governs only how the core and a renderer talk.

---

## Principles

1. **One door in, one door out.** The core calls renderers through the
   operations in this document. Renderers report back only through the events
   in this document.
2. **Spec vocabulary only.** Everything crossing the seam is expressible as
   JSON using concepts from the specs: ids, yaw and pitch in degrees, normalised
   x and y, t in seconds, strings, booleans, numbers. No library objects, DOM
   nodes, vectors or class instances cross the seam.
3. **Units belong to the spec; conversion belongs to the adapter.** The
   contract speaks degrees and normalised values. An adapter converts to its
   own units and back.
4. **The core decides what happens; the theme decides how it looks.** The core
   names a transition ("crossfade", "arrive") and supplies the resolved theme.
   The adapter never sees a duration or easing taken from the Scene, and never
   reads a theme file.
5. **Renderer state is never persisted.** Highlight, visibility, camera
   momentum, loading progress and texture residency exist only in the adapter.
6. **Expected failures are events, not exceptions.** A missing image, a context
   loss or an unsupported capability is reported, not thrown across the seam.
7. **Core degrades; renderers declare.** The core reads an adapter's
   capabilities and chooses a presentation or fallback. It never assumes a
   capability exists.

---

## Dependency rules

Enforced by a test or lint rule, not by convention.

- `core/` imports nothing from `renderers/`, `vendor/`, or any rendering
  library.
- `renderers/<name>/` imports from `core/` only through the contract's
  published types or JSON shapes, never from core internals.
- Only an adapter imports a rendering library.
- Nothing in `core/` references `window`, `document` or a canvas. Browser APIs
  used by the core, such as `fetch`, are allowed.
- Nothing in `core/` reads a theme file directly. Themes arrive already
  resolved through `setTheme`.

The core must be able to run its unit tests with no renderer loaded.

---

## Lifecycle

```
adapter = createAdapter(options)       // constructed, nothing drawn
await adapter.mount(container)         // attaches to the DOM or XR session
adapter.setTheme(resolvedTheme)        // before any drawing
adapter.setPreferences({ reducedMotion })
await adapter.loadMedia(media, { transition: "crossfade" })
adapter.setView(view)                  // as often as needed
adapter.putObject(object, state)       // as often as needed
adapter.setPanel(content)              // as often as needed
adapter.dispose()
```

`mount` and `dispose` are symmetrical. After `dispose`, an adapter emits no
events and releases GPU memory, textures and listeners.

`setTheme` may be called again after mounting. The adapter restyles existing
visuals in place and must not reload media to do so.

---

## Operations (core to adapter)

### `mount(container, options)` → `Promise<void>`

Attaches the adapter to `container` (an element, or an XR session for
headset adapters). Resolves when the adapter can accept calls.

### `unmount()` → `Promise<void>`

Detaches without releasing the adapter, so it can be mounted again. Optional.
An adapter that does not support it must still support `dispose()`.

### `setTheme(resolvedTheme)`

`resolvedTheme` is the output of THEME_SPEC.md validation, with every token
filled from defaults. It contains tokens, per-object-type marker styles, named
transition timings, and panel layout. The adapter applies these to its own
visuals. The adapter must not alter hit areas in response to a theme (see
Conformance).

### `setPreferences({ reducedMotion })`

Supplies viewer preferences. When `reducedMotion` is true, the adapter must
not run motion for any transition, regardless of the theme's values. It may
replace motion with an instant change or a non-moving fade.

### `loadMedia(media, options)` → `Promise<{ mediaId, ready: true }>`

`media` is the resolved media item: `{ id, type, projection, orientation,
delivery }`, where `delivery` is the resolved descriptor data. The adapter
decides how to fetch and draw it, but:

- `options.transition` (optional) names the transition to use when the media
  becomes visible. The adapter looks it up in the resolved theme. If absent,
  the theme's default applies.
- The promise resolves only when the media is **ready**: downloaded, decoded
  and drawn for the current view. For tiled media, the base image plus the
  tiles in view.
- The promise rejects with `{ code, mediaId }` on failure. A `load-failed`
  event is also emitted.
- A call made before an earlier call resolves supersedes it. The earlier
  result is discarded, and its promise rejects with `code: "superseded"`.

### `setView({ yaw, pitch, fov })`

Degrees. Sets the viewpoint for the current panorama. Missing fields keep their
current value. Out-of-range values are clamped by the adapter and reported
through `view-changed`, not thrown.

### `getView()` → `{ yaw, pitch, fov }`

Returns the current viewpoint in degrees. Used for history (`Scene.back()`) and
`returnable` links.

### `putObject(object, state, options)`

Creates or updates the visual for one Scene object, identified by `object.id`.
Calling again with the same id updates in place. The adapter recreates a visual
only if the object's type changed.

- `object` is the Scene object (`id`, `label`, `type`, `location`, `links`,
  `actions`).
- `state` is renderer-side presentation: `{ visible, highlighted }`, supplied
  by the core on each call. Never stored as Scene data.
- `options.transition` (optional) names a transition for the object's
  appearance, such as `marker-fade`.

### `removeObject(id, options)`

Removes the visual for an object. Idempotent: removing an unknown id is not an
error. `options.transition` may name an exit transition.

### `highlight(id, on)`

Sets or clears highlight on an object. Supports `Scene.highlight(id)`.

### `arrive(link, options)`

Moves the view to a link's `arrival` value, if present. Used after a `goto`.
`options.transition` names the transition, such as `arrive`. Reported
separately from `setView` so the adapter may animate it.

### `setPanel(content)`

`content` is the text the core wants shown for the current object or Scene:
`{ title, description, tags }`, or `null` to hide the panel. The adapter
displays it. Layout, position, width and typography come from the resolved
theme, not from the adapter. The text itself is content and is never changed by
the adapter.

### `dispose()`

Releases everything. Safe to call more than once.

### `Choosing a representation()`

A panorama's descriptor may carry a whole image (sources), tiles (tiles), or both. A renderer uses tiles when it supports them and the descriptor has them. Otherwise it uses sources.full. A renderer that does not support tiles must still show the whole image, and the conformance suite checks this for every adapter. A descriptor that carries only tiles, with no whole image, is valid only for adapters that declare tiles: true.

---

## Events (adapter to core)

Adapters report through `on(eventName, handler)`. Events carry plain objects.

| Event | Payload | When |
|---|---|---|
| `media-ready` | `{ mediaId }` | Same moment `loadMedia` resolves. |
| `load-failed` | `{ mediaId, code, message }` | A media item cannot be loaded. |
| `view-changed` | `{ yaw, pitch, fov }` | The user or an animation moves the view. Throttled. |
| `object-select` | `{ id }` | The user activates an object (tap, click, controller select). |
| `object-hover` | `{ id \| null }` | Pointer or ray enters or leaves an object. |
| `input-intent` | `{ kind, ... }` | Abstract input: `select`, `drag`, `zoom`, `confirm`. No device names. |
| `transition-done` | `{ name, target }` | A named transition has finished. |
| `context-lost` | `{}` | GPU or XR context lost. The core may pause navigation. |
| `context-restored` | `{}` | Context back. The adapter reloads any media it dropped. |
| `capability-changed` | `{ name, available }` | For example, gyro permission granted or denied. |

**Rules for events:**

- The adapter does not emit events for media the core has already left.
  Preferred: do not emit. If unavoidable, include `mediaId` so the core can
  ignore them.
- `view-changed` serves the core's history and UI, not per-frame animation.
  Throttle it.
- The core never blocks an event handler on the adapter.

---

## Capabilities

An adapter declares what it supports:

```js
{
  contract: "0.2",
  name: "photo-sphere-viewer",
  version: "5.7.1",
  capabilities: {
    panorama: true,
    tiles: true,
    gyro: true,
    inSceneText: false,
    inSceneHitAreas: false,
    namedTransitions: true,
    touch: true,
    xr: false
  }
}
```

**Core behaviour by capability:**

- `tiles: false`: the core passes only untiled sources, within a size limit.
- `gyro: false`: the core hides the gyro control. No dead buttons.
- `inSceneText: false`: the core asks for panel text through `setPanel` instead
  of in-scene labels. The core never assumes in-scene labels exist.
- `inSceneHitAreas: false`: hit areas are provided by the adapter's overlay
  layer. Themes still cannot change them.
- `namedTransitions: false`: the core sends transitions anyway; the adapter
  performs an instant change. Missing transitions degrade, they never fail.
- `xr: false`: the core does not offer headset presentation.

Capabilities may change at runtime (for example, gyro permission). Changes are
reported with `capability-changed`.

Capability names are camelCase and additive. Removing one is a breaking change.

---

## Scene API mapping

The public Scene API from `SCENE_SPEC.md` is implemented by the **core**. The
adapter only receives instructions.

| Scene API | Handled by | Contract calls |
|---|---|---|
| `Scene.load()` | core | `mount`, `setTheme`, `setPreferences`, `loadMedia` |
| `Scene.goto(id)` | core | `loadMedia` if needed, `arrive`, `putObject` and `setPanel` updates |
| `Scene.highlight(id)` | core | `highlight` |
| `Scene.play(id)` | core, later | Reserved for the video phase. Not in contract 0.2. |
| `Scene.open(id)` | core | `setPanel` |
| `Scene.startTour(id)` | core | Sequences `goto` over the tour's scene list. |
| `Scene.back()` | core | Restores a stored `getView()` and media. |
| `Scene.search(text)` | core | None. |
| `Scene.find(tag)` | core | None. |

---

## Conformance

Every adapter must pass the conformance suite before use in a published page.
The suite runs once with the default theme and once with a second test theme
that changes every token, transition and marker style.
Conformance hooks

Some assertions need to observe renderer state the operations don't expose. An adapter that wants to be checked against them provides a probe object with these optional methods:

- visualCount(id) → number of visuals for an object id (0 or 1)
- isVisible(id) → whether the object is inside the current view
- isHighlighted(id) → whether the object is highlighted
- hitArea(id) → hit area in screen pixels at the current view
- panel() → the content last passed to setPanel, or null
- mediaLoads() → number of media fetches started
- readyEvents() → media ids for which media-ready was emitted
- `animateCount()` → number of animations the adapter has started, used to check that none run under reduced motion

The conformance runner skips any assertion whose probe method is missing, and reports it as skipped rather than passed. Probe methods are for testing only and are not part of the operations surface.

Transition `duration` in the theme is a hint, not a requirement. An adapter may approximate it with its own timing, for example a speed-based animation that does not match the stated milliseconds. Two things are required regardless of timing: under reduced motion the adapter must run no motion, and every named transition must emit `transition-done` once it finishes.

Tiled media (`tiles: true`) is not yet covered by the conformance suite. An adapter that declares tiles is currently tested only on untiled fixtures. A tiled fixture is planned but not yet written.

### Fixtures

Stored in `conformance/fixtures/`:

1. **single-pano**: one panorama, no objects. Checks `loadMedia`, `setView`,
   `getView` round trip, and `view-changed` emission.
2. **pano-with-object**: one panorama with one object at a known yaw and pitch.
   Checks `putObject`, `removeObject`, `highlight`, `object-select` and
   `object-hover`, and `setPanel` show and hide.
3. **linked-pair**: two panoramas and one link with `arrival` and `returnable`.
   Checks that a second `loadMedia` supersedes the first, that `arrive` moves
   the view, and that no `media-ready` for the first panorama is emitted after
   the second load starts.

### Assertions

- `setView` then `getView` returns the same values within 0.01 degrees.
- An object at yaw `y`, pitch `p` is visible at view `y, p` and not visible at
  `y + 180, p`.
- `putObject` called twice with the same id produces one visual.
- `setTheme` with the second test theme changes visible styling without
  reloading media. The number of media loads is unchanged.
- **Hit areas are theme-invariant.** The hit area of an object, measured in
  screen pixels at a fixed view, is identical under the default theme and the
  test theme. A theme that changes a hit area fails the suite.
- `setPreferences({ reducedMotion: true })` results in no transition running
  for `arrive`, `marker-fade`, or `crossfade`. Each emits `transition-done`
  immediately.
- Every named transition emits `transition-done` once it finishes.
- `dispose` followed by `dispose` does not throw. After `dispose`, no events are
  emitted.
- A `loadMedia` with a bad source rejects with a `code`, emits `load-failed`,
  and leaves the adapter usable.
- A superseded `loadMedia` rejects with `code: "superseded"`.
- Declared capabilities match observed behaviour. If `tiles: true`, the tiled
  fixture loads.

### Results

A conformance report records adapter name, version, contract version and
pass or fail per assertion, under each theme. An adapter that fails any
assertion is **non-conformant** and must not be used in a published page.

---

## Versioning

- This document is contract `0.2`.
- Additive changes (new optional operations, events, capabilities or options)
  bump the minor version.
- Breaking changes bump the major version.
- An adapter declares the contract version it targets. The core refuses to
  mount an adapter with a different major version, and warns on a minor
  mismatch.

---

## Escape hatch

An adapter may expose `raw`, its underlying library object, for its own tests
and debugging. The core must never read `raw`. A lint rule enforces this: `raw`
may appear only in `renderers/<name>/` and `conformance/`.

---

## Open questions

- Should `loadMedia` receive the full descriptor, or only the resolved delivery
  data? Current draft: the core resolves descriptors and passes delivery data.
  Revisit once tiling is built.
- Should `putObject` support batch updates? Probably not until a scene has
  enough objects to matter. Revisit at Phase 5.
- Playback operations (`play`, `pause`, `seek`) and the `t` coordinate are
  reserved for contract `0.3`, at the start of the multimedia phase.
- Should the core send a transition name for `setPanel` as well? Current draft:
  no. Panel timing is a theme concern handled by the adapter's layout.
