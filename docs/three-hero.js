/**
 * HEAVEN — cinematic hero scene
 * A low-poly glowing heart with orbiting light and particles.
 * Loaded only on capable desktop/tablet devices; CSS fallback stays on phones.
 */
import * as THREE from './vendor/three.module.min.js';

export function initHero3D(stage) {
  if (!stage || stage.dataset.ready === '1') return;
  stage.dataset.ready = '1';

  const art = stage.closest('.hero-art');
  const fallback = () => {
    stage.classList.add('is-fallback');
    stage.classList.remove('is-ready');
  };

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    fallback();
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.domElement.className = 'hero-3d-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(0, 0.1, 5.3);

  const world = new THREE.Group();
  scene.add(world);

  // Lighting: base navy fill, white key, gold warmth, blue depth.
  scene.add(new THREE.AmbientLight(0x9dc8f2, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 2.1);
  key.position.set(3, 4, 5);
  scene.add(key);
  const goldLight = new THREE.PointLight(0xf2c46b, 16, 14);
  goldLight.position.set(-3, -1, 3);
  scene.add(goldLight);
  const blueLight = new THREE.PointLight(0x4fb3ee, 12, 14);
  blueLight.position.set(3, 2, 2);
  scene.add(blueLight);

  // Purposeful symbol: a heart for the people HEAVEN visits.
  const shape = new THREE.Shape();
  shape.moveTo(0, -1);
  shape.bezierCurveTo(0, -1, -1.2, -0.2, -1.2, 0.6);
  shape.bezierCurveTo(-1.2, 1.3, -0.4, 1.5, 0, 0.9);
  shape.bezierCurveTo(0.4, 1.5, 1.2, 1.3, 1.2, 0.6);
  shape.bezierCurveTo(1.2, -0.2, 0, -1, 0, -1);

  const heartGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelSegments: 4,
    bevelSize: 0.09,
    bevelThickness: 0.09,
    curveSegments: 24,
    steps: 1
  });
  heartGeo.center();

  const heartMat = new THREE.MeshStandardMaterial({
    color: 0x0d2b50,
    metalness: 0.45,
    roughness: 0.28,
    emissive: 0x123c68,
    emissiveIntensity: 0.45
  });
  const heart = new THREE.Mesh(heartGeo, heartMat);
  heart.scale.setScalar(1.18);
  world.add(heart);

  const edgeGeo = new THREE.EdgesGeometry(heartGeo, 28);
  const edgeMat = new THREE.LineBasicMaterial({
    color: 0xf2c46b,
    transparent: true,
    opacity: 0.55
  });
  heart.add(new THREE.LineSegments(edgeGeo, edgeMat));

  // Soft halo without post-processing — cheap and gentle on the eye.
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const ctx = glowCanvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(242,196,107,0.55)');
  grad.addColorStop(0.4, 'rgba(79,179,238,0.18)');
  grad.addColorStop(1, 'rgba(79,179,238,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const glowTexture = new THREE.CanvasTexture(glowCanvas);
  const haloMat = new THREE.SpriteMaterial({
    map: glowTexture,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const halo = new THREE.Sprite(haloMat);
  halo.scale.set(4.6, 4.6, 1);
  halo.position.z = -0.9;
  world.add(halo);

  // Particle field: many small acts of kindness becoming one warm presence.
  const count = 360;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const radius = 1.45 + Math.random() * 1.15;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta) * 0.72;
    positions[i * 3 + 2] = radius * Math.cos(phi) * 0.55;
  }
  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const particleMat = new THREE.PointsMaterial({
    color: 0xf2c46b,
    size: 0.035,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const particles = new THREE.Points(particleGeo, particleMat);
  world.add(particles);

  // Orbiting rings and light nodes: volunteers connected around one mission.
  const ringGeo = new THREE.TorusGeometry(1.62, 0.009, 6, 120);
  const ringMatGold = new THREE.MeshBasicMaterial({
    color: 0xf2c46b,
    transparent: true,
    opacity: 0.42
  });
  const ringMatBlue = new THREE.MeshBasicMaterial({
    color: 0x4fb3ee,
    transparent: true,
    opacity: 0.32
  });
  const rings = [
    new THREE.Mesh(ringGeo, ringMatGold),
    new THREE.Mesh(ringGeo, ringMatBlue),
    new THREE.Mesh(ringGeo, ringMatGold)
  ];
  rings[0].rotation.set(1.15, 0.2, 0);
  rings[1].rotation.set(0.55, 0.9, 0.5);
  rings[2].rotation.set(1.5, -0.5, -0.3);
  rings.forEach(ring => world.add(ring));

  const nodeGeo = new THREE.SphereGeometry(0.045, 12, 12);
  const nodes = [
    new THREE.Mesh(nodeGeo, new THREE.MeshBasicMaterial({ color: 0xf2c46b })),
    new THREE.Mesh(nodeGeo, new THREE.MeshBasicMaterial({ color: 0x4fb3ee })),
    new THREE.Mesh(nodeGeo, new THREE.MeshBasicMaterial({ color: 0xf2c46b }))
  ];
  nodes.forEach(node => world.add(node));

  const resize = () => {
    const width = Math.max(1, stage.clientWidth);
    const height = Math.max(1, stage.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  resize();

  let resizeObserver = null;
  if ('ResizeObserver' in window) {
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
  } else {
    window.addEventListener('resize', resize, { passive: true });
  }

  const pointer = { x: 0, y: 0 };
  const onPointer = (event) => {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
  };
  window.addEventListener('pointermove', onPointer, { passive: true });

  let visible = true;
  let intersectionObserver = null;
  if ('IntersectionObserver' in window) {
    intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    }, { threshold: 0.05 });
    intersectionObserver.observe(stage);
  }

  const clock = new THREE.Clock();
  let frame = 0;
  const animate = () => {
    frame = requestAnimationFrame(animate);
    if (!visible || document.hidden) return;
    const t = clock.getElapsedTime();

    world.rotation.y = Math.sin(t * 0.32) * 0.16 + pointer.x * 0.12;
    world.rotation.x = Math.sin(t * 0.24) * 0.07 - pointer.y * 0.09;
    world.position.y = Math.sin(t * 1.05) * 0.045;
    heart.rotation.z = Math.sin(t * 0.42) * 0.035;
    particles.rotation.y = t * 0.045;
    rings.forEach((ring, i) => {
      ring.rotation.z += 0.0015 + i * 0.0006;
    });
    nodes.forEach((node, i) => {
      const a = t * (0.35 + i * 0.08) + i * 2.1;
      node.position.set(Math.cos(a) * 1.62, Math.sin(a) * 1.05, Math.sin(a * 1.3) * 0.4);
    });

    camera.position.x += (pointer.x * 0.22 - camera.position.x) * 0.045;
    camera.position.y += (0.1 - pointer.y * 0.16 - camera.position.y) * 0.045;
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
  };

  renderer.domElement.addEventListener('webglcontextlost', fallback, { once: true });
  stage.classList.add('is-ready');
  if (art) art.classList.add('has-3d');
  animate();

  const dispose = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('pointermove', onPointer);
    if (resizeObserver) resizeObserver.disconnect();
    else window.removeEventListener('resize', resize);
    if (intersectionObserver) intersectionObserver.disconnect();
    heartGeo.dispose();
    heartMat.dispose();
    edgeGeo.dispose();
    edgeMat.dispose();
    glowTexture.dispose();
    haloMat.dispose();
    particleGeo.dispose();
    particleMat.dispose();
    ringGeo.dispose();
    ringMatGold.dispose();
    ringMatBlue.dispose();
    nodeGeo.dispose();
    nodes.forEach(node => node.material.dispose());
    renderer.dispose();
  };
  window.addEventListener('pagehide', dispose, { once: true });
}
