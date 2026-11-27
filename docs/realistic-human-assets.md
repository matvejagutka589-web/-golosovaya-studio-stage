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

## Decision

Do not replace the current cast with an unverified download. The next model-replacement stage should build two MakeHuman CC0 pilot identities, preserve commercial-use provenance, retarget the existing animation set, add facial morphs, then compare payload, render time and real frames against Rocketbox before promoting them.
