#!/usr/bin/env node
// Test-only: serves dist/index.html the way the review page does, under its exact sandbox policy.
// Usage: node tests/serve-edition.mjs [port]   (default 4174)
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Short Approach: the delivery page's exact header (a superset of 003's: adds frame-src, object-src,
// base-uri, form-action and frame-ancestors)
export const CSP = "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-downloads; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; worker-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'";
const file = process.env.EDITION_FILE || join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'short-approach', 'index.html'); // EDITION_FILE: test another build

export function serveEdition(port = 4174) {
  return new Promise((resolve) => {
    const srv = createServer((req, res) => {
      const path = new URL(req.url, 'http://x').pathname;
      if (path !== '/' && path !== '/index.html') { res.writeHead(404, { 'Content-Security-Policy': CSP }).end('not found'); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': CSP, 'Cache-Control': 'no-store' });
      res.end(readFileSync(file));
    }).listen(port, '127.0.0.1', () => resolve(srv));
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.argv[2] || 4174);
  await serveEdition(port);
  console.log(`single-file edition under the review sandbox policy: http://127.0.0.1:${port}`);
}
