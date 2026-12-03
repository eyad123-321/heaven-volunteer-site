/**
 * HEAVEN — interactive space background.
 *
 * A fixed 2D canvas behind the whole site: deep-navy space, drifting stars,
 * pointer parallax, tap ripples and shooting meteors. Native scrolling is
 * never intercepted; scroll velocity feeds the star drift and launches meteors.
 */
export function initBackground() {
  const canvas = document.getElementById('ambient-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const lowPower = coarse || (navigator.hardwareConcurrency || 8) <= 4;
  const dprCap = lowPower ? 1 : 1.4;
  const starCount = lowPower ? 120 : 220;
  const meteorCap = lowPower ? 3 : 6;
  const frameInterval = lowPower ? 1000 / 30 : 1000 / 60;
  const darkSections = Array.from(document.querySelectorAll('[data-bg="dark"]'));
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  let width = 0;
  let height = 0;
  let dpr = 1;
  let theme = 'dark';
  let themeTarget = 0;
  let themeMix = 0;
  let lastThemeCheck = 0;
  let scrollY = window.scrollY || 0;
  let lastScrollY = scrollY;
  let lastScrollAt = performance.now();
  let scrollImpulse = 0;
  let scrollDirection = 1;
  let lastMeteorAt = 0;
  let nextMeteorAt = 900;
  let raf = 0;
  let lastFrame = 0;
  let lastSpark = 0;

  canvas.dataset.theme = theme;

  const pointer = { x: -9999, y: -9999, active: false };
  const meteors = [];
  const ripples = [];
  const sparks = [];

  const stars = Array.from({ length: starCount }, (_, i) => {
    const depth = 0.25 + Math.random() * 1.15;
    return {
      x: (i * 0.618034 + Math.random() * 0.22) % 1,
      y: (i * 0.381966 + Math.random() * 0.26) % 1,
      r: (0.55 + Math.random() * 1.5) * (0.75 + depth * 0.5),
      depth,
      phase: Math.random() * Math.PI * 2,
      twinkle: 0.0012 + Math.random() * 0.0028,
      drift: 0.00006 + Math.random() * 0.00016,
      wobble: 3 + Math.random() * 12,
      tone: i % 11 === 0 ? 'gold' : i % 4 === 0 ? 'blue' : 'white',
      flare: i % 17 === 0,
      sx: 0,
      sy: 0,
      near: false,
    };
  });

  function starColor(tone, alpha) {
    if (tone === 'gold') return `rgba(232,182,92,${alpha.toFixed(3)})`;
    if (tone === 'blue') return `rgba(140,205,255,${alpha.toFixed(3)})`;
    return `rgba(242,249,255,${alpha.toFixed(3)})`;
  }

  function makeStarGlow(rgb) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const g = sprite.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.16, `rgba(${rgb},0.65)`);
    grad.addColorStop(0.5, `rgba(${rgb},0.14)`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return sprite;
  }

  const starGlows = {
    white: makeStarGlow('210,235,255'),
    blue: makeStarGlow('120,195,255'),
    gold: makeStarGlow('232,182,92'),
  };

  function updateTheme() {
    const focus = height * 0.5;
    let isDark = true;
    for (const el of darkSections) {
      const rect = el.getBoundingClientRect();
      if (rect.top <= focus && rect.bottom >= focus) {
        isDark = true;
        break;
      }
      isDark = false;
    }
    // The visible theme blends toward the next environment instead of
    // snapping, so moving between sections feels like one continuous place.
    themeTarget = isDark ? 0 : 1;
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
    if (reduced) draw(0, 0);
  }

  function spawnMeteor(originX, originY, boost = 1, comet = false) {
    if (meteors.length >= meteorCap) meteors.shift();
    const fromLeft = Math.random() > 0.5;
    const x = originX ?? (fromLeft ? -80 + Math.random() * width * 0.3 : Math.random() * width);
    const y = originY ?? (-80 + Math.random() * height * 0.45);
    const direction = scrollDirection >= 0 ? 1 : -1;
    const angle = direction > 0
      ? (Math.PI / 4) + (Math.random() - 0.5) * 0.35
      : (Math.PI * 0.78) + (Math.random() - 0.5) * 0.35;
    const speed = (0.32 + Math.random() * 0.3) * boost * (comet ? 1.15 : 1);
    meteors.push({
      x,
      y,
      dx: Math.cos(angle),
      dy: Math.sin(angle),
      speed,
      len: (comet ? 150 : 90) + Math.random() * (comet ? 210 : 150),
      life: (comet ? 2200 : 1500) + Math.random() * 900,
      start: performance.now(),
      gold: comet || Math.random() > 0.62,
      comet,
    });
    lastMeteorAt = performance.now();
  }

  function spawnMeteorShower(count, boost) {
    for (let i = 0; i < count; i += 1) {
      spawnMeteor(
        undefined,
        undefined,
        boost + (Math.random() - 0.5) * 0.2,
        i === 0 && count > 2
      );
    }
  }

  function spawnSpark(x, y) {
    if (sparks.length > (lowPower ? 10 : 22)) sparks.shift();
    sparks.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 0.32,
      vy: -0.14 - Math.random() * 0.3,
      start: performance.now(),
      life: 850 + Math.random() * 700,
      gold: Math.random() > 0.6,
    });
  }

  function drawSpace(time) {
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#020814');
    gradient.addColorStop(0.5, '#061a30');
    gradient.addColorStop(1, '#03101f');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const nebula = (x, y, radius, rgb, alpha) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
      g.addColorStop(0, `rgba(${rgb},${alpha})`);
      g.addColorStop(0.45, `rgba(${rgb},${alpha * 0.28})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    };

    const deep = 1 - themeMix * 0.34;
    nebula(width * (0.18 + Math.sin(time * 0.00006) * 0.05), height * 0.2, Math.max(width, height) * 0.62, '31,92,154', 0.26 * deep);
    nebula(width * 0.82, height * (0.76 + Math.cos(time * 0.00005) * 0.05), Math.max(width, height) * 0.5, '150,104,36', 0.16 * deep);
    nebula(width * (0.52 + Math.cos(time * 0.00004) * 0.06), height * (0.52 + Math.sin(time * 0.00007) * 0.05), Math.max(width, height) * 0.42, '78,54,140', 0.12 * deep);

    // A quiet distant planet makes the space layer readable at a glance.
    const px = width * 0.84 + Math.sin(time * 0.00003) * 12;
    const py = height * 0.17 + Math.cos(time * 0.00004) * 10;
    const pr = Math.min(width, height) * 0.24;
    const planet = ctx.createRadialGradient(px - pr * 0.38, py - pr * 0.42, pr * 0.1, px, py, pr);
    planet.addColorStop(0, `rgba(120,180,230,${0.22 * deep})`);
    planet.addColorStop(0.55, `rgba(28,72,118,${0.16 * deep})`);
    planet.addColorStop(1, 'rgba(4,16,31,0)');
    ctx.fillStyle = planet;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(150,205,255,${0.14 * deep})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(px, py, pr * 1.5, pr * 0.42, -0.34, 0, Math.PI * 2);
    ctx.stroke();

    // A barely-there warm veil while light sections are in view.
    if (themeMix > 0.01) {
      ctx.fillStyle = `rgba(247,243,236,${(themeMix * 0.055).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  function drawStars(time) {
    const scrollShift = scrollY * 0.06;
    const drift = scrollImpulse * 26;
    const parallaxX = pointer.active ? (pointer.x - width / 2) * 0.018 : 0;
    const parallaxY = pointer.active ? (pointer.y - height / 2) * 0.014 : 0;

    if (pointer.active) {
      const ring = 72 + Math.sin(time * 0.003) * 9;
      const well = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, ring * 2.2);
      well.addColorStop(0, 'rgba(180,225,255,0.38)');
      well.addColorStop(0.35, 'rgba(79,179,238,0.14)');
      well.addColorStop(1, 'rgba(79,179,238,0)');
      ctx.fillStyle = well;
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, ring * 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(180,225,255,0.42)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, ring, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(232,182,92,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, ring * 0.68, time * 0.0015, time * 0.0015 + 0.9);
      ctx.stroke();
    }

    for (const star of stars) {
      let x = star.x * width + Math.sin(time * star.drift + star.phase) * star.wobble + parallaxX * star.depth;
      let y = (star.y * height + Math.cos(time * star.drift * 0.7 + star.phase) * star.wobble + scrollShift * star.depth + drift * star.depth) % height;
      if (y < 0) y += height;

      if (pointer.active) {
        const dx = pointer.x - x;
        const dy = pointer.y - y;
        const dist = Math.hypot(dx, dy);
        if (dist < 190) {
          const pull = (1 - dist / 190) * 30 * star.depth;
          x += (dx / (dist || 1)) * pull;
          y += (dy / (dist || 1)) * pull;
        }
      }

      star.sx = x;
      star.sy = y;
      star.near = pointer.active && Math.hypot(pointer.x - x, pointer.y - y) < 150;

      const twinkle = 0.5 + 0.5 * Math.sin(time * star.twinkle + star.phase);
      const alpha = (0.3 + twinkle * 0.55 + star.depth * 0.15 + (star.near ? 0.4 : 0)) * (theme === 'dark' ? 1 : 0.78) * (1 - themeMix * 0.3);
      const glowSize = star.r * (star.near ? 13 : 9);
      ctx.globalAlpha = Math.min(alpha * 0.72, 0.78);
      ctx.drawImage(starGlows[star.tone], x - glowSize / 2, y - glowSize / 2, glowSize, glowSize);
      ctx.globalAlpha = 1;
      ctx.fillStyle = starColor(star.tone, Math.min(alpha, 0.95));
      ctx.beginPath();
      ctx.arc(x, y, star.r * (star.near ? 1.35 : 1), 0, Math.PI * 2);
      ctx.fill();

      if (scrollImpulse > 0.35 && star.depth > 0.55) {
        const streak = Math.min(scrollImpulse, 3) * 15 * star.depth;
        ctx.strokeStyle = starColor(star.tone, Math.min(alpha * 0.5, 0.45));
        ctx.lineWidth = Math.max(0.6, star.r * 0.65);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - scrollDirection * streak * 0.3, y - scrollDirection * streak);
        ctx.stroke();
      }

      if (star.flare) {
        ctx.strokeStyle = starColor(star.tone, Math.min(alpha * 0.45, 0.5));
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(x - star.r * 3.2, y);
        ctx.lineTo(x + star.r * 3.2, y);
        ctx.moveTo(x, y - star.r * 3.2);
        ctx.lineTo(x, y + star.r * 3.2);
        ctx.stroke();
      }
    }

    // Faint constellation links between the deeper stars.
    ctx.lineWidth = 0.7;
    let links = 0;
    for (let i = 0; i < stars.length && links < 70; i += 1) {
      const a = stars[i];
      if (a.depth < 0.85) continue;
      for (let j = i + 1; j < stars.length && links < 70; j += 1) {
        const b = stars[j];
        if (b.depth < 0.85) continue;
        const dist = Math.hypot(a.sx - b.sx, a.sy - b.sy);
        if (dist > 120) continue;
        let alpha = (1 - dist / 120) * 0.16;
        if (a.near || b.near) alpha *= 2.4;
        ctx.strokeStyle = `rgba(130,195,255,${Math.min(alpha, 0.4).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
        links += 1;
      }
    }
  }

  function drawMeteors(time, dt) {
    for (let i = meteors.length - 1; i >= 0; i -= 1) {
      const m = meteors[i];
      const age = time - m.start;
      if (age > m.life) {
        meteors.splice(i, 1);
        continue;
      }

      const speed = m.speed * (1 + scrollImpulse * 0.7) * dt;
      m.x += m.dx * speed;
      m.y += m.dy * speed;

      if (m.x > width + 220 || m.y > height + 220 || m.x < -260 || m.y < -260) {
        meteors.splice(i, 1);
        continue;
      }

      const fade = Math.min(1, age / 180) * Math.min(1, (m.life - age) / 420);
      const tailX = m.x - m.dx * m.len;
      const tailY = m.y - m.dy * m.len;
      const color = m.gold ? '232,182,92' : '176,222,255';
      const trail = ctx.createLinearGradient(tailX, tailY, m.x, m.y);
      trail.addColorStop(0, `rgba(${color},0)`);
      trail.addColorStop(0.7, `rgba(${color},${(0.18 * fade).toFixed(3)})`);
      trail.addColorStop(1, `rgba(${color},${(0.9 * fade).toFixed(3)})`);
      ctx.strokeStyle = trail;
      ctx.lineWidth = m.comet ? 2.8 : m.gold ? 2.1 : 1.7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();

      const headSize = m.comet ? 18 : 12;
      const head = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, headSize);
      head.addColorStop(0, `rgba(255,255,255,${(0.95 * fade).toFixed(3)})`);
      head.addColorStop(0.25, `rgba(${color},${(0.58 * fade).toFixed(3)})`);
      head.addColorStop(1, `rgba(${color},0)`);
      ctx.fillStyle = head;
      ctx.beginPath();
      ctx.arc(m.x, m.y, headSize, 0, Math.PI * 2);
      ctx.fill();

      if (!reduced && Math.random() < dt * 0.0007) spawnSpark(m.x, m.y);
    }
  }

  function drawEffects(time, dt) {
    for (let i = ripples.length - 1; i >= 0; i -= 1) {
      const r = ripples[i];
      const age = time - r.start;
      if (age > 1100) {
        ripples.splice(i, 1);
        continue;
      }
      const radius = 8 + age * 0.13;
      const alpha = (1 - age / 1100) * 0.38;
      ctx.strokeStyle = `rgba(${r.gold ? '232,182,92' : '140,205,255'},${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      const age = time - s.start;
      if (age > s.life) {
        sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const alpha = (1 - age / s.life) * 0.7;
      ctx.fillStyle = `rgba(${s.gold ? '232,182,92' : '200,235,255'},${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function draw(time, dt) {
    ctx.clearRect(0, 0, width, height);
    drawSpace(time);
    drawStars(time);
    drawMeteors(time, dt);
    drawEffects(time, dt);
  }

  function loop(now) {
    raf = 0;
    if (document.hidden) return;
    const dt = clamp(now - lastFrame || frameInterval, 0, 50);
    if (now - lastFrame >= frameInterval) {
      lastFrame = now;
      scrollImpulse *= Math.pow(0.94, dt / 16.7);
      // Section geometry is read at 4Hz, not 60Hz: no layout work per frame.
      if (now - lastThemeCheck > 250) {
        lastThemeCheck = now;
        updateTheme();
      }
      themeMix += (themeTarget - themeMix) * Math.min(1, dt / 220);
      if (Math.abs(themeTarget - themeMix) < 0.002) themeMix = themeTarget;

      if (!reduced) {
        const interval = scrollImpulse > 0.6 ? 700 : lowPower ? 3200 : 2000;
        if (now - nextMeteorAt > 0 && now - lastMeteorAt > interval) {
          const boost = 1 + Math.min(scrollImpulse, 2) * 0.4;
          if (Math.random() > 0.7) spawnMeteorShower(2, boost);
          else spawnMeteor(undefined, undefined, boost);
          nextMeteorAt = now + (lowPower ? 2800 : 1400) + Math.random() * 1800;
        }
      }

      draw(now, reduced ? 0 : dt);
    }
    raf = requestAnimationFrame(loop);
  }

  function start() {
    if (!raf && !reduced && !document.hidden) raf = requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('scroll', () => {
    const now = performance.now();
    const delta = (window.scrollY || 0) - lastScrollY;
    const elapsed = Math.max(16, now - lastScrollAt);
    scrollY = window.scrollY || 0;
    if (Math.abs(delta) > 0.5) {
      scrollDirection = delta > 0 ? 1 : -1;
      scrollImpulse = clamp(scrollImpulse + Math.abs(delta) / Math.max(elapsed, 16) * 0.75, 0, 3);
      if (Math.abs(delta) > 55 && now - lastMeteorAt > 420) {
        const boost = 1.25 + Math.min(Math.abs(delta) / 400, 1);
        spawnMeteorShower(Math.abs(delta) > 260 ? 3 : 2, boost);
      }
    }
    lastScrollY = scrollY;
    lastScrollAt = now;
  }, { passive: true });

  if (!reduced) {
    window.addEventListener('pointermove', (event) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.active = true;
      if (event.pointerType === 'mouse' && performance.now() - lastSpark > 120) {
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
      if (meteors.length < meteorCap) {
        spawnMeteor(event.clientX, event.clientY, 0.9, true);
      }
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
