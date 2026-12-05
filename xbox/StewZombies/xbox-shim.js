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
})();
