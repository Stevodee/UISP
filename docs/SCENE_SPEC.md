# SCENE_SPEC.md

# Scene Specification Version 0.4

**Changes from 0.3:**

- Every Scene and Tour document carries a `specVersion` field.
- A Tour is a document type: an ordered list of Scene ids, nothing more.
  Tours are no longer part of a Scene's own structure.
- Scenes are independent entities. Tour membership is never stored in a
  Scene. It is derived by reading Tour documents.
- Links use typed targets (`{ "type": "scene", "id": ... }`), replacing the
  informal `"scene:foyer"` form.
- `arrival` is an optional viewpoint on a link, used on `goto`.
- `startTour` names its tour by id. Nested tours are not supported.
- A Scene carries no styling. Look, transitions and panel layout come from a
  Theme document, selected outside the Scene (see THEME_SPEC.md).
- A renderer conformance note, referring to RENDERER_CONTRACT.md.

**Changes from 0.2:** added a Video coordinate system entry, a `goto`
Object Action, a `returnable` link flag, and `Scene.back()`, supporting a
resumable detour. Clarified units, origin and axis convention for the
Panorama and 3D coordinate systems.

**Changes from 0.1:** added the Media References section, so Scene `media`
entries may indirect through a descriptor document.

## Purpose

A Scene describes an immersive experience.

It does not define how the experience is rendered, and it does not define how
it looks. It does not depend on any particular renderer or theme. Renderer
conformance is defined in `RENDERER_CONTRACT.md`. Presentation is defined in
`THEME_SPEC.md`.

---

## Principles for this version

- **Scenes are entities.** A Scene is authored once and stands alone. It can
  be linked to, placed in a tour, or both, without being edited.
- **Links carry relationships.** Navigation between Scenes is expressed by
  links inside Scenes. Tours do not add a second navigation system.
- **One source of truth.** Each fact is stored in exactly one place. Tour
  membership lives in Tours. Links live in Scenes. Looks live in Themes.
- **References are ids, never paths.** Documents refer to each other by stable
  id. A loader resolves ids through an index.

---

## Versioning

Every Scene and Tour document carries a `specVersion` field:

```json
"specVersion": "0.4"
```

Readers must accept any document whose major version they support, and must
not silently discard fields they do not recognise. A reader that meets a
newer minor version loads what it understands and reports the rest.

Documents without `specVersion` are treated as `0.3`. Migration from older
versions is the loader's responsibility and must never modify source data in
place.

---

## Scene Structure

```
Scene

├── specVersion
├── Metadata
├── Media
├── Objects
├── Links
└── Settings
```

---

## Required Fields

```
specVersion
title
description
media
objects
```

---

## Media Types

Supported media should include:

- image
- panorama
- video
- 360_video
- stereo_image
- stereo_panorama
- model
- document
- audio

Additional media types may be added in future versions.

---

## Media References

A Scene's `media` field describes *what* is present. It should never encode
*how that media is delivered* (resolution tiers, tile grids, encoding
ladders, LOD variants, and similar delivery mechanics). Those belong in a
descriptor document outside the Scene.

This split allows the representation behind a piece of media to be
regenerated, re-tiered or replaced without editing Scene content. A pipeline
rerun can regenerate delivery data without risk to hand-authored fields
(title, objects, links).

### Two valid forms

For simple media with no reasonable case for substitution (Principle 16,
Simplicity Before Complexity), `media` may be a plain reference:

```json
"media": "photo.jpg"
```

For media whose delivery may evolve independently of the Scene (expected for
panorama, video, 360_video and model, and optional for image), `media` points
at a descriptor:

```json
"media": {
  "type": "panorama",
  "descriptor": "descriptors/gibson-house-foyer.json"
}
```

### The descriptor contract

- **Path stability.** A descriptor's path stays the same across regeneration.
  Only its contents change.
- **Ownership.** A descriptor belongs entirely to the pipeline that produces
  that media type. SCENE_SPEC does not define descriptor payloads. Illustrative
  shapes:

  - *panorama*: a tile pyramid, with a base image and one or more resolution
    levels, each with its own tile grid, mapped to zoom ranges. Non-normative
    recommendation: serve tiles through the IIIF Image API (Principle 3).
  - *video / 360_video*: an encoding ladder, either a manifest (HLS or DASH)
    or a set of quality renditions.
  - *model*: LOD variants, for example a high-poly desktop asset alongside a
    decimated mobile or headset variant.

- **Lazy loading.** A viewer loads a Scene's structure (title, objects, links)
  without resolving every descriptor, and fetches a media item's descriptor
  only when that item is needed.

---

## Objects

Each object requires:

- id
- label
- type
- location

Optional:

- description
- media
- tags
- links
- actions

---

## Links

A link connects an object or Scene to another. Links are the only way
navigation between Scenes is expressed.

```json
{
  "id": "link_001",
  "target": { "type": "scene", "id": "scene_foyer" },
  "returnable": true,
  "arrival": { "yaw": 120, "pitch": -5, "fov": 75 }
}
```

- `target` is a typed reference. `type` is `"scene"` or `"object"`, and `id`
  is the stable id of that entity. Typed targets keep a link unambiguous
  without a naming convention.
- `returnable` (optional, default `false`): the current view or playback state
  is preserved and restorable by `Scene.back()`.
