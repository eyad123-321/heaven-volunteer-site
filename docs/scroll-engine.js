/**
 * HEAVEN — dependable scroll rhythm.
 * Wheel and touch scrolling stay with the browser compositor, so the story
 * never waits on a WebGL frame. Same-page links keep the cinematic glide.
 */
export function initSmoothScroll() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const link = event.target.closest?.('a[href^="#"]');
    if (!link || link.target === '_blank') return;

    const hash = link.getAttribute('href');
    if (!hash || hash === '#') return;

    let section = null;
    try { section = document.querySelector(hash); } catch (_) { return; }
    if (!section) return;

    event.preventDefault();
    section.scrollIntoView({
      behavior: reduced ? 'auto' : 'smooth',
      block: 'start',
      inline: 'nearest'
    });
    if (window.history?.replaceState) window.history.replaceState(null, '', hash);
  });
}
