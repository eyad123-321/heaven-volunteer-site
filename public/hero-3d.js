/**
 * HEAVEN — hero 3D centerpiece.
 * A calm WebGL halo behind the glass emblem: a soft lime core, two tilted
 * rings and a slow particle field. The halo follows the opening story's
 * progress and a light pointer parallax, pauses when the hero is off-screen
 * or the tab is hidden, and steps aside quietly when WebGL or reduced motion
 * means the CSS emblem should stay alone. Loaded on idle after first paint
 * by script.js, so it never blocks the first render.
 */
import * as THREE from './vendor/three.module.min.js';

const LIME = 0xc9ef78;
const LIME_SOFT = 0xd7f0a8;
const IVORY = 0xf2f5eb;

export function initHero3d() {
  const stage = document.getElementById('hero-stage');
  const layer = document.getElementById('hero-3d');
  if (!stage || !layer || layer.dataset.ready === '1') return;
  layer.dataset.ready = '1';

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !window.WebGLRenderingContext) return;

  const isPhone = window.matchMedia('(max-width: 640px)').matches;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isPhone,
      alpha: true,
      powerPreference: 'low-power'
    });
  } catch (_) {
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isPhone ? 1.25 : 1.75));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = 'hero-3d-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  layer.appendChild(renderer.domElement);

  let stopped = false;
  let frame = 0;
  let onScreen = true;
  let pageHidden = document.hidden;
  const clock = new THREE.Clock();

  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    renderer.dispose();
    renderer.domElement.remove();
    layer.classList.remove('is-ready');
  };

  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    stop();
  });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
  camera.position.set(0, 0, 10);

  const halo = new THREE.Group();
  scene.add(halo);

  const haloRadius = 1.7;

  // Soft core: a shaded low-poly heart of light plus an additive glow sprite.
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.52, 2),
    new THREE.MeshStandardMaterial({
      color: LIME,
      emissive: LIME,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.1,
      flatShading: true,
      transparent: true,
      opacity: 0.85
    })
  );
  halo.add(core);

  const glowTexture = (() => {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(214, 244, 158, 0.55)');
    gradient.addColorStop(0.35, 'rgba(201, 239, 120, 0.22)');
    gradient.addColorStop(1, 'rgba(201, 239, 120, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  })();

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  glow.scale.setScalar(4.6);
  halo.add(glow);

  const ringMaterial = (color, opacity) => new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false
  });

  const ringOne = new THREE.Mesh(
    new THREE.TorusGeometry(haloRadius, 0.012, 8, 140),
    ringMaterial(IVORY, 0.34)
  );
  ringOne.rotation.set(Math.PI / 2.35, 0.22, 0);

  const ringTwo = new THREE.Mesh(
    new THREE.TorusGeometry(haloRadius * 1.22, 0.008, 8, 140),
    ringMaterial(LIME_SOFT, 0.2)
  );
  ringTwo.rotation.set(Math.PI / 1.85, -0.4, 0.5);

  halo.add(ringOne, ringTwo);

  // A sparse particle field drifting on a shell around the core.
  const particleCount = isPhone ? 150 : 340;
  const positions = new Float32Array(particleCount * 3);
  const colors = new Float32Array(particleCount * 3);
  const lime = new THREE.Color(LIME_SOFT);
  const ivory = new THREE.Color(IVORY);
  for (let i = 0; i < particleCount; i += 1) {
    const radius = haloRadius * (0.68 + Math.random() * 0.85);
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.cos(phi) * 0.72;
    positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    const tint = Math.random() > 0.5 ? lime : ivory;
    colors[i * 3] = tint.r;
    colors[i * 3 + 1] = tint.g;
    colors[i * 3 + 2] = tint.b;
  }
  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  particleGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const particles = new THREE.Points(particleGeometry, new THREE.PointsMaterial({
    size: isPhone ? 0.035 : 0.028,
    vertexColors: true,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true
  }));
  halo.add(particles);

  scene.add(new THREE.AmbientLight(0xf2f5eb, 0.7));
  const keyLight = new THREE.PointLight(LIME, 14, 20);
  keyLight.position.set(2.4, 2.2, 3.4);
  scene.add(keyLight);

  // On phones the emblem sits behind the copy at low opacity; keep the halo
  // equally quiet so the story text keeps its contrast.
  if (isPhone) {
    glow.material.opacity = 0.65;
    particles.material.opacity = 0.45;
    ringOne.material.opacity = 0.2;
    ringTwo.material.opacity = 0.12;
  }

  const emblem = stage.querySelector('.hero-emblem');
  const readProgress = () => {
    const value = parseFloat(stage.style.getPropertyValue('--story-progress'));
    return Number.isFinite(value) ? value : 0;
  };

  // Frame the halo on the emblem: its centre in NDC mapped back to the
  // camera's focal plane, sized relative to the emblem's on-screen width.
  const place = () => {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    const focalHeight = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    if (emblem) {
      const bounds = emblem.getBoundingClientRect();
      const stageBounds = stage.getBoundingClientRect();
      const ndcX = (((bounds.left + bounds.width / 2) - stageBounds.left) / stageBounds.width) * 2 - 1;
      const ndcY = -(((bounds.top + bounds.height / 2) - stageBounds.top) / stageBounds.height) * 2 + 1;
      halo.position.x = (ndcX * focalHeight * camera.aspect) / 2;
      halo.position.y = (ndcY * focalHeight) / 2;
      const emblemWorld = bounds.width * (focalHeight / stageBounds.height);
      halo.scale.setScalar((emblemWorld * 0.58) / haloRadius);
    } else {
      halo.position.set(focalHeight * camera.aspect * 0.24, 0, 0);
      halo.scale.setScalar((focalHeight * 0.24) / haloRadius);
    }
  };

  // Pointer parallax with the same eased, material feel as the story engine.
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  if (window.matchMedia('(pointer: fine)').matches) {
    stage.addEventListener('pointermove', (event) => {
      const bounds = stage.getBoundingClientRect();
      pointer.tx = (((event.clientX - bounds.left) / Math.max(bounds.width, 1)) - 0.5) * 0.5;
      pointer.ty = (((event.clientY - bounds.top) / Math.max(bounds.height, 1)) - 0.5) * -0.34;
    }, { passive: true });
    stage.addEventListener('pointerleave', () => {
      pointer.tx = 0;
      pointer.ty = 0;
    }, { passive: true });
  }

  const animate = () => {
    frame = requestAnimationFrame(animate);
    const time = clock.getElapsedTime();
    const progress = readProgress();

    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;
    camera.position.x = pointer.x;
    camera.position.y = pointer.y;
    camera.lookAt(0, 0, 0);

    const breath = 1 + Math.sin(time * 0.5) * 0.02 + Math.sin(progress * Math.PI) * 0.03;
    core.scale.setScalar(breath);
    glow.scale.setScalar(4.6 * (1 + Math.sin(time * 0.5 + 1.2) * 0.04));
    core.material.emissiveIntensity = 0.5 + Math.sin(time * 0.5) * 0.08 + progress * 0.12;

    ringOne.rotation.z = time * 0.06 + progress * 0.5;
    ringOne.rotation.x = Math.PI / 2.35 + progress * 0.18;
    ringTwo.rotation.z = -time * 0.045 - progress * 0.36;
    ringTwo.rotation.y = -0.4 + progress * 0.24;

    particles.rotation.y = time * 0.035 + progress * 0.9;
    particles.rotation.x = Math.sin(time * 0.11) * 0.05;

    renderer.render(scene, camera);
    if (!layer.classList.contains('is-ready')) layer.classList.add('is-ready');
  };

  const setRunning = (run) => {
    if (stopped) return;
    onScreen = run;
    if (run && !pageHidden && !frame) {
      clock.getDelta();
      animate();
    } else if ((!run || pageHidden) && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };

  const observer = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
        setRunning(entries.some((entry) => entry.isIntersecting));
      }, { threshold: 0.02 })
    : null;
  if (observer) observer.observe(stage);

  document.addEventListener('visibilitychange', () => {
    pageHidden = document.hidden;
    setRunning(onScreen);
  });

  if ('ResizeObserver' in window) {
    new ResizeObserver(place).observe(stage);
  } else {
    window.addEventListener('resize', place, { passive: true });
  }

  place();
  animate();
  window.addEventListener('load', place, { once: true });
}
