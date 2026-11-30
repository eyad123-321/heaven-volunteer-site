/**
 * HEAVEN — scroll-directed opening scene.
 * The page keeps native scrolling. This only reads progress through the
 * sticky intro and swaps four calm, cinematic states as the user scrolls.
 */
export function initIntro() {
  const intro = document.getElementById('home');
  if (!intro) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  if (reduced) {
    intro.dataset.scene = '0';
    intro.style.setProperty('--filament-scale', '1');
    intro.style.setProperty('--pulse-x', '50%');
    return;
  }

  let queued = false;

  const update = () => {
    queued = false;
    const rect = intro.getBoundingClientRect();
    const travel = Math.max(1, intro.offsetHeight - window.innerHeight);
    const progress = clamp(-rect.top / travel, 0, 1);

    intro.style.setProperty('--filament-scale', (0.18 + progress * 0.82).toFixed(3));
    intro.style.setProperty('--pulse-x', (10 + progress * 80).toFixed(1) + '%');

    const scene = progress < 0.27 ? 0 : progress < 0.53 ? 1 : progress < 0.78 ? 2 : 3;
    if (intro.dataset.scene !== String(scene)) intro.dataset.scene = String(scene);
  };

  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };

  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue, { passive: true });
  window.addEventListener('load', queue, { once: true });
  update();
}
