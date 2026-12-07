/**
 * HEAVEN — attribute-driven motion (rebuild).
 *
 * Elements opt in with data-motion="split|rise|drift|parallax", plus
 * data-motion-delay (seconds), data-motion-speed (parallax strength),
 * data-motion-direction (up|down|left|right) and data-motion-strength.
 *
 * Progressive enhancement: this module adds .motion-ready to <html> and only
 * then are [data-motion] elements in their pre-reveal states, so a failed
 * import or an old browser leaves the page fully visible and static.
 * Everything is disabled under prefers-reduced-motion.
 */
export function initMotion() {
  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const elements = Array.from(document.querySelectorAll('[data-motion]'));
  if (reduced || !elements.length) return;

  root.classList.add('motion-ready');
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('motion-in');
      io.unobserve(entry.target);
    });
  }, { threshold: 0.2, rootMargin: '0px 0px -40px 0px' });

  /* ---- split: headline line reveals -------------------------------- */
  const splitTargets = elements.filter((el) => el.dataset.motion === 'split');
  const split = (el) => {
    if (el.dataset.splitDone === '1') return;
    const text = el.textContent;
    const words = text.split(/\s+/).filter(Boolean);
    if (!words.length) return;
    el.setAttribute('aria-label', text);
    el.textContent = '';
    words.forEach((word) => {
      const wrap = document.createElement('span');
      wrap.className = 'motion-word';
      const inner = document.createElement('span');
      inner.className = 'motion-word-inner';
      inner.textContent = word;
      wrap.appendChild(inner);
      el.appendChild(wrap);
      el.appendChild(document.createTextNode(' '));
    });
    // Group word spans by their vertical offset -> lines.
    const wraps = Array.from(el.querySelectorAll('.motion-word'));
    let lineIndex = 0;
    let lastTop = null;
    wraps.forEach((wrap) => {
      const top = Math.round(wrap.offsetTop);
      if (lastTop !== null && Math.abs(top - lastTop) > 4) lineIndex += 1;
      lastTop = top;
      wrap.style.setProperty('--line', String(lineIndex));
    });
    el.dataset.splitDone = '1';
  };

  splitTargets.forEach((el) => {
    split(el);
    io.observe(el);
  });
  // Re-split unsplit titles on width change (viewport rotation, late fonts).
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      splitTargets.forEach((el) => {
        if (el.classList.contains('motion-in')) return;
        const label = el.getAttribute('aria-label');
        el.dataset.splitDone = '';
        if (label) el.textContent = label;
        el.removeAttribute('aria-label');
        split(el);
      });
    }, 200);
  }, { passive: true });

  /* ---- rise: simple enter reveals ----------------------------------- */
  elements.forEach((el) => {
    const kind = el.dataset.motion;
    if (kind === 'rise') {
      const delay = clamp(Number(el.dataset.motionDelay) || 0, 0, 0.6);
      el.style.setProperty('--motion-delay', `${delay}s`);
      io.observe(el);
    } else if (kind === 'drift') {
      el.dataset.driftDir = el.dataset.motionDirection || 'up';
      io.observe(el);
    }
  });

  /* ---- drift: direction-aware enter/exit ----------------------------- */
  // One shared scroll-direction read; exits fade toward the travel edge.
  let lastY = window.scrollY;
  let direction = 'down';
  window.addEventListener('scroll', () => {
    const y = window.scrollY;
    if (Math.abs(y - lastY) > 2) direction = y > lastY ? 'down' : 'up';
    lastY = y;
  }, { passive: true });

  const driftIO = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const el = entry.target;
      const dir = el.dataset.driftDir || 'up';
      el.classList.toggle('motion-out', !entry.isIntersecting && (
        (dir === 'up' && direction === 'down') || (dir === 'down' && direction === 'up') || dir === 'xy'
      ));
      if (entry.isIntersecting) el.classList.add('motion-in');
    });
  }, { threshold: 0.15 });
  elements.filter((el) => el.dataset.motion === 'drift').forEach((el) => driftIO.observe(el));

  /* ---- parallax: single shared rAF loop ------------------------------- */
  const parallaxEls = elements.filter((el) => el.dataset.motion === 'parallax')
    .map((el) => ({ el, speed: clamp(Number(el.dataset.motionSpeed) || 0.12, 0.02, 0.5) }));
  if (parallaxEls.length) {
    let ticking = false;
    const render = () => {
      ticking = false;
      const vh = window.innerHeight || 1;
      parallaxEls.forEach(({ el, speed }) => {
        const rect = el.getBoundingClientRect();
        if (rect.bottom < -80 || rect.top > vh + 80) return;
        const centre = rect.top + rect.height / 2 - vh / 2;
        el.style.setProperty('--parallax-y', `${(-centre * speed).toFixed(1)}px`);
      });
    };
    const request = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(render);
    };
    render();
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request, { passive: true });
  }
}
