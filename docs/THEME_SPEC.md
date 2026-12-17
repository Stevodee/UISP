# THEME_SPEC.md

# Theme Specification, Version 0.1

**Status:** Draft.

## Purpose

A Theme defines how a Scene looks and moves. It is an external file, chosen by
the viewer or publisher, and it is never part of a Scene.

A theme controls:

- **Looks:** colours, type scale, spacing, corner radii, marker shapes, sizes,
  and icon per object type.
- **Transitions:** how long named transitions take and which easing they use.
- **Panels:** where info text sits, how wide it is, and how it is typeset.
- **Motion preference:** motion values, overridden by the viewer's reduced
  motion setting.

A theme does not control meaning. It cannot change what a marker is, where it
sits, what it links to, or how large its hit area is.

---

## Principles

1. **Data, not code.** A theme is a JSON document. It contains values, never
   scripts, stylesheets, URLs or expressions. This keeps themes safe to share,
   easy to validate, and incapable of tracking the viewer.
2. **One source, many renderers.** Every renderer reads the same theme. CSS is
   an output a DOM adapter may generate from a theme. It is never the source,
   because CSS cannot reach markers drawn inside a three.js scene or a headset.
3. **The core owns meaning and floors.** Accessibility floors and hit areas are
   enforced by the core. A theme cannot override them.
4. **Partial themes still load.** Every token has a built-in default. A theme
   that omits values, or was written for an older version, loads, and the gaps
   are filled from defaults.
5. **A theme never breaks a scene.** Invalid values fall back to defaults and
   are reported. A broken theme does not stop a Scene from opening.

---

## Document structure

```json
{
  "themeSpec": "0.1",
  "id": "theme_gallery_dark",
  "title": "Gallery, dark",
  "tokens": { },
  "shapes": { },
  "markers": { },
  "transitions": { },
  "panels": { },
  "reducedMotion": { }
}
```

- `themeSpec` names the version of this specification the theme was written
  for. Readers follow the same major-version rule as SCENE_SPEC.
- `id` is a stable identifier. It is used for selection and never changes.
- `title` is display text for choosing a theme.

Every section is optional. Missing sections take defaults.

---

## Tokens

Tokens are named values. Renderers refer to tokens by name, never by raw value.

```json
"tokens": {
  "color": {
    "surface": "#15130f",
    "text": "#f4eee2",
    "accent": "#d9a441",
    "markerFill": "#d9a441",
    "markerStroke": "#15130f",
    "focus": "#ffffff"
  },
  "type": {
    "family": "system-sans",
    "scale": { "label": 14, "body": 16, "title": 22 }
  },
  "space": { "xs": 4, "sm": 8, "md": 16, "lg": 24 },
  "radius": { "sm": 4, "md": 10 }
}
```

- Colours are hex values. Other colour formats are converted by the loader.
- `family` is one of a declared set of font identifiers: `system-sans`,
  `system-serif`, `system-mono`. A theme cannot load a font from a URL.
- Sizes are unitless numbers in CSS pixels. Renderers convert them as needed.

---

## Shapes

Marker shapes come from a fixed set. A theme cannot define a new shape.

| Shape | Description |
|---|---|
| `dot` | Filled circle. |
| `ring` | Circle outline. |
| `label` | Text in a rounded box. |
| `pill` | Text in a fully rounded box. |
| `icon` | An icon from the declared icon set. |

The icon set is declared by the core. A theme refers to icons by name. It
cannot include icon data.

---

## Markers

Markers are keyed by object type, with a `default` for types not listed.

```json
"markers": {
  "default": { "shape": "dot", "size": 14, "fill": "color.markerFill", "stroke": "color.markerStroke" },
  "artefact": { "shape": "ring", "size": 18, "fill": "color.accent", "stroke": "color.markerStroke", "icon": null },
  "info": { "shape": "pill", "size": 22, "fill": "color.surface", "stroke": "color.accent", "icon": "info" }
}
```

- `shape` is one of the fixed shapes.
- `size` is a number in CSS pixels, or a token reference.
- `fill` and `stroke` are token names.
- `icon` is an icon name from the core's declared set, or `null`.
- `label` (optional) gives the text placement: `above`, `below`, `right`, or
  `hidden`.

**Marker size is a visual value. Hit area is not.** The hit area of an object
is set by the core and the adapter, with a minimum size enforced by the floors
below. A marker's size can change with the theme; its hit area cannot.

