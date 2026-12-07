/**
 * HEAVEN — hero constellation motion.
 *
 * A restrained pointer parallax for the hand-built "connected minds" emblem:
 * the star field and rings move by at most 14 px, the warm glow follows the
 * pointer, and nothing moves on touch, reduced motion, or an off-screen hero.
 * No WebGL, no camera, no renderer.
 */
export function initHero3d() {
  const art = document.getElementById('hero-3d');
  const constellation = document.getElementById('hero-constellation');
  if (!art || !constellation || art.dataset.ready === '1') return;
  art.dataset.ready = '1';

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (reduced || !finePointer) return;

  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  let raf = 0;
  let visible = true;
  let targetX = 0;
  let targetY = 0;
  let currentX = 0;
  let currentY = 0;

  const step = () => {
    raf = 0;
    currentX += (targetX - currentX) * 0.14;
    currentY += (targetY - currentY) * 0.14;
    art.style.setProperty('--px', currentX.toFixed(2));
    art.style.setProperty('--py', currentY.toFixed(2));
    if (Math.abs(targetX - currentX) + Math.abs(targetY - currentY) > 0.05) {
      raf = requestAnimationFrame(step);
    }
  };

  const onMove = (event) => {
    if (!visible) return;
    const rect = art.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const relativeX = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    const relativeY = clamp((event.clientY - rect.top) / rect.height, 0, 1);
    targetX = (relativeX - 0.5) * 28;
    targetY = (relativeY - 0.5) * 22;
    art.style.setProperty('--gx', `${(relativeX * 100).toFixed(1)}%`);
    art.style.setProperty('--gy', `${(relativeY * 100).toFixed(1)}%`);
    if (!raf) raf = requestAnimationFrame(step);
  };

  const reset = () => {
    targetX = 0;
    targetY = 0;
    if (!raf) raf = requestAnimationFrame(step);
  };

  window.addEventListener('pointermove', onMove, { passive: true });
  art.addEventListener('pointerleave', reset, { passive: true });

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (!visible) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        currentX = 0;
        currentY = 0;
        targetX = 0;
        targetY = 0;
        art.style.setProperty('--px', '0');
        art.style.setProperty('--py', '0');
      }
    }, { threshold: 0.01 });
    observer.observe(art);
  }

  window.addEventListener('pagehide', () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }, { once: true });
}
