# Realistic human asset review

Reviewed: 2026-11-27 UTC.

## Current production humans

- The six pinned Rocketbox GLB identities remain the production baseline.
- Their existing textures, 52 ARKit-compatible facial morphs, finger bones and native body clips are retained.
- This pass fixes the renderer so `m*_head`, `m*_body` and opacity hair materials receive dedicated physical treatment instead of being handled as generic `Body` meshes.

## Replacement candidates

### MakeHuman / MPFB core assets — suitable candidate

- Official license: bundled meshes, targets, textures, clothes, poses and expressions are CC0.
- Official project guidance explicitly allows closed-source games, commercial video and resale/modification of exported models.
- Candidate use: create a small, curated set of individual adult identities offline; author face morphs and LODs; export optimized GLB files; keep only bundled/system CC0 assets unless a third-party asset license is separately recorded.
- Sources:
  - https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md
  - https://static.makehumancommunity.org/makehuman/faq/are_makehuman_files_free.html
  - https://static.makehumancommunity.org/assets/assetpacks.html

### MB-Lab — rejected for the production GLB library

- The model database and generated 3D models are AGPL-3.0 by default.
- That is incompatible with distributing the current closed production asset library without a larger licensing/source-distribution change.
- Source: https://github.com/animate1978/MB-Lab-docs/blob/master/docs/license.rst

### Khronos glTF Sample Assets — evaluation/reference only

- The official collection has per-model licenses rather than one blanket license.
- It can supply rendering references or isolated assets only after recording the exact model README/license; it is not a direct replacement library.
- Source: https://github.com/KhronosGroup/glTF-Sample-Assets

## Implemented Human V2 experiment

- Pinned source: official `makehumancommunity/mpfb2` commit `d9648f3257a0b9712281d466245f30d656250154`.
- Consumed CC0 data only: HM08 base mesh, macro/detail targets, expression units, `game_engine` rig, weights and vertex metadata. No MPFB GPL Python code or third-party community asset is distributed.
- Twenty baked identities are present (10 male, 10 female; young/old; varied ancestry macros, height, weight, muscle and local facial/body targets).
- Every identity has a full LOD with seven facial morph targets and a mobile LOD with baked identity, the same 53-bone skeleton and 46% triangle target.
- The experiment is opt-in (`humanv2`) and does not replace the six stable production humans.
- Current garments are only geometry-compatible material regions. Hair and production skin/eye/clothing assets deliberately remain for later blocks.

## Decision

Human V2 is licensed and technically integrated, but remains experimental until a physical-device Studio before/after video is inspected. Do not promote it to the default based on GLB validation or Blender neutral renders alone.
