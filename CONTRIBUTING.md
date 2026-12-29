# Contributing to Pania Studio

Read README.md and SECURITY.md before changes. Preserve LICENSE and attribution.
Run npm ci --ignore-scripts, npm run build, npm test, and npm audit.
On the Pania workspace, dot-source E:\PaniaLand\Build-Env.ps1 before build/test.

The frontend is TypeScript/three.js in src/. Read-only adapters live in server/.
server/security.ts must precede every API in both Vite modes. Never add third-party
scripts to the private-data origin. New integrations must be explicitly enabled.
Keep real transcripts, usage and local config out of commits and screenshots.
Do not commit dist/. GitHub Pages is manual-only.
