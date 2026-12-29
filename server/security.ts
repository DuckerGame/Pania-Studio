import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin, PreviewServer, ViteDevServer } from 'vite';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/** Runs before every API and Vite middleware, including in preview mode. */
export function localRequestGuard(req: IncomingMessage, res: ServerResponse, next: () => void) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const port = req.socket.localPort;
  const hosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`]);
  const host = req.headers.host ?? '';
  const origin = req.headers.origin;
  const site = req.headers['sec-fetch-site'];
  if (!LOOPBACK.has(req.socket.remoteAddress ?? '') || !hosts.has(host) ||
      (origin !== undefined && origin !== `http://${host}`) ||
      (site !== undefined && site !== 'same-origin' && site !== 'none')) {
    res.statusCode = 403;
    res.end('Local same-origin requests only');
    return;
  }
  const target = req.url ?? '';
  // Connect accepts absolute-form targets and case-insensitive mount paths.
  // Reject non-origin-form and use the same casing rules before any API checks.
  if (!target.startsWith('/') || target.startsWith('//')) {
    res.statusCode = 400;
    res.end('Origin-form request target required');
    return;
  }
  const path = target.split('?')[0].toLowerCase();
  if (path.startsWith('/api/')) {
    const allowed = path === '/api/t3/focus' ? 'POST' : 'GET';
    if (req.method !== allowed) {
      res.statusCode = 405;
      res.setHeader('Allow', allowed);
      res.end('Method not allowed');
      return;
    }
    // A form POST without Origin must not launch an application.
    if (allowed === 'POST' && origin !== `http://${host}`) {
      res.statusCode = 403;
      res.end('Same-origin POST required');
      return;
    }
    if (path.startsWith('/api/t3') && process.env.PANIA_LOCAL_DATA !== '1') {
      res.statusCode = 503;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: false, reason: 'local-data-disabled' }));
      return;
    }
  }
  next();
}

export function localSecurity(): Plugin {
  const mount = (server: ViteDevServer | PreviewServer) => {
    server.middlewares.use(localRequestGuard);
  };
  return {
    name: 'pania-local-security',
    enforce: 'pre',
    configResolved(config) {
      for (const options of [config.server, config.preview]) {
        if (options.host !== '127.0.0.1' || options.cors !== false) {
          throw new Error('Pania Studio requires host 127.0.0.1 and CORS disabled.');
        }
      }
    },
    configureServer: mount,
    configurePreviewServer: mount,
  };
}
