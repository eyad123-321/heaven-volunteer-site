/**
 * HEAVEN — 3D Motion Integration
 * 
 * This module integrates the motion system with the existing heaven-world.js
 * 3D experience. It enhances the 3D world with smooth camera movements,
 * parallax effects, and synchronized animations while preserving all
 * existing functionality and respecting reduced-motion preferences.
 * 
 * Usage:
 *   Import this after heaven-world.js and motion-system.js
 *   Call init3DMotion() after the world is initialized
 * 
 * Dependencies:
 *   - THREE.js (already loaded)
 *   - heaven-world.js (already loaded)
 *   - motion-system.js (loaded before this)
 */

import * as THREE from './vendor/three.module.min.js';
import { initWorld } from './heaven-world.js';
import { create3DExperience, Easing } from './motion-system.js';

/**
 * Enhanced 3D world with motion system integration
 */
let motionExperience = null;
let worldContainer = null;

/**
 * Initialize 3D motion system
 * @param {HTMLElement} container - The world container element
 * @param {Object} options - Configuration options
 */
export function init3DMotion(container, options = {}) {
  if (!container || motionExperience) return;
  
  worldContainer = container;
  
  // Get the existing world's camera and scene
  // The heaven-world.js creates these internally, so we need to access them
  // through the world initialization
  
  // Wait for the world to be ready
  const checkWorldReady = () => {
    const bgCanvas = container.querySelector('canvas');
    if (!bgCanvas) {
      // World not ready yet, retry
      setTimeout(checkWorldReady, 100);
      return;
    }
    
    // World is ready, but we need to access the Three.js objects
    // Since heaven-world.js creates them internally, we'll create our own
    // camera and scene for motion effects, or we'll enhance the existing ones
    
    // For now, let's create a motion experience that works alongside
    // the existing world
    createMotionExperience(container, options);
  };
  
  // Start checking
  checkWorldReady();
}

/**
 * Create the motion experience
 * @param {HTMLElement} container
 * @param {Object} options
 */
function createMotionExperience(container, options = {}) {
  // Configuration with defaults
  const config = {
    // Camera movement settings
    cameraScrollEnabled: options.cameraScrollEnabled !== false,
    startScroll: options.startScroll || 0,
    endScroll: options.endScroll || document.documentElement.scrollHeight,
    startPosition: options.startPosition || new THREE.Vector3(0, 0, 1000),
    endPosition: options.endPosition || new THREE.Vector3(0, -200, 800),
    startLookAt: options.startLookAt || new THREE.Vector3(0, 0, 0),
    endLookAt: options.endLookAt || new THREE.Vector3(0, -100, 0),
    
    // Parallax settings
    parallaxEnabled: options.parallaxEnabled !== false,
    parallaxDepths: options.parallaxDepths || [0.5, 1.0, 1.5, 2.0],
    
    // Pointer depth settings
    pointerDepthEnabled: options.pointerDepthEnabled !== false,
    pointerIntensity: options.pointerIntensity || 0.02,
    
    // Performance settings
    fps: options.fps || 60,
    throttle: options.throttle || 16
  };
  
  // Create a camera for motion effects
  // This will be used alongside the existing orthographic camera
  const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 3000);
  camera.position.copy(config.startPosition);
  camera.lookAt(config.startLookAt);
  
  // Create a scene for motion elements
  const motionScene = new THREE.Scene();
  
  // Create renderer for motion effects
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.cssText = 'position: fixed; top: 0; left: 0; pointer-events: none; z-index: 0;';
  
  // Insert renderer after the existing world canvases
  const existingCanvases = container.querySelectorAll('canvas');
  if (existingCanvases.length > 0) {
    const lastCanvas = existingCanvases[existingCanvases.length - 1];
    container.insertBefore(renderer.domElement, lastCanvas.nextSibling);
  } else {
    container.appendChild(renderer.domElement);
  }
  
  // Create motion experience
  motionExperience = create3DExperience(motionScene, camera, {
    controller: {
      fps: config.fps,
      throttle: config.throttle
    },
    startScroll: config.startScroll,
    endScroll: config.endScroll,
    startPosition: config.startPosition,
    endPosition: config.endPosition,
    startLookAt: config.startLookAt,
    endLookAt: config.endLookAt,
    cameraScrollEnabled: config.cameraScrollEnabled,
    parallaxEnabled: config.parallaxEnabled,
    parallaxDepths: config.parallaxDepths,
    pointerDepthEnabled: config.pointerDepthEnabled,
    pointerIntensity: config.pointerIntensity
  });
  
  // Add motion objects to the scene
  // These will be animated by the motion system
  const motionObjects = createMotionObjects(motionScene, config);
  
  // Update parallax objects
  motionExperience.scrollParallax.objects = motionObjects;
  
  // Handle resize
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }, { passive: true });
  
  // Animation loop
  let frameId = null;
  const clock = new THREE.Clock();
  
  const animate = () => {
    frameId = requestAnimationFrame(animate);
    
    if (document.hidden) return;
    
    // Update motion objects
    const elapsed = clock.getDelta();
    updateMotionObjects(motionObjects, elapsed);
    
    // Render motion scene
    renderer.render(motionScene, camera);
  };
  
  animate();
  
  // Cleanup
  const originalDispose = motionExperience.destroy;
  motionExperience.destroy = () => {
    if (frameId) {
      cancelAnimationFrame(frameId);
      frameId = null;
    }
    
    // Remove renderer
    if (renderer.domElement.parentNode) {
      renderer.domElement.parentNode.removeChild(renderer.domElement);
    }
    
    renderer.dispose();
    
    // Call original destroy
    originalDispose();
    
    motionExperience = null;
  };
  
  return motionExperience;
}