- `arrival` (optional): the viewpoint on arrival, in the coordinate system of
  the destination media. For a panorama, `yaw`, `pitch` and optional `fov` in
  degrees. For a 360_video, the same fields as its optional stop-point view.
  Without `arrival`, the destination's default view applies.

`arrival` is the spec's way of stating which direction the viewer faces on
arrival. It replaces any renderer-specific equivalent.

---

## Tours

A Tour is an ordered list of Scenes. It is a separate document, so a Scene can
appear in any number of tours without being edited.

```json
{
  "specVersion": "0.4",
  "id": "tour_mackenzie_main",
  "title": "Mackenzie Museum, main floor",
  "scenes": [
    { "scene": "scene_001" },
    { "scene": "scene_002", "note": "Start of the upstairs gallery" },
    { "scene": "scene_003", "view": { "yaw": 40, "pitch": 0, "fov": 80 } }
  ]
}
```

- `id` is stable and addressable (Principle 10).
- `scenes` is ordered. Each entry references a Scene by id.
- Each entry may carry tour-only data: `note` (text shown in this tour) and
  `view` (a starting viewpoint used only in this tour, overriding the Scene's
  default for this tour alone).
- A Tour contains no `start` field. A tour begins at any of its scenes, and a
  Scene can be entered directly by URL.
- A Tour contains no link structure. Movement between scenes in a tour is
  done by following the Scene's own links, or by the tour's order when a
  viewer offers "next" and "previous".
- Tours do not nest. A Tour may not contain another Tour. Loaders may reject
  such entries.

### Membership is derived, never stored

A Scene does not record which tours contain it. To find a Scene's tours, a
loader reads all Tour documents. This keeps membership in one place and
prevents tours and scenes from disagreeing.

### Ordering

"Next in tour" and "linked from here" are different relationships. A Scene
has no "next" unless a link says so. The tour defines next and previous
within the tour. Links define what a visitor can reach from where they stand.

---

## Starting a Tour

A Scene may contain an object action that starts a tour:

```json
{
  "id": "obj_start",
  "type": "startTour",
  "tour": "tour_mackenzie_main"
}
```

The action names the tour by id. The Tour does not refer back to the Scene
that launches it. Each relationship is declared in exactly one place.

---

## Coordinate Systems

Each Scene declares which system its objects use, through the object's
`location` field.

### Image

```
x
y
```

Normalised values (0 to 1), origin at top-left, `x` increasing right and `y`
increasing down.

---

### Panorama

```
yaw
pitch
```

Units: degrees.

Origin: `yaw = 0` is the panorama's initial forward heading at capture time,
a per-scene relative reference. It is not magnetic north, unless the scene
sets `headingReference: "magnetic-north"`, in which case `yaw = 0` is true
north and the capture heading is stored separately. Relative heading is the
default, since no current panorama carries verified north data.

`pitch = 0` is the horizon. Positive pitch looks up.

---

### Video

```
t
```

Seconds from the start of playback. Identifies a stop point on a video or
360_video timeline.

Optional, for 360_video only:

```
yaw
pitch
```

A 360 video has a full sphere of view at any timestamp, so a stop point may
also set the direction the viewer faces when playback pauses there. Same units
and origin as the Panorama system.

---

### 3D

```
x
y
z
```

Follows glTF convention: right-handed, Y-up, units in meters. Stated by
reference rather than redefined, consistent with UISP building on glTF.

---

*Conversion between coordinate systems, for example deriving an x/y/z position
from a panorama's yaw/pitch for the same object, is not yet defined. It is
deferred to the 3D and immersive device phases. See ROADMAP.md.*

---

## Object Actions

Objects may support:

- zoom
- highlight
- playAudio
- playVideo
- openDocument
- openURL
- startTour
- showAnnotation
- goto

`goto` navigates to another Scene or object through the object's `links`. A
link with `returnable: true` preserves the current view or playback state.
Without `returnable`, a `goto` is one-way and no state is preserved.

---

## Presentation

A Scene carries no styling of any kind. It does not name colours, fonts,
marker shapes, transition durations, or panel layout.

Presentation is supplied by a Theme document (THEME_SPEC.md), chosen by the
viewer or publisher. The same Scene therefore looks different under different
themes without being edited, and a theme can be replaced without touching any
Scene.

---

## Renderer Conformance

This specification does not depend on a renderer. A renderer that presents
Scenes implements the operations and events in `RENDERER_CONTRACT.md` and
passes its conformance suite before use.

Renderers may support a subset of media types and capabilities. A Scene that
needs a missing capability still loads, with the affected features degraded or
hidden (Principle 2, Progressive Enhancement).

---

## Scene API

Every viewer exposes a common API. The core implements it. Renderers do not.

```
Scene.load()

Scene.goto(id)

Scene.highlight(id)

Scene.play(id)

Scene.open(id)

Scene.startTour(id)

Scene.back()

Scene.search(text)

Scene.find(tag)
```

This API stays stable regardless of renderer or theme.

`Scene.back()` returns to the state before the most recent `returnable`
`goto`, restoring the previous Scene or object and, where applicable, its
paused playback position and view. Non-returnable transitions are not pushed
onto this history, so `back()` only unwinds detours that were explicitly
marked resumable.
