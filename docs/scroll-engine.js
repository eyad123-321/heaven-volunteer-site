/**
 * HEAVEN — cinematic scroll rhythm.
 * Desktop wheel/trackpad input is eased instead of jumping. Touch devices keep
 * native scrolling, while the 3D world still reacts to their scroll position.
 */
export function initSmoothScroll() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return;

  const root = document.documentElement;
  root.classList.add('is-smooth');

  const clamp = (value) => Math.min(Math.max(0, value), Math.max(0, root.scrollHeight - window.innerHeight));
  const interactive = (target) => !!(target && target.closest?.('input, textarea, select, [contenteditable="true"], .no-smooth-scroll'));

  let targetY = window.scrollY;
  let running = false;
  let lastFrame = 0;

  const tick = (now) => {
    if (!lastFrame) lastFrame = now - 16.67;
    const delta = Math.min(50, Math.max(1, now - lastFrame));
    lastFrame = now;
    const current = window.scrollY;
    const diff = targetY - current;
    if (Math.abs(diff) < 0.6) {
      window.scrollTo(0, targetY);
      running = false;
      lastFrame = 0;
      return;
    }
    // Frame-rate independent easing: ~0.115 per 60fps frame.
    const ease = 1 - Math.pow(0.885, delta / 16.67);
    window.scrollTo(0, current + diff * ease);
    requestAnimationFrame(tick);
  };

  const start = () => {
    if (running) return;
    running = true;
    lastFrame = performance.now();
    requestAnimationFrame(tick);
  };

  window.addEventListener('wheel', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented || interactive(event.target)) return;
    event.preventDefault();
    const factor = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? window.innerHeight : 1;
    targetY = clamp(targetY + event.deltaY * factor * 0.92);
    start();
  }, { passive: false });

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[href^="#"]');
    if (!link) return;
    const hash = link.getAttribute('href');
    if (!hash || hash === '#') return;
    const section = document.querySelector(hash);
    if (!section) return;
    event.preventDefault();
    const header = document.getElementById('site-header');
    const offset = header ? header.offsetHeight + 12 : 12;
    targetY = clamp(section.getBoundingClientRect().top + window.scrollY - offset);
    start();
    if (window.history?.replaceState) window.history.replaceState(null, '', hash);
  });

  window.addEventListener('scroll', () => {
    if (!running) targetY = window.scrollY;
  }, { passive: true });

  window.addEventListener('resize', () => { targetY = clamp(targetY); }, { passive: true });
  window.addEventListener('pagehide', () => { running = false; }, { once: true });

  // Keep deep links and browser restores in sync with the eased target.
  if (window.scrollY > 0) targetY = window.scrollY;
}
