# Pania Studio security

This is a local, single-user viewer, not an authenticated network service.
Run npm ci --ignore-scripts, then npm start. Local T3/provider data is disabled
unless --live / PANIA_LOCAL_DATA=1 is explicitly set. GitHub reads require
--github / PANIA_GITHUB=1 separately.

The server binds to 127.0.0.1. The first middleware checks socket peer, exact
local Host and port, Origin, Fetch Metadata and API methods in dev and preview.
CORS is disabled. POST focus requires the exact page origin and only launches
 the fixed T3 application on macOS. SQLite remains read-only/query-only.

No external JavaScript player is loaded. Weather simulation is the default;
selecting real weather sends coordinates to Open-Meteo. GitHub integration uses
the local signed-in gh CLI. No telemetry was identified in the reviewed source.

Do not expose this service using a tunnel, reverse proxy or LAN forwarding.
These controls do not authenticate other local processes/users. The Vite dev
server serves development source; prefer npm start for everyday use.

Review scope and limitations: [security review](docs/SECURITY-REVIEW.md).
Do not post sensitive transcripts, credentials or working exploits in public issues.
Privately contact a DuckerGame repository administrator for security reports;
private vulnerability reporting availability has not been verified for this fork.
