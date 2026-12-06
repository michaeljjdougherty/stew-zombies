// =============================================================================
// Stage the web game for the Xbox app.
//
// Copies index.html, src/ and assets/ into xbox/StewZombies/web/ and makes the
// copy run with no CDN: three.js (only the addon files the game imports, plus
// whatever those import) and PeerJS are vendored into web/vendor/, and the
// staged index.html's import map points at them. The repo's own index.html is
// never changed, so the website keeps loading from the CDN as before.
//
// Online play (PeerJS signalling), careers and leaderboards (Firebase) still
// need the internet; everything needed to load and play solo is local.
//
// Run: node tools/xbox/stage-web.mjs [--vendor-from <dir with the .tgz files>]
// =============================================================================
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'xbox/StewZombies/web');
const THREE_VER = '0.160.0';
const PEER_VER = '1.5.4';

const args = process.argv.slice(2);
const vendorFrom = args.includes('--vendor-from') ? path.resolve(args[args.indexOf('--vendor-from') + 1]) : null;

// ---- 1. fresh copy of the game ------------------------------------------------
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.cpSync(path.join(ROOT, 'src'), path.join(OUT, 'src'), { recursive: true });
fs.cpSync(path.join(ROOT, 'assets'), path.join(OUT, 'assets'), { recursive: true });
let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

// Check the versions here still match the site's, so a three.js bump on the
// website can't silently ship a different three.js on Xbox.
const want = `https://cdn.jsdelivr.net/npm/three@${THREE_VER}/`;
if (!html.includes(want)) throw new Error(`index.html no longer loads three@${THREE_VER}; update THREE_VER in tools/xbox/stage-web.mjs`);
const peerSrc = fs.readFileSync(path.join(ROOT, 'src/net/peer.js'), 'utf8');
if (!peerSrc.includes(`peerjs@${PEER_VER}/`)) throw new Error(`src/net/peer.js no longer loads peerjs@${PEER_VER}; update PEER_VER in tools/xbox/stage-web.mjs`);

// ---- 2. get the npm packages --------------------------------------------------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stew-xbox-'));
const tgz = (name, ver) => {
  const file = `${name}-${ver}.tgz`;
  if (vendorFrom && fs.existsSync(path.join(vendorFrom, file))) return path.join(vendorFrom, file);
  execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['pack', `${name}@${ver}`, '--pack-destination', tmp, '--silent'],
    { stdio: ['ignore', 'ignore', 'inherit'], shell: process.platform === 'win32' });
  return path.join(tmp, file);
};
const unpack = (file, name) => {
  const dir = path.join(tmp, name);
  fs.mkdirSync(dir, { recursive: true });
  execFileSync('tar', ['-xzf', file, '-C', dir]);
  return path.join(dir, 'package');
};
const threePkg = unpack(tgz('three', THREE_VER), 'three');
const peerPkg = unpack(tgz('peerjs', PEER_VER), 'peerjs');

// ---- 3. vendor three.js: the core build plus the addon files actually used ---
const VENDOR = path.join(OUT, 'vendor');
const threeOut = path.join(VENDOR, `three@${THREE_VER}`);
fs.mkdirSync(path.join(threeOut, 'build'), { recursive: true });
fs.copyFileSync(path.join(threePkg, 'build/three.module.js'), path.join(threeOut, 'build/three.module.js'));

const jsFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
  d.isDirectory() ? jsFiles(path.join(dir, d.name)) : d.name.endsWith('.js') ? [path.join(dir, d.name)] : []);
const SPEC = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g;
const specs = (code) => [...code.matchAll(SPEC)].map((m) => m[1]);

const jsm = path.join(threePkg, 'examples/jsm');
const queue = [];
for (const f of jsFiles(path.join(ROOT, 'src'))) {
  for (const s of specs(fs.readFileSync(f, 'utf8'))) if (s.startsWith('three/addons/')) queue.push(s.slice('three/addons/'.length));
}
const addons = new Set();
while (queue.length) {
  const rel = path.posix.normalize(queue.pop());
  if (addons.has(rel)) continue;
  const src = path.join(jsm, rel);
  if (!fs.existsSync(src)) throw new Error(`three addon not found: ${rel}`);
  addons.add(rel);
  for (const s of specs(fs.readFileSync(src, 'utf8'))) {
    if (s.startsWith('.')) queue.push(path.posix.join(path.posix.dirname(rel), s));
  }
}
for (const rel of addons) {
  const dst = path.join(threeOut, 'examples/jsm', rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(path.join(jsm, rel), dst);
}

// ---- 4. vendor PeerJS ---------------------------------------------------------
fs.copyFileSync(path.join(peerPkg, 'dist/peerjs.min.js'), path.join(VENDOR, 'peerjs.min.js'));

// ---- 5. point the staged page at the local copies ------------------------------
html = html.split(want).join(`./vendor/three@${THREE_VER}/`);
// src/net/peer.js skips its CDN loader when window.Peer already exists
html = html.replace('<script type="module" src="src/main.js"></script>',
  '<script src="vendor/peerjs.min.js"></script>\n<script type="module" src="src/main.js"></script>');
if (!html.includes('vendor/peerjs.min.js')) throw new Error('could not find the main.js script tag in index.html');
fs.writeFileSync(path.join(OUT, 'index.html'), html);

fs.rmSync(tmp, { recursive: true, force: true });

// ---- report --------------------------------------------------------------------
let files = 0, bytes = 0;
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { files++; bytes += fs.statSync(p).size; } } };
walk(OUT);
console.log(`staged ${files} files (${(bytes / 1048576).toFixed(1)} MB) in xbox/StewZombies/web, three addons: ${addons.size}`);