Token references in `fill`, `stroke` and `size` are full paths from the theme root, such as `color.accent`.

---

## Transitions

Transitions are named by the core. The theme supplies their timing.

```json
"transitions": {
  "crossfade": { "duration": 400, "easing": "ease-in-out" },
  "arrive": { "duration": 700, "easing": "ease-out" },
  "marker-fade": { "duration": 250, "easing": "linear" },
  "highlight": { "duration": 150, "easing": "ease-out" }
}
```

- `duration` is in milliseconds, from 0 to 2000.
- `easing` is one of `linear`, `ease-in`, `ease-out`, `ease-in-out`.
- A transition the theme does not name uses the default for that name. An
  unknown name from the core uses a default crossfade.

The core names what happens (`arrive`, `crossfade`). The theme decides how
long it takes and how it moves. Scenes never carry timing.

---

## Panels

Panels show info text. The text is content and comes from the Scene. The
theme controls only layout.

```json
"panels": {
  "position": "side",
  "width": 360,
  "maxHeight": 0.6,
  "background": "color.surface",
  "text": "color.text",
  "typeScale": "body"
}
```

- `position` is `side`, `bottom` or `overlay`.
- `width` is in CSS pixels. `maxHeight` is a fraction of the viewport height,
  from 0.1 to 1.
- `background` and `text` are colour token names.
- `typeScale` is a key in `tokens.type.scale`.

---

## Reduced motion

```json
"reducedMotion": {
  "transitions": "instant",
  "allowFade": true
}
```

- When the viewer's reduced motion preference is set, every transition is
  replaced by an instant change or, if `allowFade` is true, a fade with a
  duration no longer than 150 ms, and no motion at all.
- The viewer's preference overrides everything in this section. A theme cannot
  opt out.

---

## Floors (enforced by the core)

These values are part of the core and cannot be overridden by a theme. A
resolved theme that violates a floor has the offending value replaced by the
default, and an error is reported.

| Floor | Value |
|---|---|
| Text contrast against its background | at least 4.5:1 |
| Non-text contrast (marker and focus against background) | at least 3:1 |
| Minimum hit area for any object | 44 CSS px |
| Focus indicator | required and visible; a theme cannot set it to none |
| Motion under reduced motion | none beyond `reducedMotion` allows |

Contrast is checked on the resolved colours, so a theme cannot pass by layering
colours that look different once combined.

---

## Validation and fallback

The loader validates a theme in this order:

1. Parse the JSON. If parsing fails, use the default theme and report the error.
2. Check `themeSpec`. An unsupported major version uses the default theme.
3. Reject any string that is a URL, a script, or an expression. Reject unknown
   shape names, icon names and font families by falling back to the default for
   that value.
4. Fill every missing token, marker, transition and panel value from defaults.
5. Check the floors. Replace each failing value with its default and report it.
6. Produce the resolved theme. This is the only form passed to any renderer.

The loader never modifies the source file.

The default theme file in `conformance/themes/default.json` is the reference for fallback values.

---

## Generated CSS

A DOM adapter may generate a stylesheet from the resolved theme. The generated
CSS:

- declares every token as a custom property on `:root`,
- contains no external references, imports or fonts loaded from URLs,
- is regenerated whenever the resolved theme changes.

Generated CSS is an output and is never edited by hand. A `theme.css` in a
published page is a build product, not a source file.

---

## Safety and privacy

- A theme may not load remote resources of any kind.
- A theme may not run code or contain expressions.
- Icons and fonts come only from sets declared by the core.
- Themes contain no fields for tracking, identifiers of the viewer, or
  anything about the reader.

These rules keep themes shareable and inspectable, which matches Principle 7
(Scenes Are Data) and the privacy values this project is built on.

---

## Versioning

- This document is theme spec `0.1`.
- Additive changes (new optional tokens, new marker options, new transition
  names) bump the minor version.
- Changing the meaning of a value, or adding a shape, bumps the major version.
- Themes written for an older minor version load with defaults for anything
  new.

---

## Open questions

- Should a theme be able to set a per-object style for one object in a scene?
  Recommendation: no, for now. Object type plus theme covers the look. Per-object
  styling can come later if a real case needs it.
- Should there be a theme inheritance mechanism, where one theme extends
  another? Recommendation: defer. Partial themes with defaults cover most cases.
- Should the core ship a small set of named built-in themes? Recommendation:
  yes, at least one light and one dark, so every viewer has a conformant
  starting point.
