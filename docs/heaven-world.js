/**
 * HEAVEN — one persistent interactive 3D world.
 * Renders a living navy/gold particle background plus small symbolic models
 * anchored to elements throughout the page. Works with touch and pointer.
 */
import * as THREE from './vendor/three.module.min.js';

export function initWorld(host) {
  if (!host || host.dataset.ready === '1') return;
  host.dataset.ready = '1';

  // One world, two layers: the particle field stays behind the story while the
  // symbolic models float above the glass boards without washing out the text.
  const modelHost = document.getElementById('world-models') || host;
  const hosts = [host, modelHost];
  const setFallback = () => hosts.forEach((el) => el.classList.add('is-fallback'));

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Shared state needed by both the WebGL path and the static fallbacks.
  const stageEl = document.getElementById('hero-stage');
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const mobile = coarse || Math.min(window.innerWidth, window.innerHeight) < 700;
  let w = Math.max(1, window.innerWidth);
  let h = Math.max(1, window.innerHeight);
  let constellation = null;

  const STATIC_SVG = `
    <svg class="hero-world-static" viewBox="0 0 900 620" aria-hidden="true" focusable="false">
      <g class="static-links" stroke="#f2c46b" stroke-opacity="0.6" stroke-width="1"></g>
      <g class="static-blue-links" stroke="#4fb3ee" stroke-opacity="0.6" stroke-width="1"></g>
      <g class="static-nodes"></g>
    </svg>`;

  if (!window.WebGLRenderingContext) {
    // No WebGL at all: static hero background, no canvas work.
    setFallback();
    return;
  }
  if (reduced) {
    // Reduced motion: never create a renderer. The constellation is a
    // static 2D SVG — fixed node positions, all links at 0.6 opacity.
    mountStaticConstellation();
    hosts.forEach((el) => el.classList.add('is-ready'));
    window.addEventListener('pagehide', () => {
      disposables.forEach((resource) => resource.dispose?.());
    }, { once: true });
    return;
  }

  const dpr = window.devicePixelRatio || 1;
  const makeRenderer = (antialias, pixelRatio) => {
    const r = new THREE.WebGLRenderer({
      antialias,
      alpha: true,
      powerPreference: mobile ? 'default' : 'high-performance'
    });
    r.setPixelRatio(Math.min(dpr, pixelRatio));
    r.setClearColor(0x000000, 0);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.08;
    r.domElement.setAttribute('aria-hidden', 'true');
    return r;
  };
  let bgRenderer, modelRenderer;
  try {
    bgRenderer = makeRenderer(false, mobile ? 1 : 1.25);
    modelRenderer = makeRenderer(!mobile, mobile ? 1.5 : 2);
  } catch (err) {
    setFallback();
    return;
  }
  host.appendChild(bgRenderer.domElement);
  modelHost.appendChild(modelRenderer.domElement);

  const bgScene = new THREE.Scene();
  const modelScene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.1, 3000);
  camera.position.z = 1000;

  const addLights = (scene) => {
    scene.add(new THREE.AmbientLight(0x9dc8f2, 1.22));
    const key = new THREE.DirectionalLight(0xffffff, 1.85);
    key.position.set(180, 260, 480);
    scene.add(key);
    const goldLight = new THREE.PointLight(0xf2c46b, 17, 1400);
    goldLight.position.set(-290, -120, 360);
    scene.add(goldLight);
    const blueLight = new THREE.PointLight(0x4fb3ee, 14, 1400);
    blueLight.position.set(300, 210, 320);
    scene.add(blueLight);
  };
  addLights(bgScene);
  addLights(modelScene);

  const disposables = new Set();
  const track = (resource) => { disposables.add(resource); return resource; };

  const standard = (color, opts = {}) => track(new THREE.MeshStandardMaterial({
    color,
    metalness: opts.metalness ?? 0.42,
    roughness: opts.roughness ?? 0.3,
    emissive: opts.emissive ?? color,
    emissiveIntensity: opts.emissiveIntensity ?? 0.22,
    transparent: true,
    opacity: opts.opacity ?? 1
  }));
  const basic = (color, opacity = 1) => track(new THREE.MeshBasicMaterial({
    color, transparent: true, opacity
  }));

  // Soft reusable halo texture.
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const ctx = glowCanvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.35, 'rgba(242,196,107,0.42)');
    grad.addColorStop(0.7, 'rgba(79,179,238,0.14)');
    grad.addColorStop(1, 'rgba(79,179,238,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const glowTexture = track(new THREE.CanvasTexture(glowCanvas));
  const glowSprite = (color, scale, opacity) => {
    const material = track(new THREE.SpriteMaterial({
      map: glowTexture,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    }));
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(scale, scale, 1);
    return sprite;
  };

  // Living background: two particle fields + slow aurora sprites.
  const bg = new THREE.Group();
  bgScene.add(bg);
  const makeStars = (count, color, size, opacity) => {
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 2.15;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 2.15;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.7;
    }
    const geometry = track(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = track(new THREE.PointsMaterial({
      color, size, transparent: true, opacity, depthWrite: false,
      sizeAttenuation: false, blending: THREE.AdditiveBlending
    }));
    return new THREE.Points(geometry, material);
  };
  const stars = makeStars(mobile ? 260 : 720, 0xdff2ff, 1.5, 0.52);
  const warmStars = makeStars(mobile ? 100 : 280, 0xf2c46b, 2.1, 0.35);
  bg.add(stars, warmStars);
  const auroras = [
    glowSprite(0x4fb3ee, 1.35, 0.2),
    glowSprite(0xf2c46b, 1.05, 0.14),
    glowSprite(0x2479c9, 1.2, 0.12)
  ];
  auroras[0].position.set(-0.34, 0.3, -0.18);
  auroras[1].position.set(0.42, -0.28, -0.2);
  auroras[2].position.set(0.1, 0.02, -0.3);
  auroras.forEach((sprite) => bg.add(sprite));

  // Shared geometry — small, purposeful symbols rather than visual noise.
  const boxGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const sphereGeo = track(new THREE.SphereGeometry(0.5, mobile ? 12 : 16, mobile ? 8 : 12));
  const nodeGeo = track(new THREE.SphereGeometry(0.11, mobile ? 8 : 10, 6));
  const torusGeo = track(new THREE.TorusGeometry(0.62, 0.035, mobile ? 6 : 8, mobile ? 48 : 80));
  const thickTorusGeo = track(new THREE.TorusGeometry(0.54, 0.085, mobile ? 7 : 10, mobile ? 44 : 64));
  const arcGeo = track(new THREE.TorusGeometry(0.56, 0.07, mobile ? 6 : 8, mobile ? 36 : 48, Math.PI * 1.35));
  const icoGeo = track(new THREE.IcosahedronGeometry(0.62, 0));
  const octaGeo = track(new THREE.OctahedronGeometry(0.66, 0));
  const coneGeo = track(new THREE.ConeGeometry(0.28, 0.5, mobile ? 8 : 12));
  const cylinderGeo = track(new THREE.CylinderGeometry(0.012, 0.012, 1.1, 6));
  const needleGeo = track(new THREE.BoxGeometry(0.08, 0.9, 0.05));

  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, -1);
  heartShape.bezierCurveTo(0, -1, -1.2, -0.2, -1.2, 0.6);
  heartShape.bezierCurveTo(-1.2, 1.3, -0.4, 1.5, 0, 0.9);
  heartShape.bezierCurveTo(0.4, 1.5, 1.2, 1.3, 1.2, 0.6);
  heartShape.bezierCurveTo(1.2, -0.2, 0, -1, 0, -1);
  const heartGeo = track(new THREE.ExtrudeGeometry(heartShape, {
    depth: 0.34, bevelEnabled: true, bevelSegments: mobile ? 2 : 3,
    bevelSize: 0.08, bevelThickness: 0.08, curveSegments: mobile ? 12 : 20, steps: 1
  }));
  heartGeo.center();
  const edgeGeo = track(new THREE.EdgesGeometry(heartGeo, 26));

  const navyMat = standard(0x0d2b50, { emissive: 0x123c68, emissiveIntensity: 0.46 });
  const goldMat = standard(0xf2c46b, { emissive: 0xf2c46b, emissiveIntensity: 0.3 });
  const blueMat = standard(0x4fb3ee, { emissive: 0x2479c9, emissiveIntensity: 0.3 });
  const iceMat = standard(0xdff2ff, { emissive: 0x8fc9f5, emissiveIntensity: 0.22 });
  const goldLine = basic(0xf2c46b, 0.66);
  const blueLine = basic(0x4fb3ee, 0.48);
  const iceLine = basic(0xdff2ff, 0.36);

  function makeCore() {
    const g = new THREE.Group();
    const heart = new THREE.Mesh(heartGeo, navyMat);
    heart.add(new THREE.LineSegments(edgeGeo, goldLine));
    heart.userData.spin = true;
    g.add(heart);
    const halo = glowSprite(0xf2c46b, 3.7, 0.3);
    halo.position.z = -0.7;
    g.add(halo);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(torusGeo, i === 1 ? blueLine : goldLine);
      ring.scale.setScalar(1 + i * 0.18);
      ring.rotation.set(1.05 + i * 0.24, 0.2 + i * 0.4, i * 0.5);
      ring.userData.spin = true;
      g.add(ring);
    }
    for (let i = 0; i < 3; i++) {
      const node = new THREE.Mesh(nodeGeo, i === 1 ? blueMat : goldMat);
      node.userData.orbit = i;
      g.add(node);
    }
    return g;
  }

  function makeHeart() {
    const g = new THREE.Group();
    const heart = new THREE.Mesh(heartGeo, navyMat);
    heart.add(new THREE.LineSegments(edgeGeo, goldLine));
    heart.userData.spin = true;
    g.add(heart);
    const halo = glowSprite(0x4fb3ee, 3.1, 0.24);
    halo.position.z = -0.6;
    g.add(halo);
    return g;
  }

  function makeCross() {
    const g = new THREE.Group();
    const vertical = new THREE.Mesh(boxGeo, iceMat);
    vertical.scale.set(0.28, 0.92, 0.28);
    const horizontal = new THREE.Mesh(boxGeo, iceMat);
    horizontal.scale.set(0.92, 0.28, 0.28);
    g.add(vertical, horizontal);
    const ring = new THREE.Mesh(torusGeo, goldLine);
    ring.rotation.x = 1.15;
    ring.userData.spin = true;
    g.add(ring);
    return g;
  }

  function makeSpark() {
    const g = new THREE.Group();
    const core = new THREE.Mesh(icoGeo, goldMat);
    core.userData.spin = true;
    g.add(core);
    for (let i = 0; i < 3; i++) {
      const ray = new THREE.Mesh(needleGeo, iceLine);
      ray.scale.set(1, 1.7, 1);
      ray.rotation.z = (Math.PI / 3) * i;
      g.add(ray);
    }
    return g;
  }

  function makeHelix() {
    const g = new THREE.Group();
    const a = new THREE.Mesh(arcGeo, goldLine);
    const b = new THREE.Mesh(arcGeo, blueLine);
    a.rotation.z = -0.5;
    b.rotation.z = Math.PI - 0.5;
    a.userData.spin = true;
    b.userData.spin = true;
    g.add(a, b);
    for (let i = 0; i < 3; i++) {
      const node = new THREE.Mesh(nodeGeo, i === 1 ? blueMat : goldMat);
      node.position.set(Math.cos(i * 2.1) * 0.5, Math.sin(i * 2.1) * 0.5, 0);
      g.add(node);
    }
    return g;
  }

  function makeSeed() {
    const g = new THREE.Group();
    const seed = new THREE.Mesh(icoGeo, goldMat);
    seed.scale.set(0.9, 1.15, 0.9);
    seed.userData.spin = true;
    g.add(seed);
    const orbit = new THREE.Mesh(torusGeo, blueLine);
    orbit.rotation.x = 1.2;
    orbit.userData.spin = true;
    g.add(orbit);
    const sprout = new THREE.Mesh(nodeGeo, iceMat);
    sprout.position.set(0.12, 0.72, 0.08);
    g.add(sprout);
    return g;
  }

  function makeBalloon() {
    const g = new THREE.Group();
    const balloon = new THREE.Mesh(sphereGeo, goldMat);
    balloon.scale.set(0.82, 1.05, 0.82);
    balloon.position.y = 0.24;
    balloon.userData.spin = true;
    g.add(balloon);
    const knot = new THREE.Mesh(coneGeo, goldMat);
    knot.rotation.z = Math.PI;
    knot.position.y = -0.34;
    g.add(knot);
    const string = new THREE.Mesh(cylinderGeo, iceLine);
    string.position.y = -0.86;
    g.add(string);
    return g;
  }

  function makeCompass() {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(thickTorusGeo, goldMat);
    ring.userData.spin = true;
    g.add(ring);
    const needle = new THREE.Mesh(needleGeo, blueMat);
    needle.userData.spin = true;
    g.add(needle);
    const center = new THREE.Mesh(nodeGeo, iceMat);
    g.add(center);
    return g;
  }

  function makeStep() {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(thickTorusGeo, goldMat);
    ring.rotation.x = 1.1;
    ring.userData.spin = true;
    g.add(ring);
    const node = new THREE.Mesh(nodeGeo, iceMat);
    g.add(node);
    return g;
  }

  function makeHalo() {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(thickTorusGeo, goldLine);
    ring.rotation.x = 1.15;
    ring.userData.spin = true;
    g.add(ring);
    const core = new THREE.Mesh(nodeGeo, goldMat);
    g.add(core);
    const halo = glowSprite(0xf2c46b, 2.6, 0.22);
    halo.position.z = -0.5;
    g.add(halo);
    return g;
  }

  function makeShield() {
    const g = new THREE.Group();
    const shield = new THREE.Mesh(octaGeo, blueMat);
    shield.scale.set(0.9, 1.1, 0.9);
    shield.userData.spin = true;
    g.add(shield);
    const ring = new THREE.Mesh(torusGeo, goldLine);
    ring.userData.spin = true;
    g.add(ring);
    return g;
  }

  function makeRings() {
    const g = new THREE.Group();
    const a = new THREE.Mesh(torusGeo, goldLine);
    const b = new THREE.Mesh(torusGeo, blueLine);
    a.rotation.set(1.1, 0.2, 0);
    b.rotation.set(0.5, 0.9, 0.5);
    a.userData.spin = true;
    b.userData.spin = true;
    g.add(a, b);
    return g;
  }

  function makeOrbit() {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(torusGeo, i === 1 ? blueLine : goldLine);
      ring.rotation.set(1.05 + i * 0.2, i * 0.5, i * 0.4);
      ring.userData.spin = true;
      g.add(ring);
    }
    for (let i = 0; i < 3; i++) {
      const node = new THREE.Mesh(nodeGeo, i === 1 ? blueMat : goldMat);
      node.userData.orbit = i;
      g.add(node);
    }
    return g;
  }

  const factories = {
    core: makeCore,
    heart: makeHeart,
    heartSmall: makeHeart,
    cross: makeCross,
    spark: makeSpark,
    helix: makeHelix,
    seed: makeSeed,
    balloon: makeBalloon,
    compass: makeCompass,
    step: makeStep,
    halo: makeHalo,
    shield: makeShield,
    rings: makeRings,
    orbit: makeOrbit
  };

  let visibleModels = 0;
  const anchors = Array.from(document.querySelectorAll('[data-model]')).map((el) => {
    const type = el.dataset.model || 'halo';
    const group = (factories[type] || makeHalo)();
    group.userData = {
      el,
      type,
      scale: Number(el.dataset.scale || 60) || 60,
      interactive: el.dataset.interactive === 'true',
      focus: 0,
      pulse: 0,
      wasNear: false,
      rect: null,
      doc: { left: 0, top: 0, width: 0, height: 0 }
    };
    modelScene.add(group);
    return group;
  });

  // Measure once per layout change instead of forcing 18 layout reads per frame.
  const ownTranslation = (el) => {
    const transform = getComputedStyle(el).transform;
    if (!transform || transform === 'none') return [0, 0];
    const match = transform.match(/matrix(3d)?\(([^)]+)\)/);
    if (!match) return [0, 0];
    const values = match[2].split(',').map(Number);
    return match[1] ? [values[12] || 0, values[13] || 0] : [values[4] || 0, values[5] || 0];
  };
  const measureAnchors = () => {
    anchors.forEach((group) => {
      const el = group.userData.el;
      let left = 0;
      let top = 0;
      let node = el;
      while (node) {
        left += node.offsetLeft || 0;
        top += node.offsetTop || 0;
        node = node.offsetParent;
      }
      const [shiftX, shiftY] = ownTranslation(el);
      group.userData.doc = {
        left: left + shiftX,
        top: top + shiftY,
        width: el.offsetWidth,
        height: el.offsetHeight
      };
    });
  };
  let measureQueued = false;
  const queueMeasure = () => {
    if (measureQueued) return;
    measureQueued = true;
    requestAnimationFrame(() => { measureQueued = false; measureAnchors(); });
  };
  let bodyObserver = null;
  if ('ResizeObserver' in window) {
    bodyObserver = new ResizeObserver(queueMeasure);
    bodyObserver.observe(document.body);
  }
  window.addEventListener('heaven:layout', queueMeasure, { passive: true });
  document.fonts?.ready.then(queueMeasure);

  function updateAnchors() {
    const y = window.scrollY;
    visibleModels = 0;
    anchors.forEach((group) => {
      const data = group.userData;
      const d = data.doc;
      const top = d.top - y;
      const rect = {
        left: d.left,
        top,
        right: d.left + d.width,
        bottom: top + d.height,
        width: d.width,
        height: d.height
      };
      data.rect = rect;
      group.visible = d.width > 0 && d.height > 0 &&
        rect.bottom > -140 && rect.top < h + 140 && rect.right > -140 && rect.left < w + 140;
      if (group.visible) visibleModels += 1;
      const heroScale = data.el.classList.contains('hero-core-anchor') && w < 760 ? 0.62 : 1;
      group.scale.setScalar(data.scale * heroScale);
    });
  }

  function resize() {
    w = Math.max(1, window.innerWidth);
    h = Math.max(1, window.innerHeight);
    bgRenderer.setSize(w, h, false);
    modelRenderer.setSize(w, h, false);
    camera.left = -w / 2;
    camera.right = w / 2;
    camera.top = h / 2;
    camera.bottom = -h / 2;
    camera.updateProjectionMatrix();
    bg.scale.setScalar(Math.max(w, h) / 2);
    measureAnchors();
    updateAnchors();
  }

  const pointer = { x: 0, y: 0 };
  const pointerTarget = { x: 0, y: 0 };
  const onPointerMove = (event) => {
    pointerTarget.x = (event.clientX / Math.max(1, w)) * 2 - 1;
    pointerTarget.y = (event.clientY / Math.max(1, h)) * 2 - 1;
  };
  const onPointerDown = (event) => {
    onPointerMove(event);
    let best = null;
    let bestDistance = Infinity;
    anchors.forEach((group) => {
      if (!group.visible) return;
      const rect = group.userData.rect;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const distance = Math.hypot(event.clientX - cx, event.clientY - cy);
      if (distance < bestDistance) { bestDistance = distance; best = group; }
    });
    if (best && bestDistance < Math.max(coarse ? 165 : 145, best.userData.scale * 2.1)) best.userData.pulse = 1;
  };
  const onPointerOut = (event) => {
    if (!event.relatedTarget) {
      pointerTarget.x = 0;
      pointerTarget.y = 0;
    }
  };

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('pointerout', onPointerOut, { passive: true });
  window.addEventListener('resize', resize, { passive: true });

  let scrollY = window.scrollY;
  let scrollTarget = window.scrollY;
  const onScroll = () => { scrollTarget = window.scrollY; };
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ------------------------------------------------------------
     Constellation — the hero story in nodes and links.
     Reads the SAME --story-progress value story-engine.js writes
     on the hero stage, so canvas and DOM never drift.
     ------------------------------------------------------------ */

  // One shared layout so WebGL, the static SVG and the spark edge all agree.
  function buildLayout() {
    const nodeCount = mobile ? 12 : 20;
    const scaleFit = Math.min(1, (Math.min(w, h) * 0.42) / 460);
    const ringB = 430 * scaleFit;
    const ringA = 280 * scaleFit;
    const orbit0 = 200 * scaleFit;
    const primary = [];
    const secondary = [];
    const tertiary = [];
    for (let i = 0; i < 3; i++) primary.push(i);
    for (let i = 0; i < 8; i++) secondary.push(i);
    const tertiaryCount = mobile ? 1 : Math.max(1, nodeCount - 11);
    for (let i = 0; i < tertiaryCount; i++) tertiary.push(i);

    const stage0 = [
      { x: -30, y: -8 }, { x: 30, y: -4 }, { x: 0, y: 30 }
    ].map((p) => ({ ...p }));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.4;
      stage0.push({ x: Math.cos(a) * orbit0, y: Math.sin(a) * orbit0 * 0.72, z: Math.sin(a * 2) * 40 });
    }
    for (let i = 0; i < tertiaryCount; i++) stage0.push({ x: 0, y: 0, hidden: true });

    const stage1 = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      stage1.push({ x: Math.cos(a) * ringA, y: Math.sin(a) * ringA * 0.8, z: 0 });
    }
    for (let i = 0; i < tertiaryCount; i++) stage1.push({ x: 0, y: 0, hidden: true });

    const stage2 = stage1.slice(0, 12).map((p) => ({ ...p }));
    for (let i = 0; i < tertiaryCount; i++) {
      const a = (i / Math.max(1, tertiaryCount)) * Math.PI * 2 + 0.3;
      stage2.push({ x: Math.cos(a) * ringB, y: Math.sin(a) * ringB * 0.78, z: Math.cos(a * 3) * 30 });
    }
    const stages = [stage0, stage1, stage2];

    const links = [];
    const link = (a, b, weight) => links.push({ a, b, weight: weight || 1 });
    // Trio core links + spokes from the gold primaries to the blue orbit.
    link(0, 1, 2); link(1, 2, 2); link(0, 2, 2);
    for (let i = 0; i < 8; i++) link(i % 3, 3 + i, 1);
    if (!mobile) {
      // Community ring (12 nodes) and the outer ice ring, fully woven.
      for (let i = 0; i < 12; i++) link(i, (i + 1) % 12, 1);
      for (let i = 0; i < 8; i++) link(12 + i, 12 + ((i + 1) % 8), 1);
      for (let i = 0; i < 8; i++) link(i % 12, 12 + i, 1);
    }
    return { stages, links, nodeCount, tiers: { primary, secondary, tertiary }, ringB };
  };

  function mountStaticConstellation() {
    if (!stageEl || constellation) return;
    constellation = { static: true };
    const hostEl = host.querySelector('.hero-world-fallback-slot') || host;
    hostEl.insertAdjacentHTML('beforeend', STATIC_SVG);
    const svg = hostEl.querySelector('.hero-world-static');
    if (!svg) return;
    const layout = buildLayout();
    const nodesG = svg.querySelector('.static-nodes');
    const goldG = svg.querySelector('.static-links');
    const blueG = svg.querySelector('.static-blue-links');
    const nodes = layout.stages[2].slice(0, layout.nodeCount).map((p, i) => {
      const tier = i < 3 ? 0 : i < 11 ? 1 : 2;
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('cx', String(450 + p.x));
      c.setAttribute('cy', String(310 - p.y));
      c.setAttribute('r', String(tier === 0 ? 7 : tier === 1 ? 5 : 3.6));
      c.setAttribute('fill', tier === 0 ? '#f2c46b' : tier === 1 ? '#4fb3ee' : '#dff2ff');
      c.setAttribute('fill-opacity', '0.95');
      nodesG.appendChild(c);
      return c;
    });
    layout.links.forEach(({ a, b }) => {
      if (a >= nodes.length || b >= nodes.length) return;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', nodes[a].getAttribute('cx'));
      line.setAttribute('y1', nodes[a].getAttribute('cy'));
      line.setAttribute('x2', nodes[b].getAttribute('cx'));
      line.setAttribute('y2', nodes[b].getAttribute('cy'));
      (a < 3 && b < 3 ? goldG : blueG).appendChild(line);
    });
  };

  const buildConstellation = () => {
    if (!stageEl || constellation) return;
    const U = 60; // world units per spec unit, matching the anchored models
    const layout = buildLayout();
    const group = new THREE.Group();
    modelScene.add(group);

    const nodeGeo = track(new THREE.SphereGeometry(1, mobile ? 8 : 10, mobile ? 6 : 8));
    const mats = {
      0: track(new THREE.MeshStandardMaterial({ color: 0xf2c46b, metalness: 0.42, roughness: 0.3, emissive: 0xf2c46b, emissiveIntensity: 0.22, transparent: true })),
      1: track(new THREE.MeshStandardMaterial({ color: 0x4fb3ee, metalness: 0.42, roughness: 0.3, emissive: 0x4fb3ee, emissiveIntensity: 0.22, transparent: true })),
      2: track(new THREE.MeshStandardMaterial({ color: 0xdff2ff, metalness: 0.2, roughness: 0.6, emissive: 0xdff2ff, emissiveIntensity: 0.22, transparent: true }))
    };
    const radiusFor = (tier) => (tier === 0 ? 0.15 : tier === 1 ? 0.11 : 0.08) * U;

    const nodes = [];
    const tierOf = (i) => (i < 3 ? 0 : i < 11 ? 1 : 2);
    for (let i = 0; i < layout.nodeCount; i++) {
      const tier = tierOf(i);
      const mesh = new THREE.Mesh(nodeGeo, mats[tier]);
      mesh.scale.setScalar(radiusFor(tier));
      mesh.visible = false;
      group.add(mesh);
      nodes.push({
        mesh, tier, i,
        act: 0, actFrom: -1, actStart: 0,
        hover: 0, hoverTarget: 0,
        pos: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(),
        moveT: 1, spark: null
      });
    }

    const linkGeo = track(new THREE.CylinderGeometry(0.008 * U, 0.008 * U, 1, 6, 1, true));
    // Gold-to-blue gradient baked as vertex colours on the shared cylinder.
    {
      const pos = linkGeo.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      const gold = new THREE.Color(0xf2c46b);
      const blue = new THREE.Color(0x4fb3ee);
      for (let i = 0; i < pos.count; i++) {
        const mix = (pos.getY(i) + 0.5); // 0 at gold end, 1 at blue end
        const c = gold.clone().lerp(blue, mix);
        colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
      }
      linkGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    const linkMat = track(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false }));
    const linkMeshes = layout.links.map(({ a, b }) => {
      const mesh = new THREE.Mesh(linkGeo, track(linkMat.clone()));
      mesh.visible = false;
      group.add(mesh);
      return { mesh, a, b, form: 0 };
    });

    // Tooltip for spark nodes lives in the page, not on the canvas.
    const tip = document.createElement('div');
    tip.className = 'hero-world-spark-tip';
    tip.hidden = true;
    const tipMsg = document.createElement('span');
    const tipAuthor = document.createElement('span');
    tipAuthor.className = 'spark-tip-author';
    tip.append(tipMsg, tipAuthor);
    host.appendChild(tip);

    constellation = {
      group, nodes, linkMeshes, layout, tip, tipMsg, tipAuthor,
      stage: -1, storyProgress: 0, clockStart: 0,
      rect: { x: w / 2, y: h / 2, width: w, height: h, visible: false }
    };
  };

  const bez = (t) => { // cubic-bezier(0.2, 0.75, 0.25, 1)
    const a = 0.2, b = 0.75, c = 0.25, d = 1;
    const u = 1 - t;
    return 3 * u * u * t * b + 3 * u * t * t * c + t * t * t;
  };
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  const applyStage = (next, now) => {
    const c = constellation;
    if (!c || next === c.stage) return;
    const first = c.stage === -1;
    c.stage = next;
    const conf = c.layout.stages[next] || c.layout.stages[0];
    c.nodes.forEach((node, i) => {
      const target = conf[i] || conf[conf.length - 1];
      node.mesh.visible = !target.hidden;
      if (target.hidden) { node.act = 0; node.actFrom = -1; return; }
      if (first) {
        node.pos.set(target.x, target.y || 0, target.z || 0);
        node.from.copy(node.pos);
        node.to.copy(node.pos);
        node.moveT = 1;
        node.actFrom = -1;
      } else {
        node.from.copy(node.pos);
        node.to.set(target.x, target.y || 0, target.z || 0);
        node.moveT = 0;
        // Activation cascade: centre -> inner -> outer, 0.8s each.
        node.actStart = now + node.tier * 0.22 + (node.i % 8) * 0.05;
        node.actFrom = node.act;
      }
    });
    if (first) {
      c.linkMeshes.forEach((l) => { l.form = 1; });
    } else {
      c.linkMeshes.forEach((l) => { l.form = 0; });
    }
  };

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const linkUp = new THREE.Vector3(0, 1, 0);
  const linkDir = new THREE.Vector3();
  let hoveredSpark = null;
  const updateHover = () => {
    const c = constellation;
    if (!c || c.static || !c.rect.visible) {
      if (hoveredSpark) { hideTip(); hoveredSpark = null; }
      return;
    }
    ndc.set(pointer.x, pointer.y);
    raycaster.setFromCamera(ndc, camera);
    const pickable = c.nodes.filter((n) => n.mesh.visible);
    const hits = raycaster.intersectObjects(pickable.map((n) => n.mesh), false);
    const hit = hits.length ? pickable[pickable.findIndex((n) => n.mesh === hits[0].object)] : null;
    c.nodes.forEach((n) => { n.hoverTarget = n === hit ? 1 : 0; });
    const spark = hit && hit.spark ? hit : null;
    if (spark !== hoveredSpark) {
      hoveredSpark = spark;
      if (spark) showTip(spark);
      else hideTip();
    } else if (spark) showTip(spark);
  };
  const showTip = (node) => {
    const c = constellation;
    if (!c) return;
    const r = c.rect;
    const x = r.width / 2 + node.pos.x;
    const y = r.height / 2 - node.pos.y;
    c.tip.style.left = `${x.toFixed(0)}px`;
    c.tip.style.top = `${y.toFixed(0)}px`;
    c.tipMsg.textContent = node.spark.message;
    c.tipAuthor.textContent = node.spark.author ? `— ${node.spark.author}` : '';
    c.tipAuthor.hidden = !node.spark.author;
    c.tip.hidden = false;
  };
  const hideTip = () => {
    if (constellation && constellation.tip) constellation.tip.hidden = true;
  };

  const updateConstellation = (dt, t) => {
    const c = constellation;
    if (!c || c.static) return;
    const rect = stageEl.getBoundingClientRect();
    const visible = rect.bottom > 0 && rect.top < h && rect.width > 0;
    c.group.visible = visible;
    c.rect = {
      x: rect.left + rect.width / 2, y: rect.top + rect.height / 2,
      width: rect.width, height: rect.height, visible
    };
    if (!visible) { hideTip(); hoveredSpark = null; return; }

    // Single source of truth: the value story-engine writes on the stage.
    const raw = parseFloat(getComputedStyle(stageEl).getPropertyValue('--story-progress'));
    c.storyProgress = Number.isNaN(raw) ? 0 : Math.min(1, Math.max(0, raw));

    applyStage(Math.round(c.storyProgress * 2), t);

    c.group.position.set(c.rect.x - w / 2, h / 2 - c.rect.y, 0);
    // Parallax depth: gentler on mobile (-40%).
    const parallax = mobile ? 0.6 : 1;
    c.group.position.x += pointer.x * 10 * parallax;
    c.group.position.y += pointer.y * 8 * parallax;
    c.group.rotation.z = Math.sin(t * 0.05) * 0.03 + c.storyProgress * 0.06;

    c.nodes.forEach((node) => {
      if (!node.mesh.visible) return;
      if (node.moveT < 1) {
        node.moveT = Math.min(1, node.moveT + dt / 0.72);
        const e = bez(node.moveT);
        node.pos.lerpVectors(node.from, node.to, e);
      }
      if (node.actFrom >= 0) {
        const k = Math.min(1, Math.max(0, (t - node.actStart) / 0.8));
        node.act = node.actFrom + (1 - node.actFrom) * easeOut(k);
        if (k >= 1) node.actFrom = -1;
      }
      node.hover += (node.hoverTarget - node.hover) * easeFor(0.2, dt);
      const mat = node.mesh.material;
      mat.emissiveIntensity = 0.22 + 0.38 * node.act + 0.3 * node.hover;
      const pulse = c.stage === 2 && node.tier === 0 && node.i === 0
        ? 1 + Math.sin(t * Math.PI * 2 / 1.6) * 0.06 : 1;
      node.mesh.scale.setScalar(
        (node.tier === 0 ? 0.15 : node.tier === 1 ? 0.11 : 0.08) * 60 *
        (1 + 0.15 * node.act) * (1 + 0.15 * node.hover) * pulse
      );
      node.mesh.position.copy(node.pos);
    });

    c.linkMeshes.forEach((l) => {
      const a = c.nodes[l.a];
      const b = c.nodes[l.b];
      const on = a.mesh.visible && b.mesh.visible;
      l.mesh.visible = on;
      if (!on) { l.form = 0; return; }
      // A link forms 0.4s after both of its endpoints are active.
      if (l.form === 0 && a.act > 0.6 && b.act > 0.6) l.form = 0.0001;
      if (l.form > 0 && l.form < 1) l.form = Math.min(1, l.form + dt / 0.4);
      const pulseWave = 0.3 + 0.5 * (0.5 + 0.5 * Math.sin(t * Math.PI));
      l.mesh.material.opacity = pulseWave * l.form;
      if (l.form <= 0) { l.mesh.visible = false; return; }
      const dx = b.pos.x - a.pos.x;
      const dy = b.pos.y - a.pos.y;
      const dz = (b.pos.z || 0) - (a.pos.z || 0);
      const len = Math.max(0.001, Math.sqrt(dx * dx + dy * dy + dz * dz));
      l.mesh.position.set((a.pos.x + b.pos.x) / 2, (a.pos.y + b.pos.y) / 2, ((a.pos.z || 0) + (b.pos.z || 0)) / 2);
      l.mesh.scale.set(1, len, 1);
      linkDir.set(dx, dy, dz).divideScalar(len);
      l.mesh.quaternion.setFromUnitVectors(linkUp, linkDir);
    });

    updateHover();
  };

  // Spark gesture bridge: script.js adds nodes through this contract.
  window.HEAVEN_WORLD = {
    addSpark(message, author) {
      const c = constellation;
      if (!c || c.static || !message) return false;
      const free = c.nodes.filter((n) => !n.spark && n.tier === 2);
      const reuse = free.length ? null : c.nodes.filter((n) => n.spark).sort((x, y) => x.spark.at - y.spark.at)[0];
      const node = free.length ? free[0] : reuse;
      if (!node) return false;
      const angle = Math.random() * Math.PI * 2;
      const r = (c.layout.ringB || 300) + 30 + Math.random() * 50;
      node.spark = { message: String(message).slice(0, 140), author: String(author || '').slice(0, 40), at: Date.now() };
      node.from.copy(node.pos);
      node.to.set(Math.cos(angle) * r, Math.sin(angle) * r * 0.78, 0);
      node.moveT = 0;
      node.actFrom = node.act;
      node.actStart = 0;
      node.mesh.visible = true;
      return true;
    }
  };

  buildConstellation();


  resize();

  const clock = new THREE.Clock();
  let frame = 0;
  let elapsed = 0;
  let lastRender = performance.now();
  const renderGap = mobile ? 1000 / 30 : 0;

  // The pause control sets body[data-ambient-motion-paused]; the world must
  // freeze with the CSS animations instead of drifting on behind them.
  let motionPaused = document.body?.dataset.ambientMotionPaused === 'true';
  const pauseObserver = new MutationObserver(() => {
    motionPaused = document.body.dataset.ambientMotionPaused === 'true';
  });
  pauseObserver.observe(document.body, {
    attributes: true,
    attributeFilter: ['data-ambient-motion-paused']
  });
  const easeFor = (rate, dt) => 1 - Math.pow(1 - rate, dt * 60);
  const orbitTarget = new THREE.Vector3();
  const animate = (now) => {
    frame = requestAnimationFrame(animate);
    if (document.hidden) return;
    if (motionPaused) return;
    const stamp = typeof now === 'number' ? now : performance.now();
    if (renderGap && stamp - lastRender < renderGap) return;
    lastRender = stamp;
    const dt = Math.min(0.05, clock.getDelta());
    elapsed += dt;
    const t = elapsed;
    const slowEase = easeFor(0.03, dt);
    const mediumEase = easeFor(0.08, dt);
    const orbitEase = easeFor(0.16, dt);

    pointer.x += (pointerTarget.x - pointer.x) * easeFor(0.11, dt);
    pointer.y += (pointerTarget.y - pointer.y) * easeFor(0.11, dt);
    scrollY += (scrollTarget - scrollY) * easeFor(0.085, dt);
    const docHeight = Math.max(1, document.documentElement.scrollHeight - h);
    const progress = Math.min(1, Math.max(0, scrollY / docHeight));

    bg.rotation.z = Math.sin(t * 0.05 + progress * Math.PI) * 0.055;
    bg.position.x += (pointer.x * 0.045 - bg.position.x) * slowEase;
    bg.position.y += ((0.5 - progress) * 0.13 - pointer.y * 0.035 - bg.position.y) * slowEase;
    stars.rotation.z = t * 0.004 + progress * 0.1;
    warmStars.rotation.z = -t * 0.003 + progress * 0.14;
    const driftEase = easeFor(0.02, dt);
    auroras.forEach((sprite, i) => {
      sprite.position.x += (Math.sin(t * 0.11 + i * 2.1) * 0.34 - sprite.position.x) * driftEase;
      sprite.position.y += (Math.cos(t * 0.09 + i * 1.7) * 0.26 - sprite.position.y) * driftEase;
    });

    updateAnchors();
    anchors.forEach((group, index) => {
      if (!group.visible) return;
      const data = group.userData;
      const rect = data.rect;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const anchorX = (cx / w) * 2 - 1;
      const anchorY = (cy / h) * 2 - 1;
      const dx = (pointer.x - anchorX) * (w / 2);
      const dy = (pointer.y - anchorY) * (h / 2);
      const distance = Math.hypot(dx, dy);
      const focusTarget = Math.max(0, 1 - distance / (mobile ? 175 : 205));
      const near = focusTarget > 0.5;
      if (near && !data.wasNear && data.focus < 0.35) data.pulse = Math.max(data.pulse, 0.38);
      data.wasNear = near;
      data.focus += (focusTarget - data.focus) * mediumEase;
      data.pulse *= Math.pow(0.93, dt * 60);

      const floatX = pointer.x * 10 + dx * 0.036;
      const floatY = pointer.y * 8 + dy * 0.036;
      const bob = (Math.sin(t * 0.62 + index * 1.3) * 0.72 + Math.sin(t * 0.23 + index * 2.1) * 0.28) * 3.1;
      group.position.set(
        cx - w / 2 + floatX * (1 + data.focus * 0.45),
        h / 2 - cy + floatY * (1 + data.focus * 0.45) + bob,
        0
      );
      const heroScale = data.el.classList.contains('hero-core-anchor') && w < 760 ? 0.62 : 1;
      const breathe = 1 + Math.sin(t * 0.85 + index * 0.7) * 0.016;
      const scale = data.scale * heroScale * breathe *
        (1 + data.focus * (mobile ? 0.08 : 0.13) + data.pulse * 0.22);
      group.scale.setScalar(scale);
      group.rotation.y = Math.sin(t * 0.32 + index) * 0.14 + pointer.x * 0.16 + data.focus * 0.5;
      group.rotation.x = Math.cos(t * 0.27 + index) * 0.08 - pointer.y * 0.13 - data.focus * 0.1;
      group.rotation.z = Math.sin(t * 0.18 + index * 0.7) * 0.035;

      group.children.forEach((child, childIndex) => {
        if (child.userData.spin) {
          child.rotation.z += (0.09 + childIndex * 0.03) * (1 + data.focus) * dt;
        }
        if (child.userData.orbit !== undefined) {
          // Damped, tilted elliptical orbit — no sudden direction changes.
          const o = child.userData.orbit;
          const angle = t * (0.24 + o * 0.055) + o * 2.094;
          const tilt = 0.32 + o * 0.14;
          const elevation = 0.68;
          orbitTarget.set(
            Math.cos(angle) * 1.02,
            Math.sin(angle) * elevation * Math.cos(tilt),
            Math.sin(angle) * elevation * Math.sin(tilt)
          );
          child.position.lerp(orbitTarget, orbitEase);
        }
      });
      if (data.type === 'core') group.rotation.y += progress * 0.3;
    });

    updateConstellation(dt, t);

    bgRenderer.render(bgScene, camera);
    if (visibleModels || constellation) modelRenderer.render(modelScene, camera);
  };

  const onContextLost = (event) => {
    event.preventDefault();
    setFallback();
    cancelAnimationFrame(frame);
  };
  bgRenderer.domElement.addEventListener('webglcontextlost', onContextLost, { once: true });
  modelRenderer.domElement.addEventListener('webglcontextlost', onContextLost, { once: true });

  hosts.forEach((el) => el.classList.add('is-ready'));
  animate();

  const dispose = () => {
    cancelAnimationFrame(frame);
    pauseObserver.disconnect();
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointerout', onPointerOut);
    window.removeEventListener('resize', resize);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('heaven:layout', queueMeasure);
    bodyObserver?.disconnect();
    disposables.forEach((resource) => resource.dispose?.());
    [bgRenderer, modelRenderer].forEach((r) => {
      r.dispose();
      if (r.domElement.parentNode) r.domElement.parentNode.removeChild(r.domElement);
    });
  };
  window.addEventListener('pagehide', dispose, { once: true });
}
