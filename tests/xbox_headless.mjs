// Xbox app headless test: the staged game loads with no CDN, and the UWP
// project's files are all there.
// Run: node tests/xbox_headless.mjs [--no-stage] [--no-browser]
//   --no-stage   reuse xbox/StewZombies/web from an earlier run (stage-web needs npm access)
//   --no-browser skip the offline browser load
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'xbox/StewZombies');
const WEB = path.join(APP, 'web');
const args = process.argv.slice(2);

let fails = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };

// ---- the UWP project ---------------------------------------------------------
const csproj = fs.readFileSync(path.join(APP, 'StewZombies.csproj'), 'utf8');
for (const m of csproj.matchAll(/<(?:Compile|Page|ApplicationDefinition|AppxManifest|Content) Include="([^"*]+)"/g)) {
  check(fs.existsSync(path.join(APP, m[1].replace(/\\/g, '/'))), `project file exists: ${m[1]}`);
}
const manifest = fs.readFileSync(path.join(APP, 'Package.appxmanifest'), 'utf8');
for (const m of manifest.matchAll(/(?:Logo="|Image="|<Logo>)([^"<]+)/g)) check(fs.existsSync(path.join(APP, m[1].replace(/\\/g, '/'))), `manifest image exists: ${m[1]}`);
check(/<Identity Name="[^"]+" Publisher="CN=[^"]+" Version="\d+\.\d+\.\d+\.0"/.test(manifest), 'manifest identity and version are well formed');
check(/<mp:PhoneIdentity /.test(manifest), 'manifest has the PhoneIdentity the packaging tools require');
check(/Name="internetClient"/.test(manifest), 'manifest allows the internet (online play, careers)');
const page = fs.readFileSync(path.join(APP, 'MainPage.xaml.cs'), 'utf8');
check(/autoplay-policy=no-user-gesture-required/.test(page), 'host lets sound start without a click');
check(/SetVirtualHostNameToFolderMapping/.test(page) && /"web"/.test(page), 'host serves the game from the package');
const appCs = fs.readFileSync(path.join(APP, 'App.xaml.cs'), 'utf8');
check(/BackRequested/.test(appCs) && /RequiresPointerMode/.test(appCs), 'B never quits, and no mouse-mode cursor');
const shimSrc = fs.readFileSync(path.join(APP, 'xbox-shim.js'), 'utf8');
try { new Function(shimSrc); check(true, 'xbox-shim.js parses'); } catch (e) { check(false, 'xbox-shim.js parses: ' + e.message); }

// ---- stage the game ----------------------------------------------------------
if (!args.includes('--no-stage')) {
  execFileSync(process.execPath, [path.join(ROOT, 'tools/xbox/stage-web.mjs'), ...(process.env.XBOX_VENDOR ? ['--vendor-from', process.env.XBOX_VENDOR] : [])], { stdio: 'inherit' });
}
check(fs.existsSync(path.join(WEB, 'index.html')), 'game staged into xbox/StewZombies/web');
const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
check(!/cdn\.jsdelivr|unpkg\.com/.test(html), 'staged index.html loads nothing from a CDN');
const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
check(fs.existsSync(path.join(WEB, map.three)), 'import map: three.js is in the package');
check(html.includes('<script src="vendor/peerjs.min.js"></script>') && fs.existsSync(path.join(WEB, 'vendor/peerjs.min.js')), 'PeerJS is in the package');

// every three addon the game imports (and what those import) is staged
const SPEC = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g;
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
let missing = [];
for (const f of walk(path.join(WEB, 'src')).filter((f) => f.endsWith('.js'))) {
  for (const [, s] of fs.readFileSync(f, 'utf8').matchAll(SPEC)) {
    if (s.startsWith('three/addons/') && !fs.existsSync(path.join(WEB, map['three/addons/'], s.slice(13)))) missing.push(s);
  }
}
const addonDir = path.join(WEB, map['three/addons/']);
for (const f of walk(addonDir)) {
  for (const [, s] of fs.readFileSync(f, 'utf8').matchAll(SPEC)) {
    if (s.startsWith('.') && !fs.existsSync(path.resolve(path.dirname(f), s))) missing.push(path.relative(addonDir, f) + ' -> ' + s);
  }
}
check(missing.length === 0, 'every three.js addon import resolves in the package' + (missing.length ? ': ' + missing.join(', ') : ''));
check(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('cdn.jsdelivr.net/npm/three@'), 'the website\'s own index.html is untouched');

// ---- load it in a browser with the internet cut off ------------------------
let chromium = null;
if (!args.includes('--no-browser')) { try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { console.log('skip browser load (no playwright)'); } }
if (chromium) {
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.wav': 'audio/wav' };
  const server = http.createServer((req, res) => {
    const p = path.join(WEB, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(WEB) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], outside = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  await pg.route('**/*', (route) => {
    const u = route.request().url();
    if (u.startsWith(base)) return route.continue();
    outside.push(u); return route.abort();          // no internet, like a console offline
  });
  // on-screen keyboard, on a light test page (run before the game loads: its software rendering here would starve this page's frames)
  {
    const kp = await browser.newPage();
    await kp.route(base + '__kbtest.html', (r) => r.fulfill({ contentType: 'text/html', body:
      '<!doctype html><body style="background:#111"><input id="name" type="text" maxlength="16" placeholder="Username">' +
      '<input id="pin" type="password" inputmode="numeric" maxlength="4" placeholder="PIN"><input id="chk" type="checkbox"><p id="log"></p></body>' }));
    await kp.addInitScript(() => {
      const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0,
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      window.__testPad = pad;
      navigator.getGamepads = () => [pad];
    });
    await kp.addInitScript(shimSrc);
    await kp.goto(base + '__kbtest.html');
    const tap = async (i) => {
      await kp.evaluate((i) => { window.__testPad.buttons[i] = { pressed: true, value: 1 }; }, i);
      await kp.waitForTimeout(80);
      await kp.evaluate((i) => { window.__testPad.buttons[i] = { pressed: false, value: 0 }; }, i);
      await kp.waitForTimeout(80);
    };
    const A = 0, B = 1, X = 2, Y = 3, LB = 4, MENU = 9, UP = 12, DOWN = 13, RIGHT = 15;
    // the game's menus press a text box with a synthetic click (as menunav.js does)
    await kp.evaluate(() => document.getElementById('name').click());
    check(await kp.evaluate(() => window.__xboxKeyboard.isOpen() && !!document.getElementById('xbox-kb')), 'A on a text box opens the on-screen keyboard');
    // (RT only moves the cursor, already at the end, so this press types nothing)
    await kp.evaluate(() => { window.__testPad.buttons[7] = { pressed: true, value: 1 }; });
    await kp.waitForTimeout(80);
    check(await kp.evaluate(() => navigator.getGamepads()[0].buttons[7].pressed === false), 'while it is open the game sees an idle controller');
    await kp.evaluate(() => { window.__testPad.buttons[7] = { pressed: false, value: 0 }; });
    await kp.waitForTimeout(80);
    // type "Q", space, "w" then delete it: row 1 is q..p
    await tap(LB);            // caps on
    await tap(DOWN); await tap(A);    // Q
    await tap(LB);            // caps off
    await tap(Y);             // space
    await tap(RIGHT); await tap(A);   // w
    await tap(A); await tap(X);       // w, then delete it
    check(await kp.evaluate(() => document.getElementById('name').value) === 'Q w', 'typing with A, caps on LB, space on Y and delete on X (got "' + await kp.evaluate(() => document.getElementById('name').value) + '")');
    await tap(MENU);
    check(await kp.evaluate(() => !window.__xboxKeyboard.isOpen() && !document.getElementById('xbox-kb')), 'Menu closes it');
    check(await kp.evaluate(() => document.activeElement.id) === 'name', 'focus goes back to the text box');
    // PIN: digit pad, max length respected, B closes and keeps what was typed
    await kp.evaluate(() => document.getElementById('pin').click());
    check(await kp.evaluate(() => document.querySelectorAll('#xbox-kb .kb-key').length) === 12, 'a PIN box gets the number pad');
    for (let i = 0; i < 6; i++) await tap(A);   // "1" six times, the box holds 4
    check(await kp.evaluate(() => document.getElementById('pin').value) === '1111', 'max length is respected');
    check(await kp.evaluate(() => document.querySelector('#xbox-kb .kb-field').textContent) === '••••', 'PIN is shown as dots');
    await kp.evaluate(() => { window.__testPad.buttons[1] = { pressed: true, value: 1 }; });
    await kp.waitForTimeout(80);
    check(await kp.evaluate(() => !window.__xboxKeyboard.isOpen()), 'B closes it');
    check(await kp.evaluate(() => navigator.getGamepads()[0].buttons[1].pressed === false), 'the B that closed it never reaches the game');
    await kp.evaluate(() => { window.__testPad.buttons[1] = { pressed: false, value: 0 }; });
    await kp.waitForTimeout(80);
    check(await kp.evaluate(() => navigator.getGamepads()[0] === window.__testPad), 'once let go, the game gets the controller back');
    await kp.evaluate(() => document.getElementById('chk').click());
    check(await kp.evaluate(() => !window.__xboxKeyboard.isOpen()), 'checkboxes never open the keyboard');
    await kp.close();
  }

  // a fake controller the test can press, installed before the shim
  await pg.addInitScript(() => {
    const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0,
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.__testPad = pad;
    navigator.getGamepads = () => [pad];
  });
  await pg.addInitScript(shimSrc);
  await pg.goto(base + 'index.html?platform=xbox', { waitUntil: 'domcontentloaded', timeout: 120000 });
  let titleUp = false;
  try { await pg.waitForSelector('#title:not([hidden])', { state: 'visible', timeout: 120000 }); titleUp = true; } catch {}
  check(titleUp, 'title screen comes up offline');
  check(await pg.evaluate(() => window.STEW_PLATFORM) === 'xbox', 'Xbox shim ran before the game');
  check(await pg.evaluate(() => getComputedStyle(document.getElementById('sound-hint')).display === 'none'), '"click for sound" hint is hidden on Xbox');
  check(await pg.evaluate(() => !!window.Peer), 'PeerJS loaded from the package');
  // hold View and click both sticks: the performance counter appears
  const setCombo = (on) => pg.evaluate((on) => { for (const i of [8, 10, 11]) window.__testPad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; }, on);
  await setCombo(true); await pg.waitForTimeout(400); await setCombo(false);
  let perfText = '';
  try { await pg.waitForSelector('#xbox-perf', { state: 'visible', timeout: 15000 }); perfText = await pg.textContent('#xbox-perf'); } catch {}
  check(/FPS [\d.]+/.test(perfText) && /JS heap/.test(perfText) && /GPU /.test(perfText), 'View + both sticks shows the performance counter');
  if (perfText) console.log('     ' + perfText.split('\n').join(' | '));
  await setCombo(true); await pg.waitForTimeout(400); await setCombo(false); await pg.waitForTimeout(200);
  check(await pg.evaluate(() => document.getElementById('xbox-perf').style.display === 'none'), 'the same combo hides it again');

  // online: two copies of the packaged game connect through the bundled PeerJS
  // (against a local PeerJS server, since the test box can't reach peerjs.com)
  let PeerServer = null;
  if (process.env.XBOX_PEER_MODULE) { try { ({ PeerServer } = createRequire(import.meta.url)(process.env.XBOX_PEER_MODULE)); } catch (e) { console.log('skip online check: ' + e.message); } }
  else console.log('skip online check (set XBOX_PEER_MODULE to the path of the npm "peer" package)');
  if (PeerServer) {
    let srv = null;
    await new Promise((r) => { PeerServer({ port: 0, host: '127.0.0.1', path: '/' }, (s) => { srv = s; r(); }); setTimeout(r, 5000); });
    const port = srv ? srv.address().port : 0;
    const pg2 = await browser.newPage();
    // the friend only needs the bundled PeerJS (a second full game is too slow on this test box's software GPU)
    await pg2.goto(base + 'assets/ui/tigerfish.png');
    await pg2.addScriptTag({ url: base + 'vendor/peerjs.min.js' });
    await pg2.waitForFunction(() => !!window.Peer, null, { timeout: 30000 });
    const opts = { host: '127.0.0.1', port, path: '/', secure: false, config: { iceServers: [] } };
    const hostP = pg.evaluate((o) => new Promise((res, rej) => {
      const p = new window.Peer('stew-zombies-TEST', o);
      p.on('error', (e) => rej(String(e.type || e)));
      p.on('connection', (c) => c.on('data', (d) => { c.send({ echo: d.hi }); setTimeout(() => res('got ' + d.hi), 200); }));
      p.on('open', () => { window.__hostReady = true; });
    }), opts);
    await pg.waitForFunction(() => window.__hostReady, null, { timeout: 15000 }).catch(() => {});
    const joinRes = await pg2.evaluate((o) => new Promise((res, rej) => {
      const p = new window.Peer(o);
      p.on('error', (e) => rej(String(e.type || e)));
      p.on('open', () => { const c = p.connect('stew-zombies-TEST', { reliable: true }); c.on('open', () => c.send({ hi: 'from friend' })); c.on('data', (d) => res(d.echo)); });
      setTimeout(() => rej('timeout'), 20000);
    }), opts).catch((e) => 'error: ' + e);
    const hostRes = await Promise.race([hostP, new Promise((r) => setTimeout(() => r('timeout'), 5000))]).catch((e) => 'error: ' + e);
    check(joinRes === 'from friend' && hostRes === 'got from friend', `the packaged game hosts and a friend joins over WebRTC (host: ${hostRes}, friend: ${joinRes})`);
    await pg2.close();
    if (srv) { srv.closeAllConnections && srv.closeAllConnections(); srv.close(); }
  }
  const cdn = outside.filter((u) => /jsdelivr|unpkg/.test(u));
  check(cdn.length === 0, 'no CDN requests' + (cdn.length ? ': ' + cdn.join(', ') : ''));
  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  if (outside.length) console.log(`     (blocked ${outside.length} other request(s), e.g. ${[...new Set(outside.map((u) => new URL(u).host))].join(', ')})`);
  await browser.close();
  server.close();
}

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
