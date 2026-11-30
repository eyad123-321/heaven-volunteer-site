/**
 * HEAVEN — admin mission orb.
 * A restrained low-poly emblem for the login panel: navy core, gold edges,
 * blue light and a few orbiting points. Loaded after window load by admin.js.
 * Phones use lighter geometry and a capped pixel ratio; WebGL failures and
 * reduced-motion users keep the CSS orb already present in the markup.
 */
import * as THREE from './vendor/three.module.min.js';

export function initAdminOrb(stage) {
  if (!stage || stage.dataset.ready === '1') return;
  stage.dataset.ready = '1';

  const fallback = () => {
    stage.classList.add('is-fallback');
    stage.classList.remove('is-ready');
  };

  const isPhone = window.matchMedia('(max-width: 640px)').matches;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !window.WebGLRenderingContext) {
    fallback();
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isPhone,
      alpha: true,
      powerPreference: 'low-power'
    });
  } catch (_) {
    fallback();
    return;
  }

  let stopped = false;
  let frame = 0;
  const cleanups = [];

  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    cleanups.forEach(fn => fn());
    renderer.dispose();
    renderer.domElement.remove();
  };

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isPhone ? 1.25 : 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.className = 'admin-orb-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    fallback();
    stop();
  }, { once: true });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 30);
  camera.position.set(0, 0, 5.4);

  const world = new THREE.Group();
  scene.add(world);

  scene.add(new THREE.AmbientLight(0xa9cdf2, 1.05));
  const key = new THREE.DirectionalLight(0xffffff, 1.55);
  key.position.set(3, 4, 5);
  scene.add(key);
  const gold = new THREE.PointLight(0xf2c46b, 9, 12);
  gold.position.set(-3, -1, 3);
  scene.add(gold);
  const blue = new THREE.PointLight(0x4fb3ee, 7, 12);
  blue.position.set(3, 2, 2);
  scene.add(blue);

  const coreGeo = new THREE.IcosahedronGeometry(1.02, isPhone ? 0 : 1);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x0d2b50,
    metalness: 0.38,
    roughness: 0.34,
    flatShading: true,
    emissive: 0x123c68,
    emissiveIntensity: 0.32
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  world.add(core);

  const edgeGeo = new THREE.EdgesGeometry(coreGeo, 14);
  const edgeMat = new THREE.LineBasicMaterial({ color: 0xf2c46b, transparent: true, opacity: 0.38 });
  core.add(new THREE.LineSegments(edgeGeo, edgeMat));

  const seedGeo = new THREE.IcosahedronGeometry(0.28, 0);
  const seedMat = new THREE.MeshBasicMaterial({ color: 0x4fb3ee, transparent: true, opacity: 0.55 });
  const seed = new THREE.Mesh(seedGeo, seedMat);
  world.add(seed);

  const ringGeo = new THREE.TorusGeometry(1.42, 0.008, 5, isPhone ? 48 : 96);
  const ringGold = new THREE.MeshBasicMaterial({ color: 0xf2c46b, transparent: true, opacity: 0.38 });
  const ringBlue = new THREE.MeshBasicMaterial({ color: 0x4fb3ee, transparent: true, opacity: 0.3 });
  const rings = [new THREE.Mesh(ringGeo, ringGold)];
  rings[0].rotation.set(1.12, 0.2, 0);
  if (!isPhone) {
    rings.push(new THREE.Mesh(ringGeo, ringBlue));
    rings[1].rotation.set(0.5, 0.9, 0.45);
  }
  rings.forEach(ring => world.add(ring));

  const count = isPhone ? 24 : 72;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const radius = 1.48 + Math.random() * 0.62;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta) * 0.78;
    positions[i * 3 + 2] = radius * Math.cos(phi) * 0.52;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xf2c46b,
    size: 0.028,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  world.add(dust);

  const nodeGeo = new THREE.SphereGeometry(0.038, 8, 8);
  const nodeMat = new THREE.MeshBasicMaterial({ color: 0xf2c46b });
  const nodes = (isPhone ? [0] : [0, 1, 2]).map(() => new THREE.Mesh(nodeGeo, nodeMat));
  nodes.forEach(node => world.add(node));

  const resize = () => {
    const width = Math.max(1, stage.clientWidth);
    const height = Math.max(1, stage.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  resize();
  stage.appendChild(renderer.domElement);

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    cleanups.push(() => observer.disconnect());
  } else {
    window.addEventListener('resize', resize, { passive: true });
    cleanups.push(() => window.removeEventListener('resize', resize));
  }

  let visible = true;
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { threshold: 0.05 });
    observer.observe(stage);
    cleanups.push(() => observer.disconnect());
  }

  const drag = { active: false, x: 0, y: 0, targetX: 0, targetY: 0, pointerId: null };
  const aim = (event, scale) => {
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    drag.targetX = Math.max(-0.35, Math.min(0.35, ((event.clientX - rect.left) / rect.width - 0.5) * scale));
    drag.targetY = Math.max(-0.28, Math.min(0.28, ((event.clientY - rect.top) / rect.height - 0.5) * scale * 0.8));
  };
  const onDown = (event) => {
    drag.active = true;
    drag.pointerId = event.pointerId;
    if (stage.setPointerCapture) stage.setPointerCapture(event.pointerId);
    aim(event, 0.7);
  };
  const onMove = (event) => {
    if (drag.active) aim(event, 0.7);
    else if (event.pointerType === 'mouse') aim(event, 0.22);
  };
  const onUp = (event) => {
    if (drag.active && stage.releasePointerCapture && drag.pointerId !== null) {
      try { stage.releasePointerCapture(drag.pointerId); } catch (_) { /* already released */ }
    }
    drag.active = false;
    drag.pointerId = null;
    drag.targetX = 0;
    drag.targetY = 0;
  };
  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointermove', onMove, { passive: true });
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointercancel', onUp);
  stage.addEventListener('pointerleave', onUp);
  cleanups.push(() => {
    stage.removeEventListener('pointerdown', onDown);
    stage.removeEventListener('pointermove', onMove);
    stage.removeEventListener('pointerup', onUp);
    stage.removeEventListener('pointercancel', onUp);
    stage.removeEventListener('pointerleave', onUp);
  });

  const clock = new THREE.Clock();
  let elapsed = 0;
  let lastRender = performance.now();
  const renderGap = isPhone ? 1000 / 30 : 0;
  const animate = (now) => {
    frame = requestAnimationFrame(animate);
    if (!visible || document.hidden || stopped) return;
    const stamp = typeof now === 'number' ? now : performance.now();
    if (renderGap && stamp - lastRender < renderGap) return;
    lastRender = stamp;
    const dt = Math.min(0.05, clock.getDelta());
    elapsed += dt;
    const t = elapsed;
    const ease = 1 - Math.pow(0.93, dt * 60);
    const turnEase = 1 - Math.pow(0.94, dt * 60);

    drag.x += (drag.targetX - drag.x) * ease;
    drag.y += (drag.targetY - drag.y) * ease;
    world.rotation.y += (t * 0.16 + drag.x - world.rotation.y) * turnEase;
    world.rotation.x += (Math.sin(t * 0.28) * 0.08 - drag.y - world.rotation.x) * turnEase;
    world.position.y = Math.sin(t * 0.9) * 0.035;
    core.rotation.y = t * 0.09;
    seed.rotation.set(t * 0.2, t * 0.14, 0);
    dust.rotation.y = t * 0.035;
    rings.forEach((ring, i) => { ring.rotation.z += (0.0012 + i * 0.0006) * dt * 60; });
    nodes.forEach((node, i) => {
      const a = t * (0.3 + i * 0.07) + i * 2.2;
      node.position.set(Math.cos(a) * 1.42, Math.sin(a) * 0.92, Math.sin(a * 1.2) * 0.35);
    });

    renderer.render(scene, camera);
  };

  stage.classList.add('is-ready');
  animate();

  const dispose = () => {
    stop();
    coreGeo.dispose();
    coreMat.dispose();
    edgeGeo.dispose();
    edgeMat.dispose();
    seedGeo.dispose();
    seedMat.dispose();
    ringGeo.dispose();
    ringGold.dispose();
    ringBlue.dispose();
    dustGeo.dispose();
    dustMat.dispose();
    nodeGeo.dispose();
    nodeMat.dispose();
  };
  window.addEventListener('pagehide', dispose, { once: true });
}
