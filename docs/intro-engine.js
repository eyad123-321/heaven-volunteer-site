/**
 * HEAVEN — scroll-directed opening scene.
 * The page keeps native scrolling. This only reads progress through the
 * longer, sticky intro and reveals six calm, cinematic states as the user
 * scrolls. The third state is a scroll-driven review of the main idea.
 * Scene dots are optional shortcuts that use normal smooth scrolling.
 */
export function initIntro() {
  const intro = document.getElementById('home');
  if (!intro) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const dots = Array.from(document.querySelectorAll('[data-scene-dot]'));
  const sceneBounds = [0.18, 0.34, 0.55, 0.7, 0.84];
  const sceneStops = [0.05, 0.24, 0.43, 0.61, 0.77, 0.92];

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
    intro.dataset.ideaStep = '4';
    intro.style.setProperty('--filament-scale', '1');
    intro.style.setProperty('--pulse-x', '50%');
    intro.style.setProperty('--idea-fill', '100%');
    setActiveDot(0);
    return;
  }

  let queued = false;
  const travel = () => Math.max(1, intro.offsetHeight - window.innerHeight);
  const sceneFor = (progress) => {
    for (let i = 0; i < sceneBounds.length; i += 1) {
      if (progress < sceneBounds[i]) return i;
    }
    return sceneBounds.length;
  };

  const update = () => {
    queued = false;
    const rect = intro.getBoundingClientRect();
    const progress = clamp(-rect.top / travel(), 0, 1);
    const scene = sceneFor(progress);
    const ideaProgress = scene === 2
      ? clamp((progress - sceneBounds[1]) / (sceneBounds[2] - sceneBounds[1]), 0, 1)
      : (scene > 2 ? 1 : 0);
    const ideaStep = scene === 2 ? Math.ceil(ideaProgress * 4) : (scene > 2 ? 4 : 0);

    intro.style.setProperty('--filament-scale', (0.18 + progress * 0.82).toFixed(3));
    intro.style.setProperty('--filament-tilt', (-5 + progress * 10).toFixed(2) + 'deg');
    intro.style.setProperty('--pulse-x', (10 + progress * 80).toFixed(1) + '%');
    intro.style.setProperty('--intro-x', (12 + progress * 76).toFixed(1) + '%');
    intro.style.setProperty('--intro-y', (38 + Math.sin(progress * Math.PI) * 14).toFixed(1) + '%');
    intro.style.setProperty('--intro-glow', (0.35 + Math.sin(progress * Math.PI) * 0.3).toFixed(2));
    intro.style.setProperty('--idea-fill', (ideaProgress * 100).toFixed(1) + '%');
    intro.dataset.ideaStep = String(ideaStep);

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
      const index = clamp(Number(dot.dataset.sceneDot) || 0, 0, sceneStops.length - 1);
      const top = intro.getBoundingClientRect().top + window.scrollY + travel() * sceneStops[index];
      window.scrollTo({ top, behavior: 'smooth' });
    });
  });

  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue, { passive: true });
  window.addEventListener('load', queue, { once: true });
  update();
}
