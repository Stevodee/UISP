# 16. Addendum: Multi-Renderer Strategy

*Append sections 16 and 17 to `docs/RESEARCH.md` after Section 15.*

## Context

Section 15 chose Photo Sphere Viewer for Phase 3. Since then, Pictureality has
been building a three.js engine. Two decisions were needed: whether this engine
replaces PSV, and how UISP stays independent of either.

## Decision

**Middle path.** PSV remains the reference renderer for flat web presentation
(Phases 1 to 3). The three.js adapter becomes the reference renderer for
headset and in-scene presentation (Phase 8). Both implement the same contract,
`RENDERER_CONTRACT.md`, and pass the same conformance suite, under the default
theme and a test theme. Neither is privileged by the spec.

## Reasons

- PSV is maintained by others, is already three.js underneath, and already works
  for flat presentation. Replacing it now would delay the live site with no gain
  on flat screens.
- PSV is DOM-based. It cannot draw labels or hit areas inside a headset scene,
  so headset presentation needs a renderer that can. Phase 8 cannot be reached
  on PSV alone.
- Two renderers are sustainable only if the seam is narrow and tested. The
  contract and conformance suite are the cost-control mechanism.

## Consequences

- Scene data is renderer-neutral. Nothing in SCENE_SPEC names a renderer.
- The core owns the Scene API, history and navigation. Adapters receive
  instructions and report events only.
- Renderer state (highlight, visibility, momentum, residency) is never persisted.
- A renderer that fails conformance is not used in published pages, whatever its
  features.
- The three.js adapter extends to flat viewing only if PSV cannot meet a
  documented requirement. That decision must be recorded here.

## Review point

Revisit at the end of Phase 3, once the PSV adapter has been written against the
contract. If the PSV adapter needs special cases the core must know about, the
contract is leaking and must be revised before Phase 8.

---

# 17. Addendum: Theming as Pure Data

## Context

Scene looks, transition timing and marker styles were initially expected to
come from CSS, since UISP's Phase 1 viewer already uses `theme.css`. CSS cannot
reach markers drawn inside a three.js scene or a headset, so it cannot be the
single source of presentation across renderers.

## Decision

Themes are **pure data**, defined in `THEME_SPEC.md`. A theme is a JSON document
of tokens, a fixed set of marker shapes, named transition timings, panel layout
and reduced-motion behaviour. The core resolves a theme and passes the result to
each renderer through `setTheme`. Renderers never read theme files.

CSS becomes an output. A DOM adapter may generate a stylesheet from the resolved
theme. It is never hand-edited, and it is never the source.

## Reasons

- One presentation source serves every renderer, including headsets.
- Themes can be validated, which CSS cannot be without a parser and a trust
  decision.
- Themes that contain no code, URLs or expressions are safe to share and cannot
  track the viewer. This matches the privacy stance in Principle 7 and in
  `THEME_SPEC.md`.

## Consequences

- Scenes carry no styling. A Scene looks different under different themes
  without being edited.
- The core owns accessibility floors (contrast, minimum hit area, focus
  indication) and motion preference. A theme cannot override them.
- Hit areas are theme-invariant. Marker size may vary with the theme; hit area
  may not. This is checked by the conformance suite.
- Themes degrade gracefully. Partial themes load with defaults, and an invalid
  theme never stops a Scene from opening.

## Review point

Revisit if a real case needs per-object styling, or theme inheritance. Both are
deferred in `THEME_SPEC.md` until a case appears.
