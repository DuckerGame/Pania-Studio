# Current Pania Land assets in Studio - 2026-12-29

Owner: Codex. The user rejected the historical Human Start composition and asked
for the actual latest map, models and assets. That composition and its local art
bundle have been removed. The default scene now uses Lumeria, including its
current shop-front atlas, captured through the production Godot map renderer.

`npm run assets:import` runs `scripts/capture-current-pania.gd` against the sibling
Client. It renders the production Human actor, modular wardrobe, Apprentice/Mage
paint, approved guild palette, anime lighting and linework. Both sexes have eight
frames each for idle and walking. The browser plays these rendered sprite sheets;
it does not run the old Adventurer GLBs or reproduce Godot shaders approximately.
The scene is a read-only team visualization, not a playable or live-streamed game.

Prerequisites: the current Pania Client checkout with imported Godot resources and
Godot 4.7.2 Compatibility/ANGLE on Windows. Set GODOT_BIN if needed. Build/test
processes must source E:/PaniaLand/Build-Env.ps1. A failed export is an error; there
is no fallback to historical art. No music is exported or added.

Generated files live in gitignored `public/pania-current/`. Their SHA-256 hashes
and key source hashes are recorded in `manifest.json`. Source model geometry,
paint, rigs and animations remain unchanged. These assets are private local
content, not relicensed by the upstream MIT code license or pushed to GitHub.

Studio controls: team/status/search filters, up to 16 animated representatives,
read-only transcript inspector, pause, zoom and reduced-motion support. The
classic office remains at `?view=classic`. Live T3 access remains opt-in; tests use
demo data and do not read real conversations.

Verification: production export passed 74 checks. Typecheck/build and headless
Edge desktop/mobile UI smoke checks passed, including changing animation frames,
selection/transcript, filters, pause/zoom, unavailable-live state, no page errors
and no external requests. Screenshots are under E:/PaniaLand/builds/studio-village.

Client cleanup was separately authorized: see client/docs/HUMAN-START-RETIREMENT.md.
The earlier independent review concerned the superseded Three.js prototype; do
not treat that review as approval of this replacement Canvas renderer.

Final validation: Godot current_art_editor passed; map_packs passed 32/32 after
rebuilding the final index (its deliberate missing-pack fallback emits a warning).
Client typecheck and five unit suites passed 24 tests. Studio security tests passed
4/4. The final online npm audit could not reach registry.npmjs.org (ENOTFOUND);
no new clean dependency-audit claim is made. Independent read-only review by
village_review found no actionable issues in the scoped replacement/retirement.
