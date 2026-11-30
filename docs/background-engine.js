/**
 * HEAVEN — living background.
 *
 * A cheap 2D canvas layer that sits behind every section. It reacts to the
 * pointer, taps and native scroll without intercepting either. No WebGL, no
 * CDN and no floating models over the content.
 */
export function initBackground() {
  const canvas = document.getElementById('ambient-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const lowPower = coarse || (navigator.hardwareConcurrency || 8) <= 4;
  const dprCap = lowPower ? 1 : 1.25;
  const particleCount = lowPower ? 18 : 34;
  const linkDistance = lowPower ? 120 : 160;
  const frameInterval = lowPower ? 1000 / 30 : 1000 / 45;
  const darkSections = Array.from(document.querySelectorAll('[data-bg="dark"]'));

  let width = 0;
  let height = 0;
  let dpr = 1;
  let theme = 'light';
  let scrollY = window.scrollY || 0;
  let raf = 0;
  let lastFrame = 0;
  let lastSpark = 0;

  const pointer = { x: -9999, y: -9999, active: false };
  const ripples = [];
  const sparks = [];

  const particles = Array.from({ length: particleCount }, (_, i) => ({
    x: (i * 0.618034 + Math.random() * 0.18) % 1,
    y: (i * 0.381966 + Math.random() * 0.22) % 1,
    r: 0.8 + Math.random() * 1.5,
    depth: 0.35 + Math.random() * 0.9,
    speed: 0.00008 + Math.random() * 0.00012,
    phase: Math.random() * Math.PI * 2,
    drift: 6 + Math.random() * 16,
    gold: i % 6 === 0,
  }));

  function makeGlow(rgb) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 256;
    const g = sprite.getContext('2d');
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, `rgba(${rgb},0.72)`);
    grad.addColorStop(0.38, `rgba(${rgb},0.22)`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    return sprite;
  }

  const blueGlow = makeGlow('79,179,238');
  const goldGlow = makeGlow('232,182,92');

  function drawGlow(sprite, x, y, size, alpha) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
    ctx.globalAlpha = 1;
  }

  function updateTheme() {
    const focus = height * 0.5;
    let isDark = false;
    for (const el of darkSections) {
      const rect = el.getBoundingClientRect();
      if (rect.top <= focus && rect.bottom >= focus) {
        isDark = true;
        break;
      }
    }
    const next = isDark ? 'dark' : 'light';
    if (next !== theme) {
      theme = next;
      canvas.dataset.theme = theme;
    }
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    canvas.classList.add('is-ready');
    updateTheme();
    if (reduced) draw(0);
  }

  function spawnSpark(x, y) {
    if (sparks.length > (lowPower ? 12 : 26)) sparks.shift();
    sparks.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -0.12 - Math.random() * 0.22,
      start: performance.now(),
      life: 900 + Math.random() * 700,
      gold: Math.random() > 0.65,
    });
  }

  function draw(time) {
    ctx.clearRect(0, 0, width, height);

    const dark = theme === 'dark';
    const lineRGB = dark ? '255,255,255' : '7,26,50';
    const dotRGB = dark ? '255,255,255' : '36,121,201';
    const goldRGB = dark ? '232,182,92' : '198,136,42';
    const scrollShift = (scrollY * 0.035) % height;

    const glowAlpha = dark ? 0.42 : 0.22;
    const glowSize = Math.max(width, height) * (lowPower ? 0.72 : 0.62);
    drawGlow(blueGlow, width * (0.2 + Math.sin(time * 0.00007) * 0.04) + (pointer.active ? (pointer.x - width / 2) * 0.06 : 0), height * (0.22 + Math.cos(time * 0.00006) * 0.05), glowSize, glowAlpha);
    drawGlow(goldGlow, width * (0.78 + Math.cos(time * 0.00005) * 0.04), height * (0.74 + Math.sin(time * 0.00008) * 0.05), glowSize * 0.78, glowAlpha * 0.7);

    for (const p of particles) {
      let x = p.x * width + Math.sin(time * p.speed + p.phase) * p.drift;
      let y = (p.y * height + Math.cos(time * p.speed * 0.8 + p.phase) * p.drift + scrollShift * p.depth) % height;
      if (y < 0) y += height;

      let pullX = 0;
      let pullY = 0;
      if (pointer.active) {
        const dx = pointer.x - x;
        const dy = pointer.y - y;
        const dist = Math.hypot(dx, dy);
        if (dist < 220) {
          const pull = (1 - dist / 220) * 26 * p.depth;
          pullX = (dx / (dist || 1)) * pull;
          pullY = (dy / (dist || 1)) * pull;
        }
      }
      p.sx = x + pullX;
      p.sy = y + pullY;
      p.near = pointer.active && Math.hypot(pointer.x - p.sx, pointer.y - p.sy) < 190;
    }

    ctx.lineWidth = 1;
    for (let i = 0; i < particles.length; i += 1) {
      for (let j = i + 1; j < particles.length; j += 1) {
        const a = particles[i];
        const b = particles[j];
        const dx = a.sx - b.sx;
        const dy = a.sy - b.sy;
        const dist = Math.hypot(dx, dy);
        if (dist > linkDistance) continue;
        let alpha = (1 - dist / linkDistance) * (dark ? 0.13 : 0.085);
        if (a.near || b.near) alpha *= 2.1;
        ctx.strokeStyle = `rgba(${lineRGB},${Math.min(alpha, 0.34).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }
    }

    for (const p of particles) {
      const alpha = (dark ? 0.36 : 0.3) + (p.near ? 0.42 : 0) + p.depth * 0.12;
      ctx.fillStyle = `rgba(${p.gold ? goldRGB : dotRGB},${Math.min(alpha, 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, p.r * (p.near ? 1.45 : 1), 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = ripples.length - 1; i >= 0; i -= 1) {
      const ripple = ripples[i];
      const age = time - ripple.start;
      if (age > 1100) {
        ripples.splice(i, 1);
        continue;
      }
      const radius = 8 + age * 0.12;
      const alpha = (1 - age / 1100) * (dark ? 0.42 : 0.28);
      ctx.strokeStyle = `rgba(${ripple.gold ? goldRGB : dotRGB},${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(ripple.x, ripple.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const spark = sparks[i];
      const age = time - spark.start;
      if (age > spark.life) {
        sparks.splice(i, 1);
        continue;
      }
      spark.x += spark.vx;
      spark.y += spark.vy;
      const alpha = (1 - age / spark.life) * (dark ? 0.75 : 0.5);
      ctx.fillStyle = `rgba(${spark.gold ? goldRGB : dotRGB},${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function loop(now) {
    raf = 0;
    if (document.hidden) return;
    if (now - lastFrame >= frameInterval) {
      lastFrame = now;
      updateTheme();
      draw(now);
    }
    raf = requestAnimationFrame(loop);
  }

  function start() {
    if (!raf && !reduced && !document.hidden) raf = requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('scroll', () => { scrollY = window.scrollY || 0; }, { passive: true });

  if (!reduced) {
    window.addEventListener('pointermove', (event) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.active = true;
      if (event.pointerType === 'mouse' && performance.now() - lastSpark > 110) {
        lastSpark = performance.now();
        spawnSpark(event.clientX, event.clientY);
      }
    }, { passive: true });

    window.addEventListener('pointerout', (event) => {
      if (!event.relatedTarget) pointer.active = false;
    }, { passive: true });

    window.addEventListener('pointerdown', (event) => {
      const el = event.target;
      if (el && typeof el.closest === 'function' && el.closest('a,button,input,select,textarea,label,[role="button"]')) return;
      if (ripples.length > 7) ripples.shift();
      ripples.push({ x: event.clientX, y: event.clientY, start: performance.now(), gold: Math.random() > 0.5 });
    }, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
      } else {
        start();
      }
    });
    window.addEventListener('pagehide', () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }, { once: true });
  }

  resize();
  start();
}
