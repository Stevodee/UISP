# Universal Immersive Scene Platform Roadmap

## Foundations in place

These documents define the platform's contracts. They change less often than
the code built against them.

- `SCENE_SPEC.md` (0.4): scene data, links, tours as lists, id-based references.
- `RENDERER_CONTRACT.md` (0.2): the seam between core and renderer adapters,
  with a conformance suite.
- `THEME_SPEC.md` (0.1): presentation as pure data, chosen outside the scene.

## Renderer strategy

UISP is renderer-independent (Principle 4). Renderers are adapters behind
`RENDERER_CONTRACT.md`. Each must pass its conformance suite, under the default
theme and under a second test theme, before use in a published page.

- **Flat web (desktop and phone):** Photo Sphere Viewer remains the reference
  renderer for Phases 1 to 3.
- **Headset and in-scene presentation:** a three.js adapter, developed in
  Pictureality against the same contract, becomes the reference renderer for
  Phase 8. It is not required for flat presentation.
- **Neither renderer is privileged by the spec.** Both pass the same suite.

The three.js adapter extends to flat viewing only if PSV cannot meet a
documented requirement. Any such decision is recorded in RESEARCH.md.

---

## Phase 1: Intelligent Images

Objectives:

- Display a standard image.
- Load scene.json.
- Display hotspots.
- Click hotspots.
- Zoom and pan.
- HTML controls viewer.

Deliverable:

A browser-based intelligent image.

---

## Phase 2: Deep Zoom

Objectives:

- Large images.
- Image tiling.
- High-resolution viewing.
- Object persistence.

Deliverable:

Museum-quality zoomable image viewer.

### Tiling standard (decision pending)

Phase 2 uses `.dzi` pyramids produced by `tools/make_tiles.py`. RESEARCH.md
recommends IIIF for high-resolution images. Choose one standard before Phase 3
adds a second tile format. Recommended: IIIF Image API for served tiles, with
the descriptor hiding the choice from Scene content (SCENE_SPEC, Media
References).

---

## Phase 3: Panoramas

Objectives:

- 360° images.
- Hotspots.
- Camera movement.
- Scene-to-scene links with arrival views.
- Scene index and tour lists.
- Theme loading and the default themes.

Deliverable:

Interactive panorama scenes, linked into tours, styled by external themes.

### Status: in progress

Renderer: Photo Sphere Viewer (see RESEARCH.md Addendum, Section 15).

Milestones reached so far:

- `viewer-panorama.html` prototype built and confirmed working in a real
  browser test against a panorama-typed `scene.json`.
- Toolbar and marker-click interaction bugs fixed (overlay z-index, modifier-key
  tracking, see RESEARCH.md Addendum for root causes).
- Multi-resolution tile loading wired in via
  `@photo-sphere-viewer/equirectangular-tiles-adapter`, mapping a three-tier
  hosting scheme (`thumb` 960×480 / `mobile` 1920×960 / `full` 3840×1920) onto
  zoom ranges, with graceful fallback to untiled loading.
- `examples/panorama/` pushed to `stevodee/uisp`, live at
  `stevodee.github.io/UISP/examples/panorama/viewer-panorama.html`, with
  placeholder thumb and mobile tiers flagged pending a production image
  pipeline.

Work in order:

1. **Move tier definitions out of `scene.json`.** Per SCENE_SPEC Media
   References, tiers belong in a descriptor. The example scene references a
   descriptor, and the viewer resolves it.
2. **Scene index.** The loader builds an id-to-scene index from a folder of
   Scene documents. Nothing outside the loader refers to scene file paths.
3. **Scene-to-scene links.** `goto` through typed link targets, with
   `arrival` and `returnable`, and `Scene.back()` for returnable detours. This
   comes before tours, since tours depend on it.
4. **Tour lists.** Tour documents as ordered lists of scene ids, with per-entry
   `note` and `view`. Startup through `startTour` on a scene object. No nested
   tours.
5. **THEME_SPEC 0.1 loader.** Validation, floors and fallbacks, producing the
   resolved theme. Two built-in themes, one light and one dark.
6. **PSV adapter against RENDERER_CONTRACT 0.2.** Pass the conformance suite under
   the default theme and the test theme.
7. Production multi-tier image pipeline (Make.com scenario to bake and upload
   tiers). Currently manual or simulated.
8. The mobile tier URL (chained ImageKit crop transform) returns 404. It predates the descriptor move. 
    Fix by producing real tier files in the production pipeline.

---

## Phase 4: Stereo

Objectives:

- Stereo photographs.
- Stereo panoramas.
- Device detection.

Deliverable:

Optional stereoscopic viewing.

---

## Phase 5: Multimedia

Objectives:

- Audio.
- Video.
- Narration.
- Documents.
- Maps.
- Timelines.

Deliverable:

Rich multimedia scenes.

Contract work: playback operations (`play`, `pause`, `seek`) and the `t`
coordinate are added to `RENDERER_CONTRACT.md` as version 0.3 at the start of
this phase. Video transitions are named in the same way as panorama ones, and
their timing comes from the theme.

---

## Phase 6: AI Authoring

Objectives:

- Object detection.
- Automatic annotations.
- Suggested hotspots.
- Metadata generation.
- Scene creation.

Deliverable:

AI-assisted scene authoring.

---

## Phase 7: 3D

Objectives:

- glTF models.
- Object interaction.
- Mixed media.

Deliverable:

Hybrid image and 3D scenes.

---

## Phase 8: Immersive Devices

Objectives:

- WebXR.
- VR.
- Mixed Reality.
- Spatial interfaces.

Deliverable:

Fully immersive scene exploration.

### Reference renderer

The three.js adapter (Pictureality engine) becomes the reference renderer for
this phase. Gate: it passes the RENDERER_CONTRACT conformance suite on desktop,
phone and Quest 2, under the default theme and the test theme, before any
headset presentation ships.

The adapter's in-scene labels and hit areas satisfy the `inSceneText` and
`inSceneHitAreas` capabilities, which PSV cannot provide. Its marker styles come
from the same resolved theme as the flat viewers, so a theme looks the same on
a phone and in a headset.

### Open spec gap

Coordinate conversion between panorama yaw/pitch and 3D x/y/z is deferred from
SCENE_SPEC and must be defined before this phase closes.

---

## Future

Potential future capabilities include:

- Nested tours, if a real case appears (for example, floor-level tours inside a
  building tour).
- Per-object theme overrides, if a real case appears.
- Collaborative editing.
- Live annotations.
- Version control.
- AI tour guides.
- Semantic search.
- Linked scenes at scale.
- Digital twins.
- Educational experiences.
- Museum archives.
- Historical reconstruction.
- Scientific visualization.
- Geographic storytelling.
- In-headset authoring, built on the same Scene API, contract and themes.

The architecture should evolve without requiring changes to existing Scene
documents.
