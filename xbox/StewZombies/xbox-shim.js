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
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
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
