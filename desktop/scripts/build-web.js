/*
 * Builds the web folder the Windows app loads.
 *
 * The console is the same files the site serves: nothing is rewritten, nothing
 * is a second copy of the design. The only addition is the shim script, which
 * teaches the page that it is inside the app (SQLite instead of browser
 * storage, the production API instead of relative /api paths).
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..', '..');
const out = resolve(here, '..', 'web');

const FILES = [
  'login.html',
  'gym.html',
  'member-gym.html',
  'receipt.html',
  'index.html',
  'style.css',
  'script.js',
  'outbox.js',
  'outbox-storage.js',
  'escpos.js',
  'qrcode.min.js',
  'favicon.png',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png'
];

const DIRS = ['images'];

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const missing = [];
for (const f of FILES) {
  const src = join(repo, f);
  if (!existsSync(src)) { missing.push(f); continue; }
  copyFileSync(src, join(out, f));
}

for (const d of DIRS) {
  const src = join(repo, d);
  if (existsSync(src)) cpDir(src, join(out, d));
}

copyFileSync(join(here, '..', 'web-src', 'desktop-shim.js'), join(out, 'desktop-shim.js'));
copyFileSync(join(here, '..', 'web-src', 'selftest.html'), join(out, 'selftest.html'));

// The shim has to run before anything else on the page: it installs the SQLite
// store and the API origin that every later script uses.
const HTML = ['login.html', 'gym.html', 'member-gym.html', 'receipt.html', 'index.html'];
for (const f of HTML) {
  const p = join(out, f);
  if (!existsSync(p)) continue;
  let html = readFileSync(p, 'utf8');
  if (!html.includes('desktop-shim.js')) {
    const tag = '<script src="/desktop-shim.js"></script>';
    html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + tag) : tag + html;
    writeFileSync(p, html);
  }
}

const size = FILES.reduce((n, f) => {
  const p = join(out, f);
  return n + (existsSync(p) ? statSync(p).size : 0);
}, 0);

writeFileSync(
  join(out, 'build-info.json'),
  JSON.stringify({ builtAt: new Date().toISOString(), files: FILES, missing, bytes: size }, null, 2)
);

if (missing.length) {
  console.error('missing from the repository: ' + missing.join(', '));
  process.exit(1);
}
console.log('web built: ' + FILES.length + ' files, ' + Math.round(size / 1024) + ' KB');

function cpDir(from, to) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSyncSafe(from)) {
    const s = join(from, entry);
    const t = join(to, entry);
    if (statSync(s).isDirectory()) cpDir(s, t);
    else copyFileSync(s, t);
  }
}

function readdirSyncSafe(p) {
  return existsSync(p) ? readdirSync(p) : [];
}
