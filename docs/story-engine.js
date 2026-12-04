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
  const smooth = (t) => t * t * (3 - 2 * t);
  const sceneCount = scenes.length;
  let current = -1;
  let frame = 0;
  const painted = scenes.map(() => ({ o: -1, y: 0, s: 1 }));

  const setSceneState = (index, opacity, offset, scale) => {
    const scene = scenes[index];
    if (!scene) return;
    const last = painted[index];
    const o = Number(opacity.toFixed(3));
    const y = Number(offset.toFixed(1));
    const s = Number(scale.toFixed(3));
    if (last.o !== o) { scene.style.opacity = o.toFixed(3); last.o = o; }
    if (last.y !== y || last.s !== s) {
      scene.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) scale(${s.toFixed(3)})`;
      last.y = y;
      last.s = s;
    }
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
    hero.dataset.stage = String(index);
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
    if (stageEl) stageEl.style.setProperty('--story-progress', progress.toFixed(3));

    const nearest = Math.round(story);
    setActive(nearest);

    // Each scene rises from below, holds at centre, then exits upward. The
    // incoming and outgoing frames overlap for one beat so the story reads as
    // continuous motion rather than a slideshow of fades.
    scenes.forEach((scene, index) => {
      const distance = index - story;
      const near = clamp(1 - Math.abs(distance) * 0.9, 0, 1);
      const eased = smooth(near);
      setSceneState(index, eased, distance * 54, 0.985 + eased * 0.015);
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

  // Keyboard story control: arrows step through stages, Home/End jump.
  // Bound to the hero itself, so it only responds while focus is inside it.
  hero.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    if (reduced || sceneCount < 2) return;
    const target = event.key === 'ArrowLeft' ? current - 1
      : event.key === 'ArrowRight' ? current + 1
      : event.key === 'Home' ? 0
      : sceneCount - 1;
    const next = clamp(target, 0, sceneCount - 1);
    if (next === current) return;
    event.preventDefault();
    jumpTo(next);
    dots[next]?.focus();
  });

  // Pointer-responsive lighting and depth, limited to devices with a fine
  // pointer. Values are eased in one loop so the glass moves like a material,
  // not like a cursor readout.
  if (finePointer && stageEl && !reduced) {
    const target = { lx: 0, ly: 0, ex: 0, ey: 0, rx: 0, ry: 0 };
    const state = { lx: 0, ly: 0, ex: 0, ey: 0, rx: 0, ry: 0 };
    let pointerFrame = 0;

    const step = () => {
      pointerFrame = 0;
      let moving = false;
      for (const key of Object.keys(state)) {
        const delta = target[key] - state[key];
        state[key] += delta * 0.09;
        if (Math.abs(delta) > 0.05) moving = true;
      }
      stageEl.style.setProperty('--hero-lx', state.lx.toFixed(1) + 'px');
      stageEl.style.setProperty('--hero-ly', state.ly.toFixed(1) + 'px');
      stageEl.style.setProperty('--em-x', state.ex.toFixed(1) + 'px');
      stageEl.style.setProperty('--em-y', state.ey.toFixed(1) + 'px');
      stageEl.style.setProperty('--em-ry', state.ry.toFixed(2) + 'deg');
      stageEl.style.setProperty('--em-rx', state.rx.toFixed(2) + 'deg');
      if (moving) pointerFrame = window.requestAnimationFrame(step);
      else Object.assign(state, target);
    };

    stageEl.addEventListener('pointermove', (event) => {
      const rect = stageEl.getBoundingClientRect();
      const x = clamp((event.clientX - rect.left) / Math.max(rect.width, 1), 0, 1) - 0.5;
      const y = clamp((event.clientY - rect.top) / Math.max(rect.height, 1), 0, 1) - 0.5;
      target.lx = x * 120;
      target.ly = y * 84;
      target.ex = x * 20;
      target.ey = y * 14;
      target.ry = x * 5;
      target.rx = -y * 4;
      if (!pointerFrame) pointerFrame = window.requestAnimationFrame(step);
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

  // One-time entrance choreography. The scroll story takes over afterwards.
  if (stageEl) {
    stageEl.classList.add('is-entering');
    window.setTimeout(() => stageEl.classList.remove('is-entering'), 2300);
  }

  render();
  window.addEventListener('scroll', requestRender, { passive: true });
  window.addEventListener('resize', requestRender, { passive: true });
  window.addEventListener('load', requestRender, { once: true });

  // Keep the story in sync when the browser restores a scroll position.
  if ('scrollRestoration' in history) history.scrollRestoration = 'auto';
}
