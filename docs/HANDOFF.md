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
