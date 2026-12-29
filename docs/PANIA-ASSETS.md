# Pania Land assets in Studio - 2026-12-29

The office is upstream's T3 Office; its people are the current Human models of
Pania Land. Neither the historical Human Start set nor the old Adventurer GLBs
are used, and there is no fallback to them.

`npm run assets:import` runs `scripts/export-pania-people.gd` in the sibling
Client with Godot 4.7.2 (Compatibility/ANGLE; set GODOT_BIN if needed). For each
look in `src/cast.ts` it writes one skinned mesh with the game's own colours baked
into a small atlas. The browser draws them with three.js toon shading and
upstream's joint animation, so this is the production geometry and paint but not
the Godot shaders or animation clips. The Client is only read. Headphones on
some people are added by Studio.

Generated files live in the gitignored `public/pania-people/`; `manifest.json`
records their SHA-256 hashes and those of the key sources. They are private local
content, not covered by the MIT license of this repository and never pushed.

Everything else in the room is generated in code. Fonts are Nunito and Noto Sans
Thai (OFL), bundled from Fontsource. The provider marks in the usage panel come
from T3 Code (MIT) and belong to their owners.
