// Injected by the Xbox app (MainPage.xaml.cs) before the game's own scripts run.
// Keeps the game's code untouched: everything Xbox-specific lives here and in
// the C# host.
(() => {
  window.STEW_PLATFORM = 'xbox';
  // No mouse on Xbox: hide the cursor and the "click for sound" / "mouse
  // capture" hints (the app turns off the autoplay block, so sound just plays).
  const css = '*{cursor:none!important}#lockhint,#sound-hint{display:none!important}' +
    'html,body{user-select:none;-webkit-user-select:none;overscroll-behavior:none}';
  const addStyle = () => {
    if (document.getElementById('xbox-shim')) return;
    const s = document.createElement('style');
    s.id = 'xbox-shim'; s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addStyle); else addStyle();
  window.addEventListener('contextmenu', (e) => e.preventDefault(), true);
  // Links that would open a new window (credits, socials) go nowhere on console.
  window.open = () => null;

  // ---- On-screen keyboard -----------------------------------------------------
  // There's no keyboard on a console, so pressing A on a text box (username,
  // PIN, room code, developer code) opens a controller keyboard. While it's up,
  // the game sees an idle controller, so A and B don't also press menu buttons.
  //   D-pad / left stick: move    A: type the key    X: delete    Y: space
  //   LB: caps    LT / RT: move the cursor    B: close    Menu: done
  const realPads = navigator.getGamepads ? navigator.getGamepads.bind(navigator) : () => [];
  let kb = null;              // the open keyboard, or null
  let maskUntilIdle = false;  // after closing, keep hiding the pad until every button is let go
  const idlePad = (g) => g && ({
    id: g.id, index: g.index, connected: g.connected, mapping: g.mapping, timestamp: g.timestamp,
    axes: g.axes.map(() => 0), buttons: g.buttons.map(() => ({ pressed: false, touched: false, value: 0 })),
    vibrationActuator: g.vibrationActuator,
  });
  navigator.getGamepads = () => {
    const list = realPads();
    if (!kb && !maskUntilIdle) return list;
    return Array.from(list, idlePad);
  };

  const TEXT_TYPES = new Set(['text', 'password', 'search', 'email', 'number', 'tel', '']);
  const isTextBox = (el) => el && el.tagName === 'INPUT' && TEXT_TYPES.has((el.getAttribute('type') || '').toLowerCase()) && !el.disabled && !el.readOnly;
  const isNumeric = (el) => el.inputMode === 'numeric' || el.type === 'number' || el.type === 'tel';

  const LETTERS = [
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
    ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', '-'],
    ['z', 'x', 'c', 'v', 'b', 'n', 'm', '_', '.', '@'],
    ['⇧ Caps', 'Space', '⌫', 'Done'],
  ];
  const DIGITS = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['⌫', '0', 'Done']];

  const kbCss = '#xbox-kb{position:fixed;left:50%;bottom:6%;transform:translateX(-50%);z-index:99998;' +
    'background:rgba(10,8,6,.96);border:1px solid rgba(217,180,90,.55);border-radius:6px;padding:14px 16px 12px;' +
    'box-shadow:0 10px 40px rgba(0,0,0,.7),0 0 30px rgba(180,70,20,.25);font:600 20px/1 sans-serif;color:#f2e6c9;min-width:520px}' +
    '#xbox-kb .kb-label{font-size:14px;letter-spacing:.08em;text-transform:uppercase;color:#d9b45a;margin-bottom:8px}' +
    '#xbox-kb .kb-field{background:#000;border:1px solid #555;border-radius:4px;padding:10px 12px;margin-bottom:12px;min-height:24px;white-space:pre;font-family:monospace;font-size:22px}' +
    '#xbox-kb .kb-caret{display:inline-block;width:2px;height:1em;background:#d9b45a;vertical-align:-3px;animation:kbBlink 1s steps(1) infinite}' +
    '@keyframes kbBlink{50%{opacity:0}}' +
    '#xbox-kb .kb-row{display:flex;gap:6px;margin-top:6px;justify-content:center}' +
    '#xbox-kb .kb-key{flex:1 1 0;min-width:44px;padding:12px 6px;text-align:center;background:#221c16;border:2px solid #3a3028;border-radius:4px}' +
    '#xbox-kb .kb-key.on{background:#5a4320;border-color:#f2c86a;color:#fff}' +
    '#xbox-kb .kb-key.wide{flex:2 1 0}' +
    '#xbox-kb .kb-help{margin-top:10px;font-size:13px;color:#a99;text-align:center}';

  const draw = () => {
    const { el, rows, r, c, caps, value, caret } = kb;
    const shown = el.type === 'password' ? '•'.repeat(value.length) : value;
    kb.root.querySelector('.kb-field').innerHTML = '';
    const f = kb.root.querySelector('.kb-field');
    f.append(document.createTextNode(shown.slice(0, caret)));
    const car = document.createElement('span'); car.className = 'kb-caret'; f.append(car);
    f.append(document.createTextNode(shown.slice(caret)));
    kb.root.querySelectorAll('.kb-key').forEach((k) => {
      const kr = +k.dataset.r, kc = +k.dataset.c;
      k.classList.toggle('on', kr === r && kc === c);
      const label = rows[kr][kc];
      if (label.length === 1) k.textContent = caps ? label.toUpperCase() : label;
      if (label === '⇧ Caps') k.classList.toggle('on', (kr === r && kc === c) || caps);
    });
  };

  const labelFor = (el) => el.getAttribute('aria-label') || el.placeholder ||
    (el.closest('label') && el.closest('label').textContent.trim()) || 'Type';

  const openKb = (el) => {
    if (kb) return;
    const rows = isNumeric(el) ? DIGITS : LETTERS;
    if (!document.getElementById('xbox-kb-style')) {
      const s = document.createElement('style'); s.id = 'xbox-kb-style'; s.textContent = kbCss; document.head.appendChild(s);
    }
    const root = document.createElement('div');
    root.id = 'xbox-kb';
    root.innerHTML = '<div class="kb-label"></div><div class="kb-field"></div>' +
      rows.map((row, r) => '<div class="kb-row">' + row.map((k, c) =>
        `<div class="kb-key${k.length > 1 ? ' wide' : ''}" data-r="${r}" data-c="${c}">${k}</div>`).join('') + '</div>').join('') +
      '<div class="kb-help">A type · X delete · Y space · LB caps · B close · ☰ done</div>';
    root.querySelector('.kb-label').textContent = labelFor(el);
    if (rows === DIGITS) root.style.minWidth = '300px';
    document.body.appendChild(root);
    kb = { el, rows, root, r: 0, c: 0, caps: false, value: el.value || '', caret: (el.value || '').length,
      prev: [], dir: null, hold: 0, opened: performance.now() };
    // the A press that opened us is still held: ignore it until released
    kb.prev = (realPads()[0] || { buttons: [] }).buttons.map((b) => b && b.pressed);
    draw();
  };

  const commit = (fire) => {
    const el = kb.el;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, kb.value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    if (fire) el.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const closeKb = () => {
    if (!kb) return;
    commit(true);
    const el = kb.el;
    kb.root.remove();
    kb = null;
    maskUntilIdle = true;
    el.focus({ preventScroll: true });
  };

  const typeKey = (label) => {
    const max = kb.el.maxLength > 0 ? kb.el.maxLength : 64;
    if (label === 'Done') return closeKb();
    if (label === '⌫') {
      if (kb.caret > 0) { kb.value = kb.value.slice(0, kb.caret - 1) + kb.value.slice(kb.caret); kb.caret--; }
    } else if (label === '⇧ Caps') {
      kb.caps = !kb.caps;
    } else {
      const ch = label === 'Space' ? ' ' : (kb.caps ? label.toUpperCase() : label);
      if (kb.value.length < max) { kb.value = kb.value.slice(0, kb.caret) + ch + kb.value.slice(kb.caret); kb.caret++; }
    }
    commit(false);
    draw();
  };

  const moveSel = (dr, dc) => {
    const { rows } = kb;
    if (dr) {
      const from = rows[kb.r];
      const x = (kb.c + 0.5) / from.length;   // keep roughly the same column across rows of different widths
      kb.r = (kb.r + dr + rows.length) % rows.length;
      kb.c = Math.min(rows[kb.r].length - 1, Math.floor(x * rows[kb.r].length));
    } else {
      kb.c = (kb.c + dc + rows[kb.r].length) % rows[kb.r].length;
    }
    draw();
  };

  const kbFrame = (dt) => {
    const list = realPads();
    let g = null;
    for (const p of list) if (p && p.connected) { if (!g) g = p; if (p.buttons.some((b) => b.pressed)) { g = p; break; } }
    if (maskUntilIdle && (!g || !g.buttons.some((b) => b && b.pressed))) maskUntilIdle = false;
    if (!kb || !g) return;
    const down = g.buttons.map((b) => !!(b && (b.pressed || b.value > 0.5)));
    const pressed = (i) => down[i] && !kb.prev[i];
    let d = null;
    const ax = g.axes[0] || 0, ay = g.axes[1] || 0;
    if (down[12]) d = 'u'; else if (down[13]) d = 'd'; else if (down[14]) d = 'l'; else if (down[15]) d = 'r';
    else if (Math.hypot(ax, ay) > 0.55) d = Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'r' : 'l') : (ay > 0 ? 'd' : 'u');
    let fire = false;
    if (d !== kb.dir) { kb.dir = d; kb.hold = 0; fire = !!d; }
    else if (d) { kb.hold += dt; if (kb.hold >= 0.38) { kb.hold -= 0.09; fire = true; } }
    if (fire) moveSel(d === 'u' ? -1 : d === 'd' ? 1 : 0, d === 'l' ? -1 : d === 'r' ? 1 : 0);
    if (pressed(0)) typeKey(kb.rows[kb.r][kb.c]);
    if (!kb) return;
    if (pressed(2)) typeKey('⌫');
    if (pressed(3) && kb.rows === LETTERS) typeKey('Space');
    if (pressed(4) && kb.rows === LETTERS) { kb.caps = !kb.caps; draw(); }
    if (pressed(6) && kb.caret > 0) { kb.caret--; draw(); }
    if (pressed(7) && kb.caret < kb.value.length) { kb.caret++; draw(); }
    if (pressed(1) || pressed(9)) return closeKb();
    kb.prev = down;
  };
  let kbLast = 0;
  const kbTick = (t) => { const dt = kbLast ? Math.min(0.1, (t - kbLast) / 1000) : 0; kbLast = t; try { kbFrame(dt); } catch (e) { /* never break the game */ } requestAnimationFrame(kbTick); };
  requestAnimationFrame(kbTick);

  // The game's controller menus "press" a text box with a synthetic click: open
  // the keyboard then. (A real mouse click or a USB keyboard still works normally.)
  document.addEventListener('click', (e) => {
    if (!e.isTrusted && isTextBox(e.target)) { e.target.focus({ preventScroll: true }); openKb(e.target); }
  }, true);
  window.__xboxKeyboard = { open: openKb, isOpen: () => !!kb };

  // ---- Performance counter: hold View and click both sticks (LS + RS) -------
  // Shows fps, the slowest frame, JS memory, the canvas size and the GPU, for
  // testing on console. Independent of Settings > Show FPS.
  let perfOn = false, perfEl = null, frames = [], last = 0, comboWas = false, gpu = '';
  const gpuName = () => {
    if (gpu) return gpu;
    // a throwaway context, so the game's own canvas is never touched
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '?';
    const lose = gl && gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return gpu;
  };
  const drawPerf = () => {
    if (!perfEl) {
      perfEl = document.createElement('div');
      perfEl.id = 'xbox-perf';
      perfEl.style.cssText = 'position:fixed;left:4%;top:4%;z-index:99999;pointer-events:none;' +
        'font:600 15px/1.35 monospace;color:#9f9;background:rgba(0,0,0,.72);padding:8px 12px;border-radius:4px;white-space:pre';
      document.body.appendChild(perfEl);
    }
    const n = frames.length;
    const avg = n ? frames.reduce((a, b) => a + b, 0) / n : 0;
    const worst = n ? Math.max(...frames) : 0;
    const sorted = frames.slice().sort((a, b) => b - a);
    const low1 = n ? sorted[Math.max(0, Math.floor(n * 0.01) - 1)] : 0;
    const mem = performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(0) + ' / ' + (performance.memory.jsHeapSizeLimit / 1048576).toFixed(0) + ' MB' : 'n/a';
    const c = document.getElementById('game');
    perfEl.textContent =
      'FPS ' + (avg ? (1000 / avg).toFixed(1) : '-') + '   1% low ' + (low1 ? (1000 / low1).toFixed(0) : '-') + '   worst ' + worst.toFixed(1) + ' ms\n' +
      'JS heap ' + mem + '\n' +
      'canvas ' + (c ? c.width + 'x' + c.height : '-') + '  dpr ' + devicePixelRatio + '\n' +
      'GPU ' + gpuName();
  };
  let lastDraw = 0;
  const tick = (t) => {
    if (last) { frames.push(t - last); if (frames.length > 300) frames.shift(); }
    last = t;
    const pads = realPads();
    let combo = false;
    for (const g of pads) {
      if (g && g.connected && g.buttons[8] && g.buttons[8].pressed && g.buttons[10] && g.buttons[10].pressed && g.buttons[11] && g.buttons[11].pressed) combo = true;
    }
    if (combo && !comboWas) {
      perfOn = !perfOn;
      if (perfEl) perfEl.style.display = perfOn ? '' : 'none';
    }
    comboWas = combo;
    if (perfOn && document.body && t - lastDraw > 500) { lastDraw = t; drawPerf(); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  window.__xboxPerf = { toggle: () => { perfOn = !perfOn; if (perfEl) perfEl.style.display = perfOn ? '' : 'none'; return perfOn; } };
})();
