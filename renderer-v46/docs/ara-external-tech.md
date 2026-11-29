# External technology experiments

Idea to 3D: https://github.com/jackywest/idea-to-3d/tree/9bb6749610223cd0ffc009abee38fc3bc62f3716 — MIT, Copyright (c) 2026 Jacky West. Reviewed cine.js and THIRD_PARTY.md. Cine V22 implements similar multi-sample shot selection independently; no upstream code/assets copied. Three-ws-motion: https://github.com/nirholas/three-ws-motion/tree/ffdc48ec9db88c144cdd3e63fa7f9621785f3341 — Apache-2.0; candidate only, not bundled. Requires actual Ara rig retargeting and contact validation. No paid runtime.

## Cine V23

Pinned original Three-ws-motion JS runtime under third-party/three-ws-motion; Apache-2.0 notice retained and included with served assets. Only six explicit upper-body actions adapted; canonical avatar not included. Tests verify the source solver; CI checks actual Ara bone mapping. No claim of accurate contact or photorealism.

## Cine V24

Recast Navigation JS (https://github.com/isaac-mason/recast-navigation-js), MIT, build-only pinned core/generators/wasm 0.43.1. Package licenses copied on successful bake. No browser WASM. Actual runtime activation depends on the generated status JSON; blocked builds use V18 paths. No actual Recast execution locally (npm DNS EAI_AGAIN).
