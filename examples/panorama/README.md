# Phase 3 panorama prototype

Confirmed working in a real browser: panorama load, multi-level tile
adapter (thumb/mobile/full zoom-driven LOD), toolbar, shift-click
coordinate copy, and the full marker popup (re-center, copy link, close).

## Known placeholder — fix after Make.com pipeline runs

The tier URLs for this scene live in descriptors/media.main.json. thumb and mobile are simulated with chained ImageKit transforms and are not real files. full is the real uploaded original.

## Not yet built

No panorama-to-panorama linking (ROADMAP.md's "scene transitions" for
Phase 3) — this is a single-panorama prototype with object markers only,
not a tour.
