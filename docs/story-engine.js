/**
 * HEAVEN — the five-stage opening story.
 *
 * The hero is a tall, native-scroll section with a sticky stage. A single
 * progress value drives every scene, so scrolling forward and backward always
 * tells the same story in the same order. Nothing here traps the scroll wheel
 * or the keyboard: section links, dots and the skip link all use normal
 * scrolling.
 */
export function initIntro() {
  const hero = document.getElementById('home');
  if (!hero) return;

  const stageEl = document.getElementById('hero-stage');
  const scenes = Array.from(hero.querySelectorAll('.hero-scene'));
  const dots = Array.from(hero.querySelectorAll('[data-scene-dot]'));
  const progressBar = document.getElementById('hero-progress-bar');
  const stageIndex = document.getElementById('hero-stage-index');
  const stageName = document.getElementById('hero-stage-name');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;

  if (!scenes.length) return;

  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const sceneCount = scenes.length;
  let current = -1;
  let frame = 0;

  const setSceneState = (index, opacity, offset) => {
    const scene = scenes[index];
    if (!scene) return;
    scene.style.opacity = opacity.toFixed(3);
    scene.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    const active = index === current;
    scene.classList.toggle('is-active', active);
    if (!reduced) {
      scene.setAttribute('aria-hidden', String(!active));
      if ('inert' in scene) scene.inert = !active;
    } else {
      scene.removeAttribute('aria-hidden');
      if ('inert' in scene) scene.inert = false;
    }
  };

  const setActive = (index) => {
    if (index === current) return;
    current = index;
    dots.forEach((dot) => {
      const on = Number(dot.dataset.sceneDot) === index;
      dot.classList.toggle('is-active', on);
      if (on) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
    if (stageIndex) stageIndex.textContent = String(index + 1).padStart(2, '0');
    if (stageName) stageName.textContent = scenes[index]?.dataset.stageLabel || '';
  };

  const render = () => {
    frame = 0;
    const vh = window.innerHeight || 1;
    const total = Math.max(1, hero.offsetHeight - vh);
    const passed = clamp(-hero.getBoundingClientRect().top, 0, total);
    const progress = passed / total;
    const story = progress * (sceneCount - 1);

    if (progressBar) progressBar.style.width = `${(progress * 100).toFixed(2)}%`;

    const nearest = Math.round(story);
    setActive(nearest);

    scenes.forEach((scene, index) => {
      const distance = story - index;
      const opacity = clamp(1 - Math.abs(distance) * 0.92, 0, 1);
      const offset = distance * 48;
      setSceneState(index, opacity, offset);
    });
  };

  const requestRender = () => {
    if (frame) return;
    frame = window.requestAnimationFrame(render);
  };

  // Jump to a stage without hijacking the scroll behaviour.
  const jumpTo = (index) => {
    const vh = window.innerHeight || 1;
    const total = Math.max(1, hero.offsetHeight - vh);
    const target = hero.offsetTop + (index / (sceneCount - 1)) * total;
    window.scrollTo({ top: target, behavior: reduced ? 'auto' : 'smooth' });
  };

  dots.forEach((dot) => {
    dot.addEventListener('click', () => jumpTo(Number(dot.dataset.sceneDot) || 0));
  });

  // Pointer-responsive lighting, limited to devices with a fine pointer.
  if (finePointer && stageEl && !reduced) {
    stageEl.addEventListener('pointermove', (event) => {
      const rect = stageEl.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * 100;
      const y = ((event.clientY - rect.top) / rect.height) * 100;
      stageEl.style.setProperty('--hero-x', `${clamp(x, 0, 100)}%`);
      stageEl.style.setProperty('--hero-y', `${clamp(y, 0, 100)}%`);
    }, { passive: true });
  }

  // Reduced motion: CSS lays every scene out in normal flow. Keep the first
  // scene readable and leave all controls usable.
  if (reduced) {
    scenes.forEach((scene) => {
      scene.classList.remove('is-active');
      scene.removeAttribute('aria-hidden');
      if ('inert' in scene) scene.inert = false;
      scene.style.removeProperty('opacity');
      scene.style.removeProperty('transform');
    });
    if (progressBar) progressBar.style.width = '100%';
    if (stageIndex) stageIndex.textContent = '01';
    if (stageName) stageName.textContent = scenes[0]?.dataset.stageLabel || '';
    return;
  }

  render();
  window.addEventListener('scroll', requestRender, { passive: true });
  window.addEventListener('resize', requestRender, { passive: true });
  window.addEventListener('load', requestRender, { once: true });

  // Keep the story in sync when the browser restores a scroll position.
  if ('scrollRestoration' in history) history.scrollRestoration = 'auto';
}