/**
 * Create motion objects (particles, shapes, etc.)
 * @param {THREE.Scene} scene
 * @param {Object} config
 * @returns {Array}
 */
function createMotionObjects(scene, config) {
  const objects = [];
  
  // Create ambient particles
  const particleCount = 200;
  const particles = new THREE.BufferGeometry();
  const positions = new Float32Array(particleCount * 3);
  const colors = new Float32Array(particleCount * 3);
  
  const colorPalettes = [
    { r: 201/255, g: 239/255, b: 120/255 },  // champagne
    { r: 217/255, g: 242/255, b: 177/255 },  // light green
    { r: 242/255, g: 196/255, b: 107/255 },  // gold
    { r: 79/255, g: 179/255, b: 238/255 }    // blue
  ];
  
  for (let i = 0; i < particleCount; i++) {
    const i3 = i * 3;
    
    // Position
    positions[i3] = (Math.random() - 0.5) * 2000;
    positions[i3 + 1] = (Math.random() - 0.5) * 2000;
    positions[i3 + 2] = (Math.random() - 0.5) * 1000;
    
    // Color
    const palette = colorPalettes[Math.floor(Math.random() * colorPalettes.length)];
    colors[i3] = palette.r;
    colors[i3 + 1] = palette.g;
    colors[i3 + 2] = palette.b;
  }
  
  particles.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  particles.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  
  const particleMaterial = new THREE.PointsMaterial({
    size: 2,
    vertexColors: true,
    transparent: true,
    opacity: 0.6,
    sizeAttenuation: true
  });
  
  const particleSystem = new THREE.Points(particles, particleMaterial);
  scene.add(particleSystem);
  objects.push(particleSystem);
  
  // Create floating geometry shapes
  const geometries = [
    new THREE.IcosahedronGeometry(20, 0),
    new THREE.OctahedronGeometry(25, 0),
    new THREE.TetrahedronGeometry(18, 0),
    new THREE.TorusGeometry(22, 3, 8, 48)
  ];
  
  const materials = [
    new THREE.MeshStandardMaterial({
      color: 0xf2c46b,
      metalness: 0.6,
      roughness: 0.3,
      emissive: 0xf2c46b,
      emissiveIntensity: 0.2
    }),
    new THREE.MeshStandardMaterial({
      color: 0x4fb3ee,
      metalness: 0.5,
      roughness: 0.4,
      emissive: 0x2479c9,
      emissiveIntensity: 0.2
    }),
    new THREE.MeshStandardMaterial({
      color: 0xdff2ff,
      metalness: 0.4,
      roughness: 0.5,
      emissive: 0x8fc9f5,
      emissiveIntensity: 0.15
    }),
    new THREE.MeshStandardMaterial({
      color: 0xe6d7b8,
      metalness: 0.3,
      roughness: 0.6,
      emissive: 0xc2ab82,
      emissiveIntensity: 0.18
    })
  ];
  
  // Create multiple floating objects
  for (let i = 0; i < 8; i++) {
    const geometry = geometries[Math.floor(Math.random() * geometries.length)];
    const material = materials[Math.floor(Math.random() * materials.length)];
    
    const mesh = new THREE.Mesh(geometry, material);
    
    // Random position
    mesh.position.set(
      (Math.random() - 0.5) * 800,
      (Math.random() - 0.5) * 800,
      (Math.random() - 0.5) * 400
    );
    
    // Random rotation
    mesh.rotation.set(
      Math.random() * Math.PI,
      Math.random() * Math.PI,
      Math.random() * Math.PI
    );
    
    // Random scale
    const scale = 0.3 + Math.random() * 0.7;
    mesh.scale.set(scale, scale, scale);
    
    // Store animation properties
    mesh.userData = {
      floatSpeed: 0.5 + Math.random() * 1.5,
      floatAmount: 20 + Math.random() * 30,
      rotateSpeed: 0.01 + Math.random() * 0.05,
      rotateAxis: new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5
      ).normalize(),
      originalPosition: mesh.position.clone(),
      parallaxDepth: 0.5 + Math.random() * 1.5
    };
    
    scene.add(mesh);
    objects.push(mesh);
  }
  
  // Create light points
  for (let i = 0; i < 3; i++) {
    const light = new THREE.PointLight(0xf2c46b, 2, 500);
    light.position.set(
      (Math.random() - 0.5) * 600,
      (Math.random() - 0.5) * 600,
      (Math.random() - 0.5) * 300
    );
    scene.add(light);
    
    // Add a helper sphere for visualization
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(5, 16, 8),
      new THREE.MeshBasicMaterial({ color: 0xf2c46b, transparent: true, opacity: 0.3 })
    );
    sphere.position.copy(light.position);
    scene.add(sphere);
    objects.push(sphere);
  }
  
  return objects;
}

