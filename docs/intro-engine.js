/**
 * HEAVEN — scroll-directed opening scene.
 * The page keeps native scrolling. This only reads progress through the
 * sticky intro and swaps four calm, cinematic states as the user scrolls.
 * Scene dots are optional shortcuts that use normal smooth scrolling.
 */
export function initIntro() {
  const intro = document.getElementById('home');
  if (!intro) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const dots = Array.from(document.querySelectorAll('[data-scene-dot]'));
  const sceneStops = [0.02, 0.4, 0.65, 0.92];

  const setActiveDot = (scene) => {
    dots.forEach((dot) => {
      const active = Number(dot.dataset.sceneDot) === scene;
      dot.classList.toggle('is-active', active);
      if (active) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
  };

  if (reduced) {
    intro.dataset.scene = '0';
    intro.style.setProperty('--filament-scale', '1');
    intro.style.setProperty('--pulse-x', '50%');
    setActiveDot(0);
    return;
  }

  let queued = false;
  const travel = () => Math.max(1, intro.offsetHeight - window.innerHeight);

  const update = () => {
    queued = false;
    const rect = intro.getBoundingClientRect();
    const progress = clamp(-rect.top / travel(), 0, 1);

    intro.style.setProperty('--filament-scale', (0.18 + progress * 0.82).toFixed(3));
    intro.style.setProperty('--pulse-x', (10 + progress * 80).toFixed(1) + '%');

    const scene = progress < 0.27 ? 0 : progress < 0.53 ? 1 : progress < 0.78 ? 2 : 3;
    if (intro.dataset.scene !== String(scene)) intro.dataset.scene = String(scene);
    setActiveDot(scene);
  };

  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };

  dots.forEach((dot) => {
    dot.addEventListener('click', () => {
      const index = clamp(Number(dot.dataset.sceneDot) || 0, 0, 3);
      const top = intro.getBoundingClientRect().top + window.scrollY + travel() * sceneStops[index];
      window.scrollTo({ top, behavior: 'smooth' });
    });
  });

  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue, { passive: true });
  window.addEventListener('load', queue, { once: true });
  update();
}
