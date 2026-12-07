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
  const setFallback = () => hosts.forEach((el) => {
    el.classList.add('is-fallback');
    if (el.dataset.fallbackGalaxy === '1') return;
    el.dataset.fallbackGalaxy = '1';
    // Static hint of the galaxy: one tilted elliptical orbit line and one
    // four-point sparkle, taken from the logo. No motion, ever.
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 600 600');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;';
    const ellipse = document.createElementNS(NS, 'ellipse');
    ellipse.setAttribute('cx', '300');
    ellipse.setAttribute('cy', '310');
    ellipse.setAttribute('rx', '284');
    ellipse.setAttribute('ry', '104');
    ellipse.setAttribute('transform', 'rotate(-14 300 310)');
    ellipse.setAttribute('fill', 'none');
    ellipse.setAttribute('stroke', 'rgba(242, 196, 107, 0.28)');
    ellipse.setAttribute('stroke-width', '1');
    svg.appendChild(ellipse);
    const sparkle = document.createElementNS(NS, 'path');
    sparkle.setAttribute('d', 'M472 132 C476 170 485 179 523 183 C485 187 476 196 472 234 C468 196 459 187 421 183 C459 179 468 170 472 132 Z');
    sparkle.setAttribute('fill', 'rgba(242, 196, 107, 0.5)');
    svg.appendChild(sparkle);
    el.appendChild(svg);
  });

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !window.WebGLRenderingContext) {
    setFallback();
    return;
  }

  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const mobile = coarse || Math.min(window.innerWidth, window.innerHeight) < 700;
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
  let w = Math.max(1, window.innerWidth);
  let h = Math.max(1, window.innerHeight);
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
  // Calm galaxy: the random starfield is gone. Stars drift along two to three
  // tilted elliptical orbit bands, echoing the logo's orbit ellipse. Per-star
  // orbit parameters live in typed arrays; positions are rewritten on the CPU
  // each frame but each band is still a single THREE.Points draw call.
  const galaxy = new THREE.Group();
  galaxy.rotation.set(0.52, -0.16, 0.06);
  bg.add(galaxy);
  const BAND_DEFS = [
    { count: mobile ? 110 : 300, radius: 0.97, squash: 0.36, speed: 0.05, spread: 0.055, color: 0xdff2ff, size: 1.6, opacity: 0.5 },
    { count: mobile ? 90 : 240, radius: 0.76, squash: 0.31, speed: -0.037, spread: 0.045, color: 0xf2c46b, size: 1.9, opacity: 0.4 },
    { count: mobile ? 60 : 180, radius: 0.56, squash: 0.27, speed: 0.026, spread: 0.04, color: 0xdff2ff, size: 1.4, opacity: 0.34 }
  ];
  const bands = BAND_DEFS.map((def) => {
    const count = def.count;
    const positions = new Float32Array(count * 3);
    const params = new Float32Array(count * 4); // angle0, angular speed, a, b
    for (let i = 0; i < count; i++) {
      const a = def.radius * (1 + (Math.random() - 0.5) * 2 * def.spread);
      const b = a * def.squash * (1 + (Math.random() - 0.5) * def.spread);
      params[i * 4] = Math.random() * Math.PI * 2;
      params[i * 4 + 1] = def.speed * (0.7 + Math.random() * 0.6);
      params[i * 4 + 2] = a;
      params[i * 4 + 3] = b;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.08;
    }
    const geometry = track(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = track(new THREE.PointsMaterial({
      color: def.color, size: def.size, transparent: true, opacity: def.opacity,
      depthWrite: false, sizeAttenuation: false, blending: THREE.AdditiveBlending
    }));
    const points = new THREE.Points(geometry, material);
    points.userData = { params, positions };
    galaxy.add(points);
    return points;
  });
  const updateGalaxy = (t) => {
    bands.forEach((points) => {
      const { params, positions } = points.userData;
      const count = params.length / 4;
      for (let i = 0; i < count; i++) {
        const angle = params[i * 4] + t * params[i * 4 + 1];
        positions[i * 3] = Math.cos(angle) * params[i * 4 + 2];
        positions[i * 3 + 1] = Math.sin(angle) * params[i * 4 + 3];
      }
      points.geometry.attributes.position.needsUpdate = true;
    });
  };

  // Four-point sparkle stars, the logo's shape: long vertical points, drawn
  // once into a small canvas texture. They only twinkle in opacity and scale.
  const sparkleCanvas = document.createElement('canvas');
  sparkleCanvas.width = 128;
  sparkleCanvas.height = 128;
  const sparkleCtx = sparkleCanvas.getContext('2d');
  if (sparkleCtx) {
    sparkleCtx.translate(64, 64);
    const grad = sparkleCtx.createRadialGradient(0, 0, 0, 0, 0, 62);
    grad.addColorStop(0, 'rgba(255, 250, 235, 0.95)');
    grad.addColorStop(0.25, 'rgba(242, 196, 107, 0.55)');
    grad.addColorStop(1, 'rgba(242, 196, 107, 0)');
    sparkleCtx.fillStyle = grad;
    sparkleCtx.beginPath();
    sparkleCtx.moveTo(0, -62);
    sparkleCtx.quadraticCurveTo(4, -8, 26, 0);
    sparkleCtx.quadraticCurveTo(4, 8, 0, 62);
    sparkleCtx.quadraticCurveTo(-4, 8, -26, 0);
    sparkleCtx.quadraticCurveTo(-4, -8, 0, -62);
    sparkleCtx.fill();
  }
  const sparkleTexture = track(new THREE.CanvasTexture(sparkleCanvas));
  const sparkles = [];
  [
    { x: 0.52, y: 0.4, z: 0.1, scale: 0.085, phase: 0, speed: 0.5, tint: 0xf2c46b },
    { x: -0.6, y: 0.18, z: 0.05, scale: 0.055, phase: 2.1, speed: 0.38, tint: 0xfff4d8 },
    { x: 0.2, y: -0.42, z: 0, scale: 0.045, phase: 4.2, speed: 0.44, tint: 0xf2c46b },
    { x: -0.18, y: 0.62, z: 0.08, scale: 0.06, phase: 1.2, speed: 0.32, tint: 0xdff2ff }
  ].forEach((def) => {
    const material = track(new THREE.SpriteMaterial({
      map: sparkleTexture, color: def.tint, transparent: true, opacity: 0.75,
      depthWrite: false, blending: THREE.AdditiveBlending
    }));
    const sprite = new THREE.Sprite(material);
    sprite.position.set(def.x, def.y, def.z);
    sprite.scale.setScalar(def.scale);
    sprite.userData = def;
    bg.add(sprite);
    sparkles.push(sprite);
  });
  const updateSparkles = (t) => {
    sparkles.forEach((sprite) => {
      const d = sprite.userData;
      sprite.material.opacity = 0.72 + Math.sin(t * d.speed + d.phase) * 0.26;
      const s = d.scale * (0.9 + Math.sin(t * d.speed + d.phase) * 0.1);
      sprite.scale.set(s, s, 1);
    });
  };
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

  resize();

  const clock = new THREE.Clock();
  let frame = 0;
  let elapsed = 0;
  let lastRender = performance.now();
  const renderGap = mobile ? 1000 / 30 : 0;
  const easeFor = (rate, dt) => 1 - Math.pow(1 - rate, dt * 60);
  const orbitTarget = new THREE.Vector3();
  const animate = (now) => {
    frame = requestAnimationFrame(animate);
    if (document.hidden) return;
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
    updateGalaxy(t);
    updateSparkles(t);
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

    bgRenderer.render(bgScene, camera);
    if (visibleModels) modelRenderer.render(modelScene, camera);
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
