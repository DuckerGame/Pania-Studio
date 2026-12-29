# Pania Studio fork / 2026-12-29

- Implementation owner: Codex (primary assistant).
- Independent reviewer: security_review subagent, read-only upstream review.
- Repository: DuckerGame/Pania-Studio, local E:/PaniaLand/studio.
- Base: felixgollnhuber/t3-office `b14eb1c1f02933df071f62f32f79ed954dceadd8`.
- Authorization: fork as Pania Studio; audit hack/virus/reboot/backdoor; owner DuckerGame.
- Scope: initial branded fork, safer local defaults, security fixes, docs and regression checks.
- Excluded: full Thai localization, game changes, live DB migration, agent command
  orchestration, public deployment and installers.
- One implementation owner; reviewer made no edits. No Pania game repositories changed.
- Acceptance: build, HTTP security tests in dev/preview, dependency audit,
  retained MIT attribution, review report and explicit live-data opt-in.
- Tests use disabled integrations; no real T3 transcripts are copied or committed.
- See SECURITY-REVIEW.md for findings, fixes and validation limits.

## Follow-up: actual Pania Land assets

User requested proceeding with a new Pania Studio using the game's assets.
Owner: Codex; independent reviewer: village_review. Scope and validation are in
PANIA-ASSETS.md. New default village, Thai dashboard and original animated Human
models; previous office stays available through `?view=classic`. Source assets and
all three game repositories remain unchanged. Assets are imported locally rather
than relicensed or published with the MIT code.

## Current-runtime replacement and Client retirement - 29 December 2026

Owner: Codex. User rejected the Human Start prototype and explicitly authorized
retiring the old asset set from both Studio and Client. Current Studio uses actual
Godot captures of Lumeria and production guild Humans, with local sprite playback.
The previous follow-up's claim that Client is unchanged is superseded: Client
atlas indexes, editor palettes, art-direction guidance and retired art were updated.
No source Human model or animation was altered. Review/validation: PANIA-ASSETS.md.
