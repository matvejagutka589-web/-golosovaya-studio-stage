# Human V2 build input

This directory contains only project-authored recipes and build tooling. It does not vendor MPFB source code.

The builder consumes the pinned official `makehumancommunity/mpfb2` commit recorded in `identities.json`. MPFB core graphical assets — base mesh, targets, rigs, weights and mesh metadata — are CC0. The Blender add-on code is used only as documentation/reference and is not distributed in the generated GLB files.

Generated GLB files contain:

- MakeHuman HM08 body geometry with recipe-specific CC0 morph targets baked into vertices;
- the CC0 `game_engine` skeleton and skin weights;
- seven basic facial morph targets on LOD0;
- a deterministic idle animation;
- project-authored fitted placeholder garments for safe experimental review.

Third-party MakeHuman community assets are deliberately excluded.
