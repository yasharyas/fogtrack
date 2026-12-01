/** Page-level kiosk hardening shared by game and board. Chrome flags and OS policy do the rest. */
export function hardenKiosk() {
  for (const ev of ['contextmenu', 'dragstart', 'selectstart']) document.addEventListener(ev, (e) => e.preventDefault());
  document.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); }); // middle-click autoscroll
  addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  history.pushState(null, '', location.href);
  addEventListener('popstate', () => history.pushState(null, '', location.href));
  // preventDefault only: other handlers (board Ctrl+Shift+O) still run
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^F\d{1,2}$/.test(e.key)) e.preventDefault();
  });
}