/**
 * Update motion objects animation
 * @param {Array} objects
 * @param {number} delta
 */
function updateMotionObjects(objects, delta) {
  if (!motionExperience || motionExperience.controller.reducedMotion) {
    // Reset objects to original positions when motion is reduced
    for (const obj of objects) {
      if (obj.userData && obj.userData.originalPosition) {
        obj.position.copy(obj.userData.originalPosition);
        obj.rotation.set(0, 0, 0);
      }
    }
    return;
  }
  
  const time = performance.now() * 0.001;
  
  for (const obj of objects) {
    if (!obj.userData) continue;
    
    const data = obj.userData;
    
    // Floating animation
    if (data.floatAmount) {
      obj.position.y = data.originalPosition.y + 
        Math.sin(time * data.floatSpeed) * data.floatAmount;
    }
    
    // Rotation animation
    if (data.rotateSpeed && data.rotateAxis) {
      obj.rotation.x += data.rotateAxis.x * data.rotateSpeed * delta;
      obj.rotation.y += data.rotateAxis.y * data.rotateSpeed * delta;
      obj.rotation.z += data.rotateAxis.z * data.rotateSpeed * delta;
    }
    
    // Additional parallax based on scroll
    if (data.parallaxDepth && motionExperience.controller.scrollY) {
      const scrollProgress = motionExperience.controller.scrollY / 
        (document.documentElement.scrollHeight - window.innerHeight);
      obj.position.y += Math.sin(scrollProgress * Math.PI) * data.parallaxDepth * 10;
    }
  }
}

/**
 * Create scroll-triggered hero 3D animations
 * @param {Object} options
 * @returns {Object}
 */
export function createHero3DAnimations(options = {}) {
  const animations = [];
  
  // Hero camera animation
  const heroCameraAnim = motionExperience?.scrollCamera;
  if (heroCameraAnim) {
    animations.push({
      type: 'camera',
      animation: heroCameraAnim,
      startScroll: 0,
      endScroll: window.innerHeight * 2
    });
  }
  
  // Hero parallax animation
  const heroParallaxAnim = motionExperience?.scrollParallax;
  if (heroParallaxAnim) {
    animations.push({
      type: 'parallax',
      animation: heroParallaxAnim,
      startScroll: 0,
      endScroll: window.innerHeight * 2
    });
  }
  
  return {
    animations,
    update: (scrollY) => {
      for (const anim of animations) {
        if (scrollY >= anim.startScroll && scrollY <= anim.endScroll) {
          const progress = (scrollY - anim.startScroll) / (anim.endScroll - anim.startScroll);
          if (anim.type === 'camera' && anim.animation._update) {
            anim.animation._update(progress);
          }
        }
      }
    }
  };
}

/**
 * Enhanced background with motion system
 * @param {HTMLElement} container
 * @param {Object} options
 */
export function initEnhancedBackground(container, options = {}) {
  // This is an alternative to background-engine.js
  // that uses the motion system
  
  if (motionExperience) {
    // Already initialized
    return motionExperience;
  }
  
  return init3DMotion(container, {
    cameraScrollEnabled: true,
    parallaxEnabled: true,
    pointerDepthEnabled: true,
    ...options
  });
}

/**
 * Get the current motion experience instance
 * @returns {Object|null}
 */
export function getMotionExperience() {
  return motionExperience;
}

/**
 * Check if motion is reduced
 * @returns {boolean}
 */
export function isReducedMotion() {
  if (motionExperience) {
    return motionExperience.controller.reducedMotion;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Check if mobile device
 * @returns {boolean}
 */
export function isMobileDevice() {
  if (motionExperience) {
    return motionExperience.controller.isMobile;
  }
  return window.matchMedia('(pointer: coarse)').matches || 
         window.matchMedia('(max-width: 768px)').matches;
}

// Auto-initialize if heaven-world is loaded
export function autoInitMotion() {
  const worldHost = document.getElementById('world-host') || 
                   document.getElementById('world') || 
                   document.body;
  
  if (worldHost) {
    init3DMotion(worldHost);
  }
}

// Auto-initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', autoInitMotion);
} else {
  setTimeout(autoInitMotion, 100);
}
