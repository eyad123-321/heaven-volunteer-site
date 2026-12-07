/**
 * HEAVEN — the ambient constellation.
 *
 * One fixed 2D canvas draws a slow field of warm stars behind the deep-ink
 * rooms. Paper rooms cover it with opaque paper, so the canvas is only ever
 * visible where it belongs. There are no meteors, no pointer trails and no
 * click effects: the field simply breathes.
 *
 * Budget: ~130 stars, DPR capped at 1.5, 30 fps on low-power devices, work
 * stops entirely when no dark room is on screen or the tab is hidden, and
 * reduced-motion visitors get one static frame.
 */
export function initBackground() {
  const canvas = document.getElementById('ambient-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const lowPower = coarse || (navigator.hardwareConcurrency || 8) <= 4;

  const dprCap = lowPower ? 1 : 1.5;
  const starCount = lowPower ? 70 : 130;
  const frameInterval = lowPower ? 1000 / 30 : 1000 / 60;
  const darkRooms = Array.from(document.querySelectorAll('[data-bg="dark"]'));

  if (!darkRooms.length) return;

  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const palette = [
    [245, 240, 230],
    [228, 197, 141],
    [200, 168, 107],
    [196, 214, 228]
  ];

  let width = 0;
  let height = 0;
  let dpr = 1;
  let raf = 0;
  let lastFrame = 0;
  let firstFrame = true;
  let visible = true;
  let reduced = motionQuery.matches;

  const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, active: false };

  const stars = Array.from({ length: starCount }, (_, index) => {
    const depth = 0.25 + Math.random() * 0.75;
    return {
      x: Math.random(),
      y: Math.random(),
      radius: (0.5 + Math.random() * 1.25) * (0.72 + depth * 0.6),
      depth,
      phase: Math.random() * Math.PI * 2,
      twinkle: 0.0006 + Math.random() * 0.0018,
      drift: 0.00002 + Math.random() * 0.00007,
      colour: palette[index % palette.length],
      bright: index % 9 === 0,
      sx: 0,
      sy: 0
    };
  });

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (firstFrame || reduced) draw(performance.now());
  }

  function draw(time) {
    ctx.clearRect(0, 0, width, height);

    const offsetX = pointer.active ? (pointer.x - 0.5) * 14 : 0;
    const offsetY = pointer.active ? (pointer.y - 0.5) * 10 : 0;
    const scrollShift = (window.scrollY || 0) * 0.035;

    for (const star of stars) {
      const driftX = Math.sin(time * star.drift + star.phase) * 7;
      const driftY = Math.cos(time * star.drift * 0.8 + star.phase) * 5 - scrollShift * star.depth;
      let x = star.x * width + driftX + offsetX * star.depth;
      let y = (star.y * height + driftY + offsetY * star.depth) % height;
      if (y < 0) y += height;
      x = ((x % width) + width) % width;

      star.sx = x;
      star.sy = y;

      const twinkle = reduced ? 0.8 : 0.55 + 0.45 * Math.sin(time * star.twinkle + star.phase);
      const alpha = (0.18 + twinkle * 0.5) * (0.55 + star.depth * 0.5);
      const [r, g, b] = star.colour;

      ctx.globalAlpha = Math.min(alpha * 0.3, 0.4);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath();
      ctx.arc(x, y, star.radius * 3.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = Math.min(alpha, 0.92);
      ctx.beginPath();
      ctx.arc(x, y, star.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // A few hairline connections between the brightest stars — the idea of
    // connected minds, drawn only where two points are already close.
    ctx.globalAlpha = 1;
    ctx.lineWidth = 0.6;
    const bright = stars.filter((star) => star.bright);
    let links = 0;
    for (let i = 0; i < bright.length && links < 26; i += 1) {
      for (let j = i + 1; j < bright.length && links < 26; j += 1) {
        const a = bright[i];
        const b = bright[j];
        const distance = Math.hypot(a.sx - b.sx, a.sy - b.sy);
        if (distance > 150) continue;
        const alpha = (1 - distance / 150) * 0.14;
        ctx.strokeStyle = `rgba(200,168,107,${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
        links += 1;
      }
    }

    ctx.globalAlpha = 1;
    if (firstFrame) {
      firstFrame = false;
      canvas.classList.add('is-ready');
    }
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function clear() {
    ctx.clearRect(0, 0, width, height);
  }

  function loop(now) {
    raf = 0;
    if (document.hidden || !visible) return;

    if (now - lastFrame >= frameInterval) {
      lastFrame = now;
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;
      draw(now);
    }
    raf = requestAnimationFrame(loop);
  }

  function start() {
    if (reduced || !visible || document.hidden) return;
    if (!raf) raf = requestAnimationFrame(loop);
  }

  function applyMotionPreference() {
    reduced = motionQuery.matches;
    if (reduced) {
      stop();
      draw(performance.now());
    } else {
      start();
    }
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (visible) {
        if (reduced) draw(performance.now());
        else start();
      } else {
        stop();
        clear();
      }
    }, { rootMargin: '140px 0px' });
    darkRooms.forEach((room) => observer.observe(room));
  }

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('scroll', () => {
    if (reduced && visible) draw(performance.now());
  }, { passive: true });

  if (!reduced && !coarse) {
    window.addEventListener('pointermove', (event) => {
      if (!visible) return;
      pointer.tx = clamp(event.clientX / Math.max(width, 1), 0, 1);
      pointer.ty = clamp(event.clientY / Math.max(height, 1), 0, 1);
      pointer.active = true;
    }, { passive: true });
    window.addEventListener('pointerout', (event) => {
      if (!event.relatedTarget) pointer.active = false;
    }, { passive: true });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else {
      resize();
      start();
    }
  });

  window.addEventListener('pagehide', stop, { once: true });

  if (typeof motionQuery.addEventListener === 'function') {
    motionQuery.addEventListener('change', applyMotionPreference);
  }

  resize();
  draw(performance.now());
  start();
}
