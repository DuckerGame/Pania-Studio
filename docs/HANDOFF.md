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

## Positions instead of personal names - 29 December 2026

Owner: Claude Code, on the user's request. The village shows a Thai job position
wherever it showed the upstream's random personal names (labels, team list,
inspector, search, latest activity). `src/pania/positions.ts` infers it from the
thread title, then from the project; it is a display label, not data stored in T3.
The lead thread is "หัวหน้าทีม", subagents are "ผู้ช่วย…", and people sharing a
position are numbered. The classic office (`?view=classic`) keeps upstream names.
Covered by `tests/positions.test.ts` and `tests/village-smoke.mjs`; not checked
against live T3 threads and not independently reviewed.

## Original office with Pania assets - 29 December 2026

Owner: Claude Code. The user clarified that the fork should work exactly like T3
Office with only the assets changed, in the Pania Land look and not as pixel art.
This supersedes the village sections above: `src/pania/`, `?view=classic` and the
sprite capture are removed, and the upstream office is the only view.

- People: current production Humans (see PANIA-ASSETS.md), posed by the upstream
  joints. Without the private files the upstream box people appear.
- Room: the upstream floor plan as a café office. Furniture, plants and pets are
  still built in code, with rounded shapes; they are not game assets.
- Picture: `src/picture.ts` replaces the pixel renderer (full resolution, MSAA,
  toon shading, ink lines). It resembles the game's look; it is not its shaders.
  The setting `pixel` became `sharpness`.
- Names: short English positions (`src/positions.ts`, table in the README); the
  agent sheet shows the full title as a tooltip.
- AI usage replaces the DJ booth panel (user request), after the Limits page of
  T3's mobile app: `src/usagepanel.ts`, `src/limits.ts`, `server/limits.ts`. Each
  provider is its own group; Grok, OpenCode and others used to be counted as
  Cursor. Differences from the app: accounts count equally (no plan weights),
  reset credits are shown but cannot be spent here, low bars turn amber and red.
  Provider marks come from T3 Code (MIT, credited in `src/providers.ts`).
- Music: the radio, its settings and keys m/n/l remain. The panel's track list,
  seeking and the unused YouTube half of the player are gone.

Checks: typecheck, build, `npm test`, `tests/ui-smoke.mjs` (demo data and mocked
live limits). The limits reader was also run on this machine's T3 caches. Live
threads were not opened, and there was no independent review.
